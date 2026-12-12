/**
 * Drawing kit of the Héliarque pictures, run in a browser page by tools/heliarque/images.mjs.
 * Every picture is a view of deep space: nebulae and star fields, plasma stars, planets and moons, rings, black holes,
 * comets, galaxies, the glowing gas that stars leave behind, and shapes made of that matter. A last pass (bloom, grain,
 * vignette) ties them together.
 */

export const T = 512;
const TAU = Math.PI * 2;

/* -------------------------------------------- */
/*  Colours                                     */
/* -------------------------------------------- */

const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const borne = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lisse = (a, b, v) => { const t = borne((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rgba = (c, a = 1) => { const [r, g, b] = typeof c === 'string' ? hex(c) : c; return `rgba(${r | 0},${g | 0},${b | 0},${a})`; };

/** A ramp of 256 colours from [position, colour] stops. */
function rampe(stops) {
  const out = [];
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let k = 0;
    while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
    const [a, ca] = stops[k], [b, cb] = stops[k + 1];
    out.push(mix(hex(ca), hex(cb), borne((t - a) / (b - a))));
  }
  return out;
}
const dans = (r, v) => r[borne((v * 255) | 0, 0, 255)];

/** One family of colours per theme: plasma, the ground of its planets, glow, pale light, two nebula tints and the night. */
export const PAL = {
  soleil: {
    plasma: rampe([[0, '#2a0800'], [0.25, '#8f2a04'], [0.5, '#ee7a14'], [0.75, '#ffc24a'], [1, '#fffbe4']]),
    sol: rampe([[0, '#120904'], [0.3, '#4f2c12'], [0.6, '#a8713a'], [0.82, '#e6c48c'], [1, '#fff3da']]),
    lueur: '#ff9a2e', clair: '#ffe9b0', vif: '#ffb347', brume: ['#7a3208', '#2b2f6e'], nuit: '#07070f'
  },
  aube: {
    plasma: rampe([[0, '#03211f'], [0.3, '#0b5f52'], [0.6, '#2bb48c'], [0.86, '#b4f0a8'], [1, '#fffde8']]),
    sol: rampe([[0, '#030f0c'], [0.3, '#10443a'], [0.6, '#3a8f72'], [0.82, '#a6dcba'], [1, '#f2fff2']]),
    lueur: '#4fe0b0', clair: '#e2ffe4', vif: '#7ff0c0', brume: ['#0d5a50', '#4a3a6a'], nuit: '#040e0e'
  },
  sang: {
    plasma: rampe([[0, '#120003'], [0.25, '#5e0410'], [0.5, '#d01f1a'], [0.75, '#ff7a3a'], [1, '#fff0d0']]),
    sol: rampe([[0, '#120304'], [0.3, '#4a120e'], [0.6, '#a03e28'], [0.82, '#de9868'], [1, '#fff0dc']]),
    lueur: '#ff2f22', clair: '#ffc9a0', vif: '#ff5a3a', brume: ['#6b0a14', '#2a0a3c'], nuit: '#0a0308'
  },
  vide: {
    plasma: rampe([[0, '#0a0320'], [0.25, '#371a86'], [0.5, '#7d4df0'], [0.75, '#c9a6ff'], [1, '#fbf4ff']]),
    sol: rampe([[0, '#09061a'], [0.3, '#2c2060'], [0.6, '#6a56b0'], [0.82, '#b9a8ec'], [1, '#f6f0ff']]),
    lueur: '#8f5bff', clair: '#e6d6ff', vif: '#ab82ff', brume: ['#3a1a86', '#0c2a5e'], nuit: '#05040e'
  },
  azur: {
    plasma: rampe([[0, '#02122a'], [0.3, '#0b3f7c'], [0.6, '#2588d2'], [0.86, '#8fd8fb'], [1, '#f6fdff']]),
    sol: rampe([[0, '#030a18'], [0.3, '#0f3064'], [0.6, '#2f72b6'], [0.82, '#8cc4e8'], [1, '#f4fbff']]),
    lueur: '#3fb4ff', clair: '#d6f3ff', vif: '#7fd2ff', brume: ['#0e3f7a', '#3c1f5a'], nuit: '#030914'
  },
  cyan: {
    plasma: rampe([[0, '#021c22'], [0.3, '#0a5662'], [0.6, '#1ba9b6'], [0.86, '#8defe8'], [1, '#f6fffd']]),
    sol: rampe([[0, '#06090c'], [0.3, '#26363c'], [0.6, '#768e94'], [0.82, '#c4d8da'], [1, '#ffffff']]),
    lueur: '#35dfe6', clair: '#d8fffb', vif: '#6ff0ee', brume: ['#0a5560', '#1c2466'], nuit: '#030c11'
  },
  blanc: {
    plasma: rampe([[0, '#4a1c04'], [0.3, '#c8701c'], [0.6, '#ffc25e'], [0.85, '#fff0c2'], [1, '#ffffff']]),
    sol: rampe([[0, '#100c08'], [0.3, '#463828'], [0.6, '#9c8c76'], [0.82, '#ded4c2'], [1, '#ffffff']]),
    lueur: '#ffd98a', clair: '#ffffff', vif: '#fff0c4', brume: ['#7a4a10', '#23306e'], nuit: '#09090f'
  }
};

/* -------------------------------------------- */
/*  Noise                                       */
/* -------------------------------------------- */

/** Deterministic pseudo-random numbers: the same picture gives the same file. */
export function hasard(graine) {
  let s = (graine * 2654435761) >>> 0 || 1;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const PERM = (() => { const r = hasard(7), p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; } return new Uint8Array([...p, ...p]); })();
const fondu = t => t * t * t * (t * (t * 6 - 15) + 10);
const pente = (h, x, y, z) => { const u = (h & 15) < 8 ? x : y, v = (h & 15) < 4 ? y : ((h & 13) === 12 ? x : z); return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };

export function bruit(x, y, z = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  x -= X; y -= Y; z -= Z;
  const a = X & 255, b = Y & 255, c = Z & 255, u = fondu(x), v = fondu(y), w = fondu(z), P = PERM;
  const A = P[a] + b, AA = P[A & 255] + c, AB = P[(A + 1) & 255] + c, B = P[a + 1] + b, BA = P[B & 255] + c, BB = P[(B + 1) & 255] + c;
  const l = (t, m, n) => m + t * (n - m);
  return l(w, l(v, l(u, pente(P[AA], x, y, z), pente(P[BA], x - 1, y, z)), l(u, pente(P[AB], x, y - 1, z), pente(P[BB], x - 1, y - 1, z))),
    l(v, l(u, pente(P[AA + 1], x, y, z - 1), pente(P[BA + 1], x - 1, y, z - 1)), l(u, pente(P[AB + 1], x, y - 1, z - 1), pente(P[BB + 1], x - 1, y - 1, z - 1))));
}

export function fbm(x, y, z = 0, octaves = 5) {
  let s = 0, a = 0.5;
  for (let i = 0; i < octaves; i++) { s += a * bruit(x, y, z); x = x * 2.03 + 11.3; y = y * 2.03 - 4.7; z = z * 2.03 + 2.1; a *= 0.5; }
  return s;
}

/** Thin bright veins where the noise crosses zero: filaments of gas. */
const veine = (x, y, z, octaves = 4, k = 2.6) => Math.max(0, 1 - Math.abs(fbm(x, y, z, octaves)) * k);

/* -------------------------------------------- */
/*  The canvas                                  */
/* -------------------------------------------- */

export const toile = (w = T, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** Compute a picture pixel by pixel on a region and draw it, at a fraction of the resolution when `pas` > 1. */
function pixels(ctx, x0, y0, x1, y1, pas, calcul, mode = 'source-over') {
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(T, Math.ceil(x1)); y1 = Math.min(T, Math.ceil(y1));
  const w = Math.ceil((x1 - x0) / pas), h = Math.ceil((y1 - y0) / pas);
  if (w <= 0 || h <= 0) return;
  const c = toile(w, h), k = c.getContext('2d'), img = k.createImageData(w, h), d = img.data, out = [0, 0, 0, 0];
  for (let j = 0, i = 0; j < h; j++) for (let l = 0; l < w; l++, i += 4) {
    out[3] = 0;
    calcul(x0 + (l + 0.5) * pas, y0 + (j + 0.5) * pas, out);
    d[i] = out[0]; d[i + 1] = out[1]; d[i + 2] = out[2]; d[i + 3] = borne(out[3]) * 255;
  }
  k.putImageData(img, 0, 0);
  ctx.save(); ctx.globalCompositeOperation = mode; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(c, x0, y0, w * pas, h * pas); ctx.restore();
}

/** Draw on a separate sheet, then lay it down with a filter, a mode and an opacity. */
export function calque(ctx, dessin, { filtre = 'none', mode = 'source-over', alpha = 1 } = {}) {
  const c = toile(); dessin(c.getContext('2d'));
  ctx.save(); ctx.globalCompositeOperation = mode; ctx.globalAlpha *= alpha; ctx.filter = filtre; ctx.drawImage(c, 0, 0); ctx.restore();
}

/** Place an outline drawn around (0, 0): position, scale, rotation. */
export const pose = (d, x, y, k = 1, rot = 0, kx = k) => { const p = new Path2D(); p.addPath(d instanceof Path2D ? d : new Path2D(d), new DOMMatrix().translate(x, y).rotate(rot * 180 / Math.PI).scale(kx, k)); return p; };
export const disque = (x, y, r) => { const p = new Path2D(); p.arc(x, y, r, 0, TAU); return p; };
export const trace = (pts, ferme = true) => { const p = new Path2D(); pts.forEach((q, i) => p[i ? 'lineTo' : 'moveTo'](...q)); if (ferme) p.closePath(); return p; };

/* -------------------------------------------- */
/*  Deep space                                  */
/* -------------------------------------------- */

const TEINTES = ['#ffffff', '#ffffff', '#d4e2ff', '#bcd0ff', '#fff0d8', '#ffd9b0'];

/** Stars of every size: dust of faint ones, some brighter, and a few with the cross of a telescope. */
export function champ(ctx, pal, graine, { densite = 1, zone = [0, 0, T, T], vives = 1 } = {}) {
  const r = hasard(graine + 911), [zx, zy, zw, zh] = zone;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 520 * densite; i++) {
    const x = zx + r() * zw, y = zy + r() * zh, s = 0.35 + r() ** 3 * 0.8;
    ctx.fillStyle = rgba(TEINTES[(r() * TEINTES.length) | 0], 0.2 + r() * 0.6); ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill();
  }
  for (let i = 0; i < 46 * densite; i++) {
    const x = zx + r() * zw, y = zy + r() * zh, s = 0.9 + r() ** 2 * 1.3, c = r() < 0.3 ? pal.clair : TEINTES[(r() * TEINTES.length) | 0];
    lueur(ctx, x, y, s * 5, c, 0.28); ctx.fillStyle = rgba('#ffffff', 0.95); ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill();
  }
  ctx.restore();
  for (let i = 0; i < Math.round(5 * densite * vives); i++) {
    const x = zx + 20 + r() * (zw - 40), y = zy + 20 + r() * (zh - 40), s = 9 + r() ** 2 * 22;
    etincelle(ctx, x, y, s, r() < 0.5 ? pal.clair : '#dfe8ff', 0.85, 0, 4);
  }
}

/** Deep space: coloured clouds on the night, dark lanes of dust across them, then the stars. */
export function fond(ctx, pal, graine, { etoiles = 1, force = 1, centre = [256, 256], poussiere = 0.7, vives = 1 } = {}) {
  const [b1, b2] = pal.brume.map(hex), nuit = hex(pal.nuit), g = graine * 3.7;
  pixels(ctx, 0, 0, T, T, 3, (x, y, o) => {
    const u = x / 200, v = y / 200, wx = fbm(u + g, v, 1.3, 3), wy = fbm(u, v + g, 7.1, 3);
    const n = Math.max(0, fbm(u + wx * 1.7 + g, v + wy * 1.7, 0.4, 5) + 0.26), m = Math.max(0, fbm(u * 0.8 - wy + g * 2, v * 0.8 + wx, 5.2, 4) + 0.18);
    const fil = veine(u * 1.3 + wx * 2 + g, v * 1.3 + wy * 2, 3.3, 4, 3.4) ** 3 * 0.55;
    const p = Math.max(0, fbm(u * 1.5 + wy * 2.2 + g, v * 1.5 - wx * 2.2, 9.3, 5) + 0.02) * poussiere * 2.6;
    const d = Math.hypot(x - centre[0], y - centre[1]) / 360, f = force * Math.max(0.18, 1 - d * 0.7) * Math.max(0.08, 1 - p);
    for (let i = 0; i < 3; i++) o[i] = nuit[i] + (b1[i] * (n * 1.5 + fil) + b2[i] * m * 1.15) * f;
    o[3] = 1;
  });
  champ(ctx, pal, graine, { densite: etoiles, vives });
}

/** Round soft light. */
export function lueur(ctx, x, y, r, couleur, a = 1, coeur = 0) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, r * coeur, x, y, r);
  g.addColorStop(0, rgba(couleur, a)); g.addColorStop(0.35, rgba(couleur, a * 0.42)); g.addColorStop(0.7, rgba(couleur, a * 0.1)); g.addColorStop(1, rgba(couleur, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
}

/** The cross of light that a telescope draws on a bright star. */
export function etincelle(ctx, x, y, r, couleur, a = 1, angle = 0, branches = 4) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(x, y); ctx.rotate(angle);
  for (let i = 0; i < branches; i++) {
    const l = i % 2 && branches > 4 ? r * 0.55 : r, w = Math.max(0.5, r * 0.03);
    const g = ctx.createLinearGradient(0, 0, l, 0); g.addColorStop(0, rgba('#ffffff', a)); g.addColorStop(0.2, rgba(couleur, a * 0.7)); g.addColorStop(1, rgba(couleur, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -w); ctx.quadraticCurveTo(l * 0.15, 0, l, 0); ctx.quadraticCurveTo(l * 0.15, 0, 0, w); ctx.closePath(); ctx.fill();
    ctx.rotate(TAU / branches);
  }
  ctx.restore(); lueur(ctx, x, y, r * 0.32, couleur, a * 0.7); lueur(ctx, x, y, r * 0.08, '#ffffff', a);
}

/** A cloud of gas inside an outline, its edge torn by the noise; `veines`: bright filaments. */
export function nebuleuse(ctx, chemin, pal, { graine = 1, force = 1, flou = 14, veines = 0.8, boite = [0, 0, T, T], echelle = 110, seuil = 0.3 } = {}) {
  const p = chemin instanceof Path2D ? chemin : new Path2D(chemin), g = graine * 2.9, [bx, by, bw, bh] = boite;
  calque(ctx, c => {
    pixels(c, bx - flou * 2, by - flou * 2, bx + bw + flou * 2, by + bh + flou * 2, 2, (x, y, o) => {
      const u = x / echelle, v = y / echelle, w = fbm(u + g, v, 2.3, 3);
      const n = Math.max(0, fbm(u + w * 1.8 + g, v - w * 1.3, 0.7, 5) + seuil), f = veine(u * 1.4 + w + g, v * 1.4, 4.1, 4) ** 3 * veines;
      const k = borne(n * (0.35 + seuil * 2.7) + f * 0.8);
      const col = dans(pal.plasma, 0.25 + k * 0.7); o[0] = col[0]; o[1] = col[1]; o[2] = col[2]; o[3] = k * force;
    });
    c.save(); c.globalCompositeOperation = 'destination-in'; c.filter = `blur(${flou}px)`; c.fillStyle = '#fff'; c.fill(p); c.restore();
  }, { mode: 'lighter' });
}

/* -------------------------------------------- */
/*  Stars                                       */
/* -------------------------------------------- */

/** Filaments of light around a star, longer where the noise is high. */
export function couronne(ctx, x, y, r, pal, { graine = 1, portee = 2.4, force = 1, rayons = 0.6, pointes = 0 } = {}) {
  const c = hex(pal.lueur), p = hex(pal.clair), R = r * portee;
  pixels(ctx, x - R, y - R, x + R, y + R, 2, (px, py, o) => {
    const dx = px - x, dy = py - y, d = Math.hypot(dx, dy), e = (d - r) / r;
    if (e < -0.35 || d > R) return;
    const a = Math.atan2(dy, dx), ca = Math.cos(a), sa = Math.sin(a), q = Math.max(0, e);
    const n = fbm(ca * 2.6 + graine, sa * 2.6, q * 1.7 - graine, 4), f = Math.max(0, bruit(ca * 7 + graine * 2, sa * 7, q * 0.5));
    let l = Math.exp(-q * 3.4) * (0.62 + 1.1 * Math.max(-0.35, n)) + f * rayons * Math.exp(-q * 1.9);
    if (pointes) l += Math.max(0, Math.cos(a * pointes + graine)) ** 14 * Math.exp(-q * 1.35) * 1.1;
    l *= force * borne((R - d) / (R * 0.3)) * borne((e + 0.35) / 0.35);
    const k = Math.min(1, l * 0.75);
    for (let i = 0; i < 3; i++) o[i] = c[i] + (p[i] - c[i]) * k * k;
    o[3] = Math.min(1, l);
  }, 'lighter');
}

/** A star: boiling plasma on a sphere, darker towards the limb, with its corona. */
export function astre(ctx, x, y, r, pal, { graine = 1, portee = 2.4, force = 1, rayons = 0.6, pointes = 0, chaleur = 0, grain = 1, nu = false, sombre = 0, taches = 0 } = {}) {
  if (!nu) { lueur(ctx, x, y, r * portee * 1.15, pal.lueur, 0.55 * force); couronne(ctx, x, y, r, pal, { graine, portee, force, rayons, pointes }); }
  const g = graine * 5.3, echelle = 2.1 * grain;
  pixels(ctx, x - r - 2, y - r - 2, x + r + 2, y + r + 2, 1, (px, py, o) => {
    const nx = (px - x) / r, ny = (py - y) / r, d2 = nx * nx + ny * ny, d = Math.sqrt(d2);
    if (d > 1 + 1.5 / r) return;
    const nz = Math.sqrt(Math.max(0, 1 - d2)), u = nx * echelle + g, v = ny * echelle, w = nz * echelle;
    const q = fbm(u, v, w, 4), s = fbm(u + q * 1.7, v - q * 1.3, w + q, 5), filet = 1 - Math.abs(fbm(u * 1.9 + s, v * 1.9, w * 1.9 + 3, 4)) * 2.4;
    let h = 0.52 + chaleur + s * 0.75 + Math.max(0, filet) ** 3 * 0.3;
    if (taches) h -= Math.max(0, fbm(u * 0.9 - 4, v * 0.9, w * 0.9, 3) - 0.18) * taches * 3.2;
    h = h * (0.62 + 0.38 * Math.sqrt(nz)) + (1 - nz) ** 4 * 0.28 - sombre * (1 - nz * 0.4);
    h += Math.max(0, -nx * 0.5 - ny * 0.6) * 0.12;
    const c = dans(pal.plasma, h);
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = Math.min(1, (1 + 1 / r - d) * r * 0.8);
  });
  if (!nu) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = rgba(pal.clair, 0.35 * force); ctx.lineWidth = Math.max(1, r * 0.035); ctx.filter = `blur(${Math.max(0.5, r * 0.02)}px)`; ctx.beginPath(); ctx.arc(x, y, r * 0.985, 0, TAU); ctx.stroke(); ctx.restore(); }
}

/** An Orbital: a small star, smooth and bright. */
export function orbital(ctx, x, y, r, pal, { graine = 2, force = 1, chaleur = 0.1 } = {}) {
  astre(ctx, x, y, r, pal, { graine, portee: 2.3, force: force * 0.85, rayons: 0.25, chaleur, grain: 0.75 });
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x - r * 0.35, y - r * 0.4, r * 0.7);
  g.addColorStop(0, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
}

/** A distant star: a bright point, its glow and its cross. */
export function point(ctx, x, y, r, pal, { force = 1, angle = 0, branches = 4 } = {}) {
  lueur(ctx, x, y, r * 1.6, pal.lueur, 0.5 * force); etincelle(ctx, x, y, r * 2.4, pal.clair, force, angle, branches);
}

/** A dead body: dark rock lit from one side, with glowing cracks. */
export function braise(ctx, x, y, r, pal, { graine = 3, fissures = 1, lumiere = [-0.6, -0.5] } = {}) {
  const v = hex(pal.vif), c = hex(pal.clair);
  pixels(ctx, x - r - 2, y - r - 2, x + r + 2, y + r + 2, 1, (px, py, o) => {
    const nx = (px - x) / r, ny = (py - y) / r, d2 = nx * nx + ny * ny, d = Math.sqrt(d2);
    if (d > 1 + 1.5 / r) return;
    const nz = Math.sqrt(Math.max(0, 1 - d2)), u = nx * 2.4 + graine, w = nz * 2.4, t = ny * 2.4;
    const roche = 0.5 + fbm(u * 1.6, t * 1.6, w * 1.6, 5), jour = Math.max(0.05, nx * lumiere[0] + ny * lumiere[1] + nz * 0.45);
    const f = Math.max(0, 1 - Math.abs(fbm(u, t, w, 4)) * 13 / fissures), s = roche * jour * 95 + 10;
    o[0] = s * 0.95 + v[0] * f * 1.1 + c[0] * f ** 4 * 0.5; o[1] = s * 0.86 + v[1] * f + c[1] * f ** 4 * 0.5; o[2] = s * 0.9 + v[2] * f + c[2] * f ** 4 * 0.5;
    o[3] = Math.min(1, (1 + 1 / r - d) * r * 0.8);
  });
}

/* -------------------------------------------- */
/*  Planets                                     */
/* -------------------------------------------- */

/**
 * A planet lit by a star from the angle `lumiere`: bands of cloud ('gaz'), a cratered ground ('lune') or a rocky one
 * ('roche'). The day side ends in a soft line, the night side keeps a faint glow, the air shines along the lit limb.
 * `contre`: the star is behind the planet, which shows only a lit rim.
 */
export function planete(ctx, x, y, r, pal, { type = 'gaz', graine = 1, lumiere = -2.3, atmo = 1, nuit = 0.05, bandes = 9, rot = 0.25, cratere = 1, eclat = 1, contre = false } = {}) {
  const L = [Math.cos(lumiere) * 0.8, Math.sin(lumiere) * 0.8, contre ? -0.6 : 0.6], g = graine * 3.1, cr = Math.cos(rot), sr = Math.sin(rot), h = hasard(graine + 41);
  const trous = type === 'gaz' ? [] : [...Array(Math.round(26 * cratere))].map(() => { const a = h() * TAU, z = h() * 1.6 - 0.6, s = Math.sqrt(Math.max(0, 1 - z * z)); return [Math.cos(a) * s, Math.sin(a) * s, z, 0.04 + h() ** 2.2 * 0.3]; });
  const air = hex(pal.vif);
  pixels(ctx, x - r - 2, y - r - 2, x + r + 2, y + r + 2, 1, (px, py, o) => {
    const nx = (px - x) / r, ny = (py - y) / r, d2 = nx * nx + ny * ny, d = Math.sqrt(d2);
    if (d > 1 + 1.5 / r) return;
    const nz = Math.sqrt(Math.max(0, 1 - d2)), bx = nx * cr + ny * sr, by = -nx * sr + ny * cr;
    let v, relief = 0;
    if (type === 'gaz') {
      const w = fbm(bx * 2.2 + g, by * 5, nz * 2, 4);
      v = 0.52 + 0.24 * Math.sin(by * bandes + w * 2.6 + g) + 0.16 * fbm(bx * 3 + g, by * 16 + w * 2, nz * 3, 3) + 0.1 * Math.sin(by * bandes * 2.3 + w * 4);
    } else {
      v = 0.56 + 0.34 * fbm(nx * 2.2 + g, ny * 2.2, nz * 2.2, 5) + (type === 'roche' ? 0.18 * fbm(nx * 6 + g, ny * 6, nz * 6, 3) : 0);
      for (const [cx, cy, cz, s] of trous) {
        const ex = nx - cx, ey = ny - cy, ez = nz - cz, q = Math.hypot(ex, ey, ez) / s;
        if (q > 1.35) continue;
        if (q < 1) { v -= 0.1 * (1 - q * q); relief += (ex * L[0] + ey * L[1]) / s * 0.7 * (1 - q * q); }
        v += 0.07 * Math.exp(-(((q - 1) / 0.16) ** 2));
      }
    }
    const lam = nx * L[0] + ny * L[1] + nz * L[2] + relief * 0.3;
    const jour = lisse(-0.12, 0.4, lam) * (0.4 + 0.6 * Math.max(0, lam)) * eclat;
    const c = dans(pal.sol, v), k = Math.max(nuit, jour), bord = (1 - nz) ** 2.6 * atmo * lisse(-0.25, 0.3, lam);
    for (let i = 0; i < 3; i++) o[i] = c[i] * k + air[i] * bord * 0.9;
    o[3] = Math.min(1, (1 + 1 / r - d) * r * 0.8);
  });
  // The air lit along the day side
  if (atmo) {
    const R = r * 1.16;
    pixels(ctx, x - R, y - R, x + R, y + R, 2, (px, py, o) => {
      const nx = (px - x) / r, ny = (py - y) / r, d = Math.hypot(nx, ny);
      if (d < 0.97 || d > 1.16) return;
      const lam = (nx * L[0] + ny * L[1]) / d, k = Math.exp(-(d - 1) * 34) * lisse(-0.4, 0.6, lam) * atmo;
      o[0] = air[0]; o[1] = air[1]; o[2] = air[2]; o[3] = k * 0.9;
    }, 'lighter');
  }
}

/** Rings of ice and dust around a planet, in bands with gaps; draw the far half before the planet and the near half after. */
export function anneaux(ctx, x, y, r0, r1, incl, rot, pal, { partie = 'tout', graine = 1, force = 1, ombre = 0 } = {}) {
  const ca = Math.cos(rot), sa = Math.sin(rot), h = hasard(graine + 3), gaps = [0.3 + h() * 0.1, 0.62 + h() * 0.08];
  pixels(ctx, x - r1 - 2, y - r1 - 2, x + r1 + 2, y + r1 + 2, 1, (px, py, o) => {
    const dx = px - x, dy = py - y, u = dx * ca + dy * sa, v = (-dx * sa + dy * ca) / incl;
    if (partie === 'avant' && v < 0) return;
    if (partie === 'arriere' && v >= 0) return;
    const d = Math.hypot(u, v), q = (d - r0) / (r1 - r0);
    if (q < 0 || q > 1) return;
    let dens = 0.55 + 0.45 * bruit(q * 34 + graine, graine) + 0.25 * Math.sin(q * 140 + graine);
    for (const gp of gaps) dens *= lisse(0.006, 0.03, Math.abs(q - gp));
    dens *= lisse(0, 0.06, q) * lisse(1, 0.85, q);
    if (ombre && v < 0 && Math.abs(u) < ombre) dens *= 0.25;
    const c = dans(pal.sol, 0.55 + q * 0.3);
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = borne(dens) * 0.9 * force;
  });
}

/** Ghost of a moon or planet in a thin crescent, the rest dark against the stars. */
export function croissant(ctx, x, y, r, pal, { lumiere = 0, graine = 1, type = 'lune', atmo = 1.2 } = {}) {
  planete(ctx, x, y, r, pal, { type, graine, lumiere, atmo, nuit: 0.03, eclat: 1.1 });
}

/* -------------------------------------------- */
/*  Black holes, gas, galaxies                  */
/* -------------------------------------------- */

/** A black hole: inclined disc of hot gas, the light bent above the shadow, then the near half of the disc. */
export function trouNoir(ctx, x, y, r, pal, { graine = 1, incl = 0.26, rot = -0.22, etendue = 3.5, force = 1 } = {}) {
  const ca = Math.cos(rot), sa = Math.sin(rot), R = r * etendue;
  lueur(ctx, x, y, R * 1.15, pal.lueur, 0.4 * force);
  const disque = avant => pixels(ctx, x - R * 1.1, y - R * 1.1, x + R * 1.1, y + R * 1.1, 1, (px, py, o) => {
    const dx = px - x, dy = py - y, u = dx * ca + dy * sa, v = (-dx * sa + dy * ca) / incl;
    if ((v > 0) !== avant) return;
    const d = Math.hypot(u, v), q = (d / r - 1.35) / (etendue - 1.35);
    if (q < 0 || q > 1) return;
    const a = Math.atan2(v, u) + 5.5 / (d / r), n = fbm(Math.cos(a) * 2.2 + graine, Math.sin(a) * 2.2, d / r * 2.6, 5), b = bruit(d / r * 7, graine, a * 0.4);
    let h = (1 - q) ** 1.3 * 1.05 + n * 0.75 + b * 0.14; h *= 1 + 0.35 * (-u / d);
    const c = dans(pal.plasma, h);
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = Math.min(1, q * 14) * Math.min(1, (1 - q) * 2.2) * borne(h * 2.2) * force;
  });
  disque(false);
  // The far side of the disc, bent over and under the shadow
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalCompositeOperation = 'lighter';
  for (const [w, a, f] of [[r * 0.5, 0.35, 9], [r * 0.22, 0.65, 3], [r * 0.08, 1, 0.6]]) {
    ctx.filter = `blur(${f}px)`; ctx.lineWidth = w; ctx.strokeStyle = rgba(w > r * 0.1 ? pal.vif : pal.clair, a * force);
    ctx.beginPath(); ctx.ellipse(0, -r * 0.03, r * 1.2, r * 1.2, 0, Math.PI * 1.0, TAU); ctx.stroke();
    ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.12, r * 1.1, 0, 0, Math.PI); ctx.stroke(); ctx.globalAlpha = 1;
  }
  ctx.restore();
  ctx.save(); const g = ctx.createRadialGradient(x, y, r * 0.85, x, y, r * 1.08); g.addColorStop(0, '#000003'); g.addColorStop(1, 'rgba(0,0,3,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.08, 0, TAU); ctx.fill(); ctx.restore();
  disque(true);
}

/** A ring of glowing gas around a dying star, torn by the noise, fainter and bluer inside. */
export function anneauGaz(ctx, x, y, r, pal, { epais = 0.3, graine = 1, force = 1, aplat = 1, rot = 0, dedans = 0.45, coeur = true, interieur = null } = {}) {
  const R = r * (1 + epais * 2.6), ca = Math.cos(rot), sa = Math.sin(rot), g = graine * 1.7, inn = hex((interieur ?? pal).vif);
  pixels(ctx, x - R, y - R, x + R, y + R, 1, (px, py, o) => {
    const dx = px - x, dy = py - y, u = (dx * ca + dy * sa) / r, v = (-dx * sa + dy * ca) / (r * aplat), d = Math.hypot(u, v);
    if (d > 1 + epais * 2.6) return;
    const a = Math.atan2(v, u), cs = Math.cos(a), sn = Math.sin(a), wob = fbm(cs * 1.8 + g, sn * 1.8, d * 1.2, 4) * 0.22;
    const q = (d - 1 - wob) / epais, anneau = Math.exp(-q * q * 2.4), fil = veine(cs * 4 + g, sn * 4, d * 5, 4, 2.2) ** 2;
    const nuage = 0.6 + 0.8 * Math.max(0, fbm(u * 2.4 + g, v * 2.4, 1.1, 4) + 0.2);
    const inside = d < 1 ? dedans * lisse(1.05, 0.3, d) * nuage : 0, I = (anneau * (0.55 + 0.75 * fil) * nuage + inside) * force;
    const c = dans(pal.plasma, 0.3 + anneau * 0.55 + fil * anneau * 0.2), t = borne(inside / (anneau + inside + 1e-3));
    for (let i = 0; i < 3; i++) o[i] = c[i] + (inn[i] - c[i]) * t;
    o[3] = borne(I);
  }, 'lighter');
  if (coeur) point(ctx, x, y, r * 0.07, PAL.blanc, { force: 0.9 });
}

/** What remains of a supernova: a shell of filaments, hot at its edge, blue and tangled inside. */
export function coquille(ctx, x, y, r, pal, { graine = 1, force = 1, interieur = PAL.azur, aplat = 1 } = {}) {
  const R = r * 1.35, g = graine * 2.2, bleu = hex(interieur.vif);
  pixels(ctx, x - R, y - R, x + R, y + R, 1, (px, py, o) => {
    const u = (px - x) / r, v = (py - y) / (r * aplat), d = Math.hypot(u, v);
    if (d > 1.35) return;
    const w = fbm(u * 1.6 + g, v * 1.6, 0.5, 3) * 0.35, dd = d + w * 0.4, bordure = Math.exp(-(((dd - 0.95) / 0.13) ** 2));
    const fil = veine(u * 2.6 + w * 2 + g, v * 2.6 - w, 2.2, 5, 2.4) ** 2.4, fin = veine(u * 5 + g, v * 5 + w * 3, 7.7, 4, 2) ** 3;
    const noyau = lisse(1.0, 0.2, dd) * (0.35 + 0.6 * Math.max(0, fbm(u * 3 + g, v * 3, 4.4, 4) + 0.2));
    const I = (bordure * (0.45 + fil * 1.2) + noyau * (0.3 + fin * 0.9) * 0.8) * force, c = dans(pal.plasma, 0.35 + bordure * 0.4 + fil * 0.25), t = borne(noyau * 1.2 - bordure * 0.6);
    for (let i = 0; i < 3; i++) o[i] = c[i] + (bleu[i] - c[i]) * t;
    o[3] = borne(I);
  }, 'lighter');
}

/** A spiral galaxy, tilted: bright bulge, arms of young stars along a logarithmic spiral, lanes of dust. */
export function galaxie(ctx, x, y, r, pal, { incl = 0.5, rot = -0.4, bras = 2, enroulement = 2.8, graine = 1, force = 1, bras2 = null } = {}) {
  const ca = Math.cos(rot), sa = Math.sin(rot), g = graine * 2.3, bleu = hex((bras2 ?? PAL.azur).vif), R = r * 1.1;
  pixels(ctx, x - R, y - R, x + R, y + R, 1, (px, py, o) => {
    const dx = px - x, dy = py - y, u = (dx * ca + dy * sa) / r, v = (-dx * sa + dy * ca) / (r * incl), d = Math.hypot(u, v);
    if (d > 1.08) return;
    const a = Math.atan2(v, u), n = fbm(u * 3 + g, v * 3, 0.3, 4), phase = bras * (a - enroulement * Math.log(d + 0.03));
    const arm = Math.max(0, Math.cos(phase + n * 1.4)) ** 2.6, lane = Math.max(0, Math.cos(phase + 1.1 + n * 1.2)) ** 7;
    const noeuds = Math.max(0, fbm(u * 9 + g, v * 9, 2.2, 3) + 0.05) * 2.2, disc = Math.exp(-d * 1.7) * lisse(1.08, 0.7, d), bulbe = Math.exp(-((d / 0.16) ** 2));
    const I = (disc * (0.22 + 1.35 * arm * (0.6 + noeuds)) * (1 - lane * 0.7 * lisse(0.1, 0.3, d)) + bulbe * 1.3) * force;
    const c = dans(pal.plasma, 0.35 + I * 0.55 + bulbe * 0.2), t = borne(arm * noeuds * 0.5 * lisse(0.15, 0.4, d));
    for (let i = 0; i < 3; i++) o[i] = c[i] + (bleu[i] - c[i]) * t;
    o[3] = borne(I * 1.3);
  }, 'lighter');
  lueur(ctx, x, y, r * 0.3, pal.clair, 0.6 * force);
}

/** A bubble of glowing field around a body: bright at its rim, faint inside, rippling. `choc`: angle of the side the wind hits. */
export function bulle(ctx, x, y, r, pal, { force = 1, graine = 1, aplat = 1, rot = 0, choc = null, epais = 0.07 } = {}) {
  const R = r * 1.3, ca = Math.cos(rot), sa = Math.sin(rot), g = graine * 1.9, cv = hex(pal.vif), cc = hex(pal.clair);
  pixels(ctx, x - R, y - R, x + R, y + R, 1, (px, py, o) => {
    const dx = px - x, dy = py - y, u = (dx * ca + dy * sa) / r, v = (-dx * sa + dy * ca) / (r * aplat), d = Math.hypot(u, v);
    if (d > 1.3) return;
    const a = Math.atan2(v, u), n = fbm(Math.cos(a) * 3 + g, Math.sin(a) * 3, d * 3, 4), q = (d - 1 - n * 0.03) / epais;
    let bord = Math.exp(-q * q * 1.6) + (d < 1 ? d ** 9 * 0.5 : 0), fil = veine(u * 3 + g, v * 3, 1.7, 4, 3) ** 3;
    if (choc !== null) bord *= 0.55 + 0.9 * Math.max(0, Math.cos(a - choc + rot)) ** 2;
    const dedans = d < 1 ? (0.08 + fil * 0.22) * (0.6 + 0.5 * n) : 0, I = (bord * (0.75 + 0.5 * n) + dedans) * force, k = borne(bord * 0.8);
    for (let i = 0; i < 3; i++) o[i] = cv[i] + (cc[i] - cv[i]) * k;
    o[3] = borne(I);
  }, 'lighter');
}

/** A column of dark dust, its edge lit by a star in the direction `lumiere`, the lit edge glowing into space. */
export function pilier(ctx, chemin, pal, { graine = 1, boite = [0, 0, T, T], force = 1, lumiere = -Math.PI / 2, lisere = 9 } = {}) {
  const p = chemin instanceof Path2D ? chemin : new Path2D(chemin), [bx, by, bw, bh] = boite, g = graine * 2.1, lx = Math.cos(lumiere), ly = Math.sin(lumiere);
  const bord = toile(), k = bord.getContext('2d');
  k.fillStyle = pal.clair; k.fill(p); k.globalCompositeOperation = 'destination-out'; k.translate(-lx * lisere, -ly * lisere); k.fill(p);
  ctx.save(); ctx.clip(p);
  pixels(ctx, bx - 4, by - 4, bx + bw + 4, by + bh + 4, 2, (x, y, o) => {
    const u = x / 70, v = y / 70, n = fbm(u + g, v, 1.1, 5), m = fbm(u * 2.6, v * 2.6 + g, 3.3, 3), s = 14 + 46 * Math.max(0, 0.5 + n) + 16 * m;
    o[0] = s * 0.92 + 5; o[1] = s * 0.6 + 3; o[2] = s * 0.5 + 6; o[3] = 1;
  });
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = force; ctx.filter = 'blur(3px)'; ctx.drawImage(bord, 0, 0); ctx.restore();
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.8 * force; ctx.filter = `blur(${lisere * 1.6}px)`; ctx.drawImage(bord, 0, 0); ctx.restore();
  calque(ctx, c => { c.fillStyle = rgba(pal.lueur, 1); c.fill(p); c.globalCompositeOperation = 'destination-out'; c.translate(-lx * lisere * 3, -ly * lisere * 3); c.fill(p); }, { filtre: `blur(${lisere * 2.5}px)`, mode: 'lighter', alpha: 0.5 * force });
}

/** A ball of thousands of old stars, crowded towards its heart. */
export function amas(ctx, x, y, r, pal, { n = 1400, graine = 1, force = 1 } = {}) {
  const h = hasard(graine + 61);
  lueur(ctx, x, y, r * 1.1, pal.lueur, 0.45 * force); lueur(ctx, x, y, r * 0.45, pal.clair, 0.6 * force);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const a = h() * TAU, d = r * Math.min(1.15, -Math.log(1 - h() * 0.97) * 0.32), s = 0.5 + h() ** 6 * 2.6, c = h() < 0.35 ? pal.clair : TEINTES[(h() * TEINTES.length) | 0];
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
    ctx.fillStyle = rgba(c, (0.45 + h() * 0.55) * force); ctx.beginPath(); ctx.arc(px, py, s, 0, TAU); ctx.fill();
    if (s > 2.4) lueur(ctx, px, py, s * 5, c, 0.5 * force);
  }
  ctx.restore();
}

