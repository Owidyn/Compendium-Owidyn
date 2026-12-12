/**
 * Draw the Héliarque pictures (assets/heliarque/*.webp) with a headless Edge or Chrome.
 *   node tools/heliarque/images.mjs                  → all pictures
 *   node tools/heliarque/images.mjs halo bastion     → these ones only
 *   node tools/heliarque/images.mjs --planche x.png  → a contact sheet instead of the files
 * The drawings are in images/scenes.js, the objects they show in images/objets.js, the drawing kit in images/dessin.js. Set NAVIGATEUR to use another browser.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCES = fileURLToPath(new URL('./images/', import.meta.url));
const SORTIE = fileURLToPath(new URL('../../assets/heliarque/', import.meta.url));
const args = process.argv.slice(2);
const ip = args.indexOf('--planche');
const planche = ip >= 0 ? args.splice(ip, 2)[1] : null;

const navigateur = [process.env.NAVIGATEUR, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && existsSync(p));
if (!navigateur) throw new Error('Aucun navigateur trouvé : indiquez son chemin dans NAVIGATEUR.');

const serveur = createServer((req, res) => {
  const nom = req.url.slice(1);
  if (!/^[a-z]+\.js$/.test(nom)) { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><meta charset="utf-8"><body></body>'); }
  res.setHeader('content-type', 'text/javascript'); res.end(readFileSync(join(SOURCES, nom)));
});
await new Promise(r => serveur.listen(0, '127.0.0.1', r));
const adresse = `http://127.0.0.1:${serveur.address().port}/`;

const profil = mkdtempSync(join(tmpdir(), 'heliarque-'));
const processus = spawn(navigateur, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profil}`, '--no-first-run', adresse], { stdio: ['ignore', 'ignore', 'pipe'] });
const point = await new Promise((ok, non) => {
  let t = ''; processus.stderr.on('data', d => { t += d; const m = t.match(/ws:\/\/[^\s]+/); if (m) ok(m[0]); });
  setTimeout(() => non(new Error('Le navigateur ne répond pas.')), 20000).unref();
});
const port = new URL(point).port;
let page;
for (let i = 0; i < 40 && !page; i++) { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page' && t.url.startsWith(adresse)); if (!page) await new Promise(r => setTimeout(r, 150)); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0; const attentes = new Map();
ws.addEventListener('message', e => { const m = JSON.parse(e.data); attentes.get(m.id)?.(m); attentes.delete(m.id); });
const evaluer = expression => new Promise((ok, non) => {
  attentes.set(++id, m => { const x = m.result?.exceptionDetails; if (m.error || x) non(new Error(m.error?.message ?? x.exception?.description ?? x.text)); else ok(m.result.result.value); });
  ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
});

// The tab answers before it has opened the page
for (let i = 0; i < 100 && !(await evaluer(`location.href === ${JSON.stringify(adresse)} && document.readyState === 'complete'`).catch(() => false)); i++) await new Promise(r => setTimeout(r, 100));

try {
  const noms = (await evaluer(`import('./scenes.js').then(m => { window.dessins = m; return Object.keys(m.SCENES); })`)).filter(n => !args.length || args.some(a => n === a || (a.endsWith('*') && n.startsWith(a.slice(0, -1)))));
  if (planche) {
    const b64 = await evaluer(`dessins.planche(${JSON.stringify(noms)})`);
    writeFileSync(planche, Buffer.from(b64, 'base64'));
    console.log(`${noms.length} images sur ${planche}`);
  } else {
    let poids = 0;
    for (const nom of noms) { const f = Buffer.from(await evaluer(`dessins.fichier(${JSON.stringify(nom)})`), 'base64'); poids += f.length; writeFileSync(join(SORTIE, `${nom}.webp`), f); }
    console.log(`${noms.length} images écrites dans assets/heliarque (${Math.round(poids / 1024)} Ko)`);
  }
} finally {
  ws.close(); processus.kill(); serveur.close();
  await new Promise(r => setTimeout(r, 500));
  try { rmSync(profil, { recursive: true, force: true }); } catch { /* the browser may still hold a file */ }
}