/** Curtains of an aurora standing along a curve, `h` high, in streaks. */
export function aurore(ctx, f, h, pal, { graine = 1, force = 1, n = 160 } = {}) {
  const r = hasard(graine + 17);
  calque(ctx, c => {
    c.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), [x, y] = f(t), k = Math.max(0, fbm(t * 9 + graine, graine, 0, 3) + 0.25) * 1.6 * Math.sin(Math.PI * t) ** 0.5, l = h * (0.45 + 0.55 * (0.5 + bruit(t * 14, graine * 3)));
      const gr = c.createLinearGradient(x, y, x, y - l); gr.addColorStop(0, rgba(pal.clair, 0.9 * k * force)); gr.addColorStop(0.18, rgba(pal.vif, 0.7 * k * force)); gr.addColorStop(0.6, rgba(pal.lueur, 0.3 * k * force)); gr.addColorStop(1, rgba(pal.lueur, 0));
      c.strokeStyle = gr; c.lineWidth = 2 + r() * 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 6, y - l); c.stroke();
    }
  }, { filtre: 'blur(2.5px)', mode: 'lighter' });
}

/** A beam leaving a point and widening, as from a pulsar or the jet of a newborn star. */
export function faisceau(ctx, x, y, ang, long, larg, pal, { force = 1, noeuds = 0 } = {}) {
  const ex = x + Math.cos(ang) * long, ey = y + Math.sin(ang) * long, nx = -Math.sin(ang) * larg / 2, ny = Math.cos(ang) * larg / 2;
  calque(ctx, c => {
    const gr = c.createLinearGradient(x, y, ex, ey); gr.addColorStop(0, rgba(pal.clair, 0.95 * force)); gr.addColorStop(0.3, rgba(pal.vif, 0.6 * force)); gr.addColorStop(0.75, rgba(pal.lueur, 0.28 * force)); gr.addColorStop(1, rgba(pal.lueur, 0));
    c.fillStyle = gr; c.beginPath(); c.moveTo(x - nx * 0.06, y - ny * 0.06); c.lineTo(ex - nx, ey - ny); c.lineTo(ex + nx, ey + ny); c.lineTo(x + nx * 0.06, y + ny * 0.06); c.closePath(); c.fill();
  }, { filtre: `blur(${larg * 0.12}px)`, mode: 'lighter' });
  calque(ctx, c => { const gr = c.createLinearGradient(x, y, ex, ey); gr.addColorStop(0, rgba('#ffffff', force)); gr.addColorStop(1, rgba(pal.clair, 0)); c.strokeStyle = gr; c.lineWidth = Math.max(1.5, larg * 0.05); c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey); c.stroke(); }, { filtre: 'blur(1px)', mode: 'lighter' });
  for (let i = 1; i <= noeuds; i++) lueur(ctx, x + (ex - x) * i / (noeuds + 1.5), y + (ey - y) * i / (noeuds + 1.5), larg * 0.12 * (1 + i * 0.3), pal.clair, 0.7 * force);
}

/* -------------------------------------------- */
/*  Orbits and trails                           */
/* -------------------------------------------- */

/** A point of a tilted orbit; `z` > 0 in front. */
export const surOrbite = (cx, cy, rx, ry, rot, a) => { const u = Math.cos(a) * rx, v = Math.sin(a) * ry; return { x: cx + u * Math.cos(rot) - v * Math.sin(rot), y: cy + u * Math.sin(rot) + v * Math.cos(rot), z: Math.sin(a) }; };

/** A thin orbit of light, fainter behind; `partie`: 'avant' or 'arriere' to draw it around a body; `pointille`: dashes. */
export function orbite(ctx, cx, cy, rx, ry, rot, pal, { partie = 'tout', w = 2.2, force = 1, pointille = 0, de = 0, a: fin = TAU, fondu: fd = 0 } = {}) {
  const N = 260;
  const passe = (c, coul, lw, al) => {
    c.lineCap = 'round';
    for (let i = 0; i < N; i++) {
      if (pointille && (i % pointille) > pointille * 0.5) continue;
      const a0 = de + (fin - de) * i / N, a1 = de + (fin - de) * (i + 1.05) / N, m = (a0 + a1) / 2, z = Math.sin(m);
      if (partie === 'avant' && z < 0) continue;
      if (partie === 'arriere' && z >= 0) continue;
      const p = surOrbite(cx, cy, rx, ry, rot, a0), q = surOrbite(cx, cy, rx, ry, rot, Math.min(a1, fin)), t = fd ? (i / N) ** fd : 1;
      c.strokeStyle = rgba(coul, al * (z < 0 ? 0.45 : 1) * t); c.lineWidth = lw * (1 + z * 0.25); c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke();
    }
  };
  calque(ctx, c => passe(c, pal.lueur, w * 4, 0.45 * force), { filtre: `blur(${w * 1.6}px)`, mode: 'lighter' });
  calque(ctx, c => passe(c, pal.vif, w, 0.8 * force), { filtre: 'blur(.6px)', mode: 'lighter' });
  calque(ctx, c => passe(c, '#ffffff', w * 0.4, 0.8 * force), { mode: 'lighter' });
}

/** Path helper: points → Bézier curve. */
export const courbe = (...p) => t => {
  let q = p.map(a => [...a]);
  while (q.length > 1) q = q.slice(1).map((b, i) => [q[i][0] + (b[0] - q[i][0]) * t, q[i][1] + (b[1] - q[i][1]) * t]);
  return q[0];
};
/** Arc of circle as a curve: start and end angles. */
export const arc = (x, y, r, a0, a1, ry = r) => t => [x + Math.cos(a0 + (a1 - a0) * t) * r, y + Math.sin(a0 + (a1 - a0) * t) * ry];

/** A trail of light along a curve, from thin and dark (t = 0) to wide and bright (t = 1); `monte`: false for an even ribbon. */
export function trainee(ctx, f, w, pal, { graine = 1, force = 1, w0 = 0, filets = 5, coeur = true, monte = true } = {}) {
  const N = 90, pts = [...Array(N + 1)].map((_, i) => f(i / N));
  const norm = i => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / d, (b[0] - a[0]) / d]; };
  const ruban = (c, k, a, coul, dec = () => 0) => {
    for (let i = 0; i < N; i++) {
      const t = monte ? (i + 0.5) / N : 0.75 + 0.25 * Math.sin(Math.PI * (i + 0.5) / N), n0 = norm(i), n1 = norm(i + 1), l0 = (w0 + (w - w0) * (i / N) ** 0.9) * k, l1 = (w0 + (w - w0) * ((i + 1) / N) ** 0.9) * k, d0 = dec(i / N), d1 = dec((i + 1) / N);
      const L0 = monte ? l0 : (w0 + (w - w0) * Math.sin(Math.PI * i / N)) * k, L1 = monte ? l1 : (w0 + (w - w0) * Math.sin(Math.PI * (i + 1) / N)) * k;
      c.fillStyle = rgba(coul, a * t ** 1.4);
      c.beginPath(); c.moveTo(pts[i][0] + n0[0] * (d0 + L0), pts[i][1] + n0[1] * (d0 + L0)); c.lineTo(pts[i + 1][0] + n1[0] * (d1 + L1), pts[i + 1][1] + n1[1] * (d1 + L1));
      c.lineTo(pts[i + 1][0] + n1[0] * (d1 - L1), pts[i + 1][1] + n1[1] * (d1 - L1)); c.lineTo(pts[i][0] + n0[0] * (d0 - L0), pts[i][1] + n0[1] * (d0 - L0)); c.closePath(); c.fill();
    }
  };
  calque(ctx, c => ruban(c, 1.6, 0.55 * force, pal.lueur), { filtre: `blur(${w * 0.55}px)`, mode: 'lighter' });
  calque(ctx, c => ruban(c, 0.75, 0.8 * force, pal.vif), { filtre: `blur(${w * 0.16}px)`, mode: 'lighter' });
  for (let k = 0; k < filets; k++) {
    const p = graine * 2.3 + k * 1.9, amp = w * (0.5 + 0.5 * ((k * 0.618) % 1));
    calque(ctx, c => ruban(c, 0.1, 0.75 * force, pal.clair, t => bruit(t * 3 + p, p) * amp * 2 * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.1))), { filtre: 'blur(.8px)', mode: 'lighter' });
  }
  if (coeur) calque(ctx, c => ruban(c, 0.28, 0.95 * force, '#ffffff'), { filtre: `blur(${w * 0.08}px)`, mode: 'lighter' });
}

/** A comet or a meteor: a bright head at t = 1 and its tail along the curve. */
export function comete(ctx, f, w, pal, { graine = 1, force = 1, filets = 4, tete = 1 } = {}) {
  trainee(ctx, f, w, pal, { graine, force, filets, w0: w * 0.04 });
  const [x, y] = f(1);
  lueur(ctx, x, y, w * 2.6 * tete, pal.lueur, 0.7 * force); lueur(ctx, x, y, w * 1.2 * tete, pal.clair, 0.9 * force);
  etincelle(ctx, x, y, w * 2.4 * tete, pal.clair, 0.8 * force, 0.4);
}

/** Rings of a wave leaving a point; `de`/`a`: angles, for a cone. */
export function ondes(ctx, x, y, rayons, pal, { de = 0, a = TAU, w = 6, force = 1, aplat = 1, rot = 0 } = {}) {
  rayons.forEach((r, i) => {
    const k = force * (1 - i / (rayons.length + 0.6));
    for (const [l, al, b, coul] of [[w * 2.6, 0.45, w * 1.1, pal.lueur], [w, 0.7, w * 0.25, pal.vif], [w * 0.3, 0.9, 0.5, '#ffffff']]) calque(ctx, c => { c.lineCap = 'round'; c.lineWidth = l; c.strokeStyle = rgba(coul, al * k); c.beginPath(); c.ellipse(x, y, r, r * aplat, rot, de, a); c.stroke(); }, { filtre: `blur(${b}px)`, mode: 'lighter' });
  });
}

/** Sparks thrown around a point, with short streaks. */
export function etincelles(ctx, x, y, pal, { n = 40, r0 = 20, r1 = 200, graine = 1, de = 0, a = TAU, taille = 1 } = {}) {
  const h = hasard(graine + 77);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const an = de + (a - de) * h(), d = r0 + (r1 - r0) * h() ** 0.8, l = (4 + h() * 20) * taille, w = (0.8 + h() * 2) * taille, c = Math.cos(an), s = Math.sin(an);
    const g = ctx.createLinearGradient(x + c * d, y + s * d, x + c * (d + l), y + s * (d + l)); g.addColorStop(0, rgba(pal.lueur, 0)); g.addColorStop(1, rgba(h() < 0.4 ? '#ffffff' : pal.clair, 0.95));
    ctx.strokeStyle = g; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x + c * d, y + s * d); ctx.lineTo(x + c * (d + l), y + s * (d + l)); ctx.stroke();
  }
  ctx.restore();
}

/** Tongues of plasma on an outline: a ring (or an arc) of fire around a point. */
export function flammes(ctx, x, y, r, pal, { graine = 1, haut = 0.8, force = 1, vers = null, aplat = 1 } = {}) {
  const R = r * (1 + haut * 1.5);
  pixels(ctx, x - R, y - R, x + R, y + R, 2, (px, py, o) => {
    const dx = px - x, dy = (py - y) / aplat, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx), q = (d / r - 0.92) / haut;
    if (q < -0.5 || q > 1.5) return;
    const sens = vers === null ? 1 : 0.25 + 0.95 * Math.max(0, Math.cos(a - vers)), ca = Math.cos(a), sa = Math.sin(a);
    const n = fbm(ca * 2.8 + graine, sa * 2.8, q * 1.6 - graine * 2, 5), h = sens * (0.8 + n * 1.5) - Math.max(0, q), l = Math.max(0, h) * Math.min(1, (q + 0.5) * 2.2);
    if (l <= 0) return;
    const c = dans(pal.plasma, Math.min(1, l * 1.15));
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = Math.min(1, l * 2.1) * force;
  }, 'lighter');
}

/** Small stars scattered in a ring, as dust left behind. */
export function poussiere(ctx, x, y, pal, { n = 40, r0 = 0, r1 = 200, graine = 1, taille = 1, aplat = 1, rot = 0 } = {}) {
  const h = hasard(graine + 55), ca = Math.cos(rot), sa = Math.sin(rot);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const a = h() * TAU, d = r0 + (r1 - r0) * Math.sqrt(h()), u = Math.cos(a) * d, v = Math.sin(a) * d * aplat, px = x + u * ca - v * sa, py = y + u * sa + v * ca, s = (0.6 + h() ** 3 * 2.4) * taille;
    ctx.fillStyle = rgba(h() < 0.5 ? pal.clair : '#ffffff', 0.5 + h() * 0.5); ctx.beginPath(); ctx.arc(px, py, s, 0, TAU); ctx.fill();
    if (s > 2.2 * taille) lueur(ctx, px, py, s * 5, pal.lueur, 0.5);
  }
  ctx.restore();
}

/* -------------------------------------------- */
/*  Shapes of stellar matter                    */
/* -------------------------------------------- */

/**
 * A shape made of the stuff of stars: glowing gas and stars inside, lit from within, its edge burning.
 * `boite`: the box of the shape, to compute the gas only there.
 */
export function matiere(ctx, chemin, pal, { graine = 1, boite = [0, 0, T, T], bord = 1, force = 1, etoiles = 1, sombre = 0.92, echelle = 80, halo = 1, eclat = 1 } = {}) {
  const p = chemin instanceof Path2D ? chemin : new Path2D(chemin), [bx, by, bw, bh] = boite, g = graine * 1.9, h = hasard(graine + 23);
  // The edge burns unevenly: a mask of noise over every line of light around the shape
  const masque = toile();
  pixels(masque.getContext('2d'), bx - 40, by - 40, bx + bw + 40, by + bh + 40, 3, (x, y, o) => { o[0] = o[1] = o[2] = 255; o[3] = 0.25 + 0.75 * lisse(-0.25, 0.3, fbm(x / 46 + g, y / 46, 6.1, 4)); });
  const inegal = dessin => c => { dessin(c); c.globalCompositeOperation = 'destination-in'; c.drawImage(masque, 0, 0); };
  if (halo) calque(ctx, inegal(c => { c.lineJoin = 'round'; c.strokeStyle = rgba(pal.lueur, 0.8 * force * halo); c.lineWidth = 18 * bord; c.stroke(p); }), { filtre: `blur(${14 * bord}px)`, mode: 'lighter' });
  ctx.save(); ctx.clip(p);
  ctx.fillStyle = rgba(pal.nuit, sombre); ctx.fill(p);
  pixels(ctx, bx - 4, by - 4, bx + bw + 4, by + bh + 4, 2, (x, y, o) => {
    const u = x / echelle, v = y / echelle, w = fbm(u + g, v, 2.3, 3);
    const n = Math.max(0, fbm(u + w * 1.8 + g, v - w * 1.2, 0.7, 5) + 0.06), f = veine(u * 1.3 + w + g, v * 1.3, 4.7, 4, 3) ** 3;
    const k = borne(n * 1.35 + f * 0.55) * force * eclat, c = dans(pal.plasma, 0.12 + k * 0.72);
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = k * 0.9;
  }, 'lighter');
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 110 * etoiles * bw * bh / 40000; i++) {
    const x = bx + h() * bw, y = by + h() * bh, s = 0.45 + h() ** 4 * 2;
    ctx.fillStyle = rgba(h() < 0.4 ? pal.clair : '#ffffff', 0.5 + h() * 0.5); ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill();
    if (s > 1.9) etincelle(ctx, x, y, s * 6, pal.clair, 0.8);
  }
  ctx.restore();
  calque(ctx, c => { c.save(); c.clip(p); inegal(k => { k.lineJoin = 'round'; k.strokeStyle = rgba(pal.vif, 0.7 * force); k.lineWidth = 7 * bord; k.stroke(p); })(c); c.restore(); }, { filtre: `blur(${3.5 * bord}px)`, mode: 'lighter' });
  calque(ctx, inegal(c => { c.lineJoin = 'round'; c.strokeStyle = rgba(pal.clair, 0.85 * force); c.lineWidth = 1.6 * bord; c.stroke(p); }), { filtre: 'blur(.6px)', mode: 'lighter' });
}

/** A shard of crystallised starlight: a long stone with facets, glowing from its heart. */
export function cristal(ctx, x, y, h, pal, { graine = 1, larg = 0.4, rot = 0, force = 1, coeur = true } = {}) {
  const w = h * larg, P = (u, v) => [x + u * Math.cos(rot) - v * Math.sin(rot), y + u * Math.sin(rot) + v * Math.cos(rot)];
  const haut = P(0, -h / 2), bas = P(0, h / 2), g1 = P(-w / 2, -h * 0.16), d1 = P(w / 2, -h * 0.2), g2 = P(-w * 0.44, h * 0.22), d2 = P(w * 0.46, h * 0.18), m1 = P(w * 0.06, -h * 0.18), m2 = P(w * 0.02, h * 0.2);
  const contour = trace([haut, d1, d2, bas, g2, g1]), boite = [x - h / 2, y - h / 2, h, h];
  matiere(ctx, contour, pal, { graine, boite, force, echelle: 60, etoiles: 0.8 });
  ctx.save(); ctx.clip(contour);
  ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fill(trace([haut, m1, m2, bas, g2, g1]));
  ctx.fillStyle = 'rgba(0,0,10,.22)'; ctx.fill(trace([haut, d1, d2, bas, m2, m1]));
  ctx.restore();
  const aretes = new Path2D(); for (const [a, b] of [[haut, m1], [m1, m2], [m2, bas], [g1, m1], [m1, d1], [g2, m2], [m2, d2]]) { aretes.moveTo(...a); aretes.lineTo(...b); }
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = rgba(pal.clair, 0.55 * force); ctx.lineWidth = Math.max(1, h * 0.006); ctx.stroke(aretes); ctx.restore();
  if (coeur) { const [cx, cy] = P(0, 0); lueur(ctx, cx, cy, h * 0.34, pal.lueur, 0.8 * force); etincelle(ctx, cx, cy, h * 0.3, pal.clair, force, 0.3); }
}

/* -------------------------------------------- */
/*  Finish                                      */
/* -------------------------------------------- */

/** Bloom, grain and vignette; `jeton`: transparent background, no vignette. */
export function finir(c, { jeton = false, halo = 1, graine = 1 } = {}) {
  const ctx = c.getContext('2d'), copie = toile(); copie.getContext('2d').drawImage(c, 0, 0);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const [b, a] of [[22, 0.18], [7, 0.12]]) { ctx.filter = `blur(${b}px) saturate(1.2)`; ctx.globalAlpha = a * halo * (jeton ? 0.7 : 1); ctx.drawImage(copie, 0, 0); }
  ctx.restore();
  if (!jeton) { const g = ctx.createRadialGradient(256, 246, 190, 256, 256, 380); g.addColorStop(0, 'rgba(2,2,8,0)'); g.addColorStop(1, 'rgba(2,2,8,.75)'); ctx.fillStyle = g; ctx.fillRect(0, 0, T, T); }
  const h = hasard(graine + 501), img = ctx.getImageData(0, 0, T, T), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (h() - 0.5) * 8; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  ctx.putImageData(img, 0, 0);
  return c;
}
