/**
 * One drawing per picture of assets/heliarque, each a view of deep space. Colours carry the meaning: gold for the core
 * and the matter it makes, cyan for the Satellite and displacement, blue for the Bastion and protection, violet for
 * gravity, dawn green for Soothing Star, blood red for Cruel Sun. Names ending in -jeton are tokens: no background.
 */
import { PAL, T, amas, anneauGaz, anneaux, arc, astre, aurore, braise, bruit, bulle, calque, champ, comete, coquille, courbe, cristal, croissant, disque, etincelle, etincelles,
  faisceau, finir, flammes, fond, galaxie, lueur, nebuleuse, ondes, orbital, orbite, pilier, planete, point, pose, poussiere, rgba, surOrbite, toile, trace, trainee, trouNoir } from './dessin.js';
import { ANCRE, BOTTE, BUSTE, COEUR, ECU, EPEE, FIGURE, HACHE, LANCE, LEVEE, PLASTRON, arme, etre } from './objets.js';

const { soleil, aube, sang, vide, azur, cyan, blanc } = PAL;
const TAU = Math.PI * 2;
const polaire = (a, r, x = 256, y = 256) => [x + Math.cos(a) * r, y + Math.sin(a) * r];
const droite = (x0, y0, x1, y1) => courbe([x0, y0], [x1, y1]);
const boite = (x, y, w, h = w) => [x - w / 2, y - h / 2, w, h];
const sommet = (i, n) => TAU * i / n - Math.PI / 2;

/** A star, its orbits and their bodies, drawn from back to front. */
function systeme(c, x, y, pal, orbites, centre) {
  const corps = devant => { for (const o of orbites) for (const b of o.corps ?? []) { const p = surOrbite(x, y, o.rx, o.ry, o.rot, b.a); if ((p.z >= 0) === devant) (b.dessin ?? ((px, py, k) => orbital(c, px, py, b.r * k, b.pal ?? pal, { graine: b.a * 3 + 2 })))(p.x, p.y, 1 + p.z * 0.2); } };
  for (const o of orbites) orbite(c, x, y, o.rx, o.ry, o.rot, o.pal ?? pal, { w: o.w ?? 2, partie: 'arriere' });
  corps(false); centre?.();
  for (const o of orbites) orbite(c, x, y, o.rx, o.ry, o.rot, o.pal ?? pal, { w: o.w ?? 2, partie: 'avant' });
  corps(true);
}

/** Faint lines between stars, as on a sky chart. */
function lignes(c, pts, liens, pal, a = 0.5) {
  const p = new Path2D(); for (const [i, j] of liens) { p.moveTo(...pts[i]); p.lineTo(...pts[j]); }
  calque(c, k => { k.lineCap = 'round'; k.strokeStyle = rgba(pal.lueur, a); k.lineWidth = 6; k.stroke(p); }, { filtre: 'blur(4px)', mode: 'lighter' });
  calque(c, k => { k.lineCap = 'round'; k.strokeStyle = rgba(pal.clair, a); k.lineWidth = 1.4; k.stroke(p); }, { mode: 'lighter' });
}

/** The glowing edge of a cloud of gas. */
function lisere(c, chemin, pal, { w = 8, a = 0.8 } = {}) {
  calque(c, k => { k.lineJoin = 'round'; k.strokeStyle = rgba(pal.vif, a); k.lineWidth = w; k.stroke(chemin); }, { filtre: `blur(${w}px)`, mode: 'lighter' });
  calque(c, k => { k.lineJoin = 'round'; k.strokeStyle = rgba(pal.clair, a * 0.6); k.lineWidth = w * 0.25; k.stroke(chemin); }, { filtre: 'blur(1.5px)', mode: 'lighter' });
}

/** Dots of light along a curve: the path a body would have followed. */
function pointilles(c, f, pal, { n = 22, r = 2.4, a = 0.7 } = {}) {
  for (let i = 0; i <= n; i++) { const [x, y] = f(i / n); lueur(c, x, y, r * 4, pal.lueur, a * 0.5); lueur(c, x, y, r, '#ffffff', a); }
}

/** The curved edge of a planet across the bottom of the picture; `contre`: the star rises behind it. */
const horizon = (c, y, pal, { R = 900, contre = false, graine = 3 } = {}) => planete(c, 256, y + R, R, pal, { type: 'gaz', lumiere: -Math.PI / 2, bandes: 50, rot: 0, atmo: 1.6, contre, graine, nuit: 0.03 });

/** A column of dust rising from the bottom to a tip at (x, y), ragged at its edges. */
function colonne(x, y, larg, graine) {
  const g = [], d = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, yy = y + (T + 20 - y) * t, w = larg * (0.18 + 0.82 * t ** 0.7) * (1 + 0.28 * bruit(t * 6, graine));
    g.push([x - w + bruit(t * 9, graine + 3) * 18, yy]); d.push([x + w + bruit(t * 9, graine + 7) * 18, yy]);
  }
  const p = new Path2D(); p.moveTo(x, y - larg * 0.12);
  for (const q of d) p.lineTo(...q);
  for (const q of g.reverse()) p.lineTo(...q);
  p.closePath(); return p;
}

/** A thick band between two points, to fill with gas. */
function bande(a, b, w) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), nx = -dy / l * w / 2, ny = dx / l * w / 2;
  return trace([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]]);
}

/** A front of gas thrown out by a star, between two angles: the arc of a ring of gas. */
function front(c, x, y, r, de, a, pal, { epais = 0.1, force = 1, graine = 1 } = {}) {
  const p = new Path2D(); p.moveTo(x, y); p.arc(x, y, r * 1.8, de, a); p.closePath();
  c.save(); c.clip(p); anneauGaz(c, x, y, r, pal, { epais, coeur: false, dedans: 0, force, graine }); c.restore();
}

/** A nebula in the shape of a heart. */
function coeurNebuleuse(c, x, y, k, pal, graine) {
  const h = pose(COEUR, x, y, k);
  nebuleuse(c, h, pal, { graine, flou: 14, boite: boite(x, y, 300 * k), echelle: 100, veines: 0.45, seuil: 0.16 });
  lisere(c, h, pal, { w: 7, a: 0.7 });
  champ(c, pal, graine + 5, { densite: 0.15, zone: boite(x, y, 220 * k), vives: 0 });
}

/** The four Forms as small emblems: the moon, the shielded planet, the ring of gas, the black hole. */
const EMBLEMES = [
  (c, x, y, r) => { orbite(c, x, y, r * 0.98, r * 0.3, -0.45, cyan, { w: 1.4, partie: 'arriere' }); planete(c, x, y, r * 0.6, cyan, { type: 'lune', graine: 4 }); orbite(c, x, y, r * 0.98, r * 0.3, -0.45, cyan, { w: 1.4, partie: 'avant' }); orbital(c, ...polaire(0.9, r * 0.75, x, y), r * 0.13, cyan); },
  (c, x, y, r) => { planete(c, x, y, r * 0.5, azur, { graine: 2 }); bulle(c, x, y, r * 0.86, azur, { epais: 0.09 }); },
  (c, x, y, r) => anneauGaz(c, x, y, r * 0.6, soleil, { epais: 0.3, graine: 3 }),
  (c, x, y, r) => trouNoir(c, x, y, r * 0.26, vide, { etendue: 3.3, graine: 2 })
];

/** The badge of a Form, shared by its portrait and its token. */
const FORMES = {
  satellite: c => {
    orbite(c, 256, 256, 236, 70, -0.42, cyan, { partie: 'arriere', w: 3 }); planete(c, 256, 256, 158, cyan, { type: 'lune', graine: 5, lumiere: -2.4 });
    orbite(c, 256, 256, 236, 70, -0.42, cyan, { partie: 'avant', w: 3 }); const p = surOrbite(256, 256, 236, 70, -0.42, 0.95); orbital(c, p.x, p.y, 30, cyan, { graine: 5 });
  },
  bastion: c => { planete(c, 256, 256, 118, azur, { graine: 3, lumiere: -2.3 }); bulle(c, 256, 256, 206, azur, { epais: 0.07, graine: 2 }); },
  halo: c => anneauGaz(c, 256, 256, 160, soleil, { epais: 0.28, graine: 4, dedans: 0.5 }),
  anchor: c => trouNoir(c, 256, 256, 70, vide, { etendue: 3.3, graine: 1 }),
  module: c => cristal(c, 256, 256, 430, soleil, { graine: 2, larg: 0.44 })
};

export const SCENES = {
  /* ---------------- Héliarque ---------------- */
  heliarque: c => {
    fond(c, soleil, 1); const o = [256, 370, 240, 52, -0.1];
    orbite(c, ...o, soleil, { partie: 'arriere', w: 2.4 }); etre(c, BUSTE, 256, 300, 1.12, soleil, { coeur: 13, poitrine: [0, 120], graine: 2 }); orbite(c, ...o, soleil, { partie: 'avant', w: 2.4 });
    for (const a of [0.55, 2.2, 3.7]) { const p = surOrbite(...o, a); orbital(c, p.x, p.y, 15 + p.z * 5, soleil, { graine: a * 3 }); }
  },
  orbitals: c => { fond(c, soleil, 2); systeme(c, 256, 256, soleil, [{ rx: 222, ry: 90, rot: -0.3, w: 2.4, corps: [0.3, 1.55, 2.75, 3.95, 5.15].map(a => ({ a, r: 27 })) }], () => astre(c, 256, 256, 72, soleil, { graine: 3 })); },
  'techniques-stellaires': c => { fond(c, vide, 13, { etoiles: 0.8 }); galaxie(c, 256, 256, 246, vide, { incl: 0.58, rot: -0.5, bras2: cyan, graine: 2 }); },
  'synchronisation-orbitale': c => {
    fond(c, cyan, 14); orbite(c, 256, 256, 200, 74, -0.35, cyan, { w: 1.6, force: 0.6 }); orbite(c, 256, 256, 94, 34, -0.35, cyan, { w: 2 });
    trainee(c, courbe([168, 288], [214, 214], [300, 300], [344, 224]), 16, cyan, { monte: false, w0: 4, filets: 3 }); astre(c, 168, 288, 58, cyan, { graine: 2 }); astre(c, 344, 224, 58, cyan, { graine: 5 });
  },
  'evolution-orbitale': c => {
    fond(c, soleil, 15); const f = courbe([30, 480], [170, 440], [300, 300], [366, 170]); trainee(c, f, 30, soleil, { graine: 2, filets: 4 });
    orbital(c, ...f(0.22), 14, soleil, { graine: 3 }); orbital(c, ...f(0.52), 27, soleil, { graine: 4 }); astre(c, 366, 170, 84, soleil, { graine: 6 });
  },
  'matrice-orbitale': c => {
    fond(c, vide, 16); nebuleuse(c, disque(256, 256, 190), azur, { graine: 3, flou: 50, boite: boite(256, 256, 440), force: 0.75 });
    for (const [x, y, r, p] of [[256, 256, 30, blanc], [160, 184, 20, cyan], [356, 166, 22, azur], [380, 318, 19, soleil], [258, 386, 17, vide], [130, 326, 20, azur], [292, 96, 13, cyan]]) { orbital(c, x, y, r, p, { graine: x }); etincelle(c, x, y, r * 3.6, p.clair, 0.9, 0); }
  },
  'commandement-parallele': c => { fond(c, azur, 17); comete(c, courbe([10, 290], [190, 320], [320, 190], [400, 140]), 26, cyan, { graine: 2 }); comete(c, courbe([50, 430], [230, 460], [370, 320], [440, 268]), 26, soleil, { graine: 3 }); },
  'transcendance-des-formes': c => {
    fond(c, soleil, 18); for (const s of [-1, 1]) faisceau(c, 256, 256, s * Math.PI / 2 - 0.12, 270, 64, blanc, { noeuds: 3 });
    trouNoir(c, 256, 256, 40, soleil, { incl: 0.2, rot: -0.12, etendue: 4.8, graine: 3 }); point(c, 256, 256, 26, blanc);
  },
  'noyau-supercritique': c => {
    fond(c, soleil, 19); flammes(c, 256, 256, 116, blanc, { haut: 0.75, graine: 4 }); astre(c, 256, 256, 116, blanc, { graine: 12, chaleur: 0.1, portee: 2.4, rayons: 1.2 });
    etincelles(c, 256, 256, soleil, { n: 50, r0: 130, r1: 240, graine: 5 });
  },
  'reacteur-autonome': c => {
    fond(c, soleil, 20); orbite(c, 256, 256, 196, 196, 0, soleil, { w: 1.4, force: 0.45 }); astre(c, 256, 256, 94, soleil, { graine: 4 });
    trainee(c, arc(256, 256, 196, -Math.PI / 2 + 0.4, Math.PI * 1.5 - 0.15), 20, soleil, { graine: 3, filets: 3 }); orbital(c, ...polaire(Math.PI * 1.5 - 0.15, 196), 25, blanc);
  },
  'etat-de-supernova': c => { fond(c, soleil, 21); coquille(c, 256, 256, 196, soleil, { graine: 3 }); lueur(c, 256, 256, 170, '#fff3d0', 0.9); point(c, 256, 256, 44, blanc); etincelles(c, 256, 256, soleil, { n: 50, r0: 60, r1: 220 }); },
  'corps-orbital': c => {
    fond(c, cyan, 22); const o = [256, 296, 206, 50, -0.16]; orbite(c, ...o, cyan, { partie: 'arriere', w: 2.6 }); etre(c, FIGURE, 256, 262, 1.14, cyan, { graine: 3 }); orbite(c, ...o, cyan, { partie: 'avant', w: 2.6 });
    for (const [a, p] of [[0.6, cyan], [1.9, azur], [3.4, soleil]]) { const q = surOrbite(...o, a); orbital(c, q.x, q.y, 17 + q.z * 5, p, { graine: a * 5 }); }
  },
  'combustion-de-secours': c => { fond(c, soleil, 23); flammes(c, 256, 292, 128, soleil, { haut: 1.0, vers: -Math.PI / 2, graine: 3 }); braise(c, 256, 292, 128, soleil, { fissures: 2.4, graine: 6 }); },
  'not-yet': c => { fond(c, aube, 24); coeurNebuleuse(c, 256, 262, 1.6, aube, 4); point(c, 256, 240, 22, aube); },
  // A star being born at the tip of a column of dust, throwing a jet
  'invocation-orbitale': c => {
    fond(c, soleil, 25, { poussiere: 0.4 }); lueur(c, 300, 120, 260, soleil.lueur, 0.5);
    pilier(c, colonne(392, 300, 70, 5), soleil, { graine: 6, boite: [290, 280, 222, 232], lumiere: -2.2 }); pilier(c, colonne(214, 180, 118, 2), soleil, { graine: 4, boite: [60, 150, 330, 362], lumiere: -2.0 });
    faisceau(c, 214, 160, -Math.PI / 2 - 0.25, 150, 30, blanc, { noeuds: 2 }); faisceau(c, 214, 160, Math.PI / 2 - 0.25, 30, 20, blanc);
    point(c, 214, 160, 26, blanc); lueur(c, 214, 160, 90, soleil.lueur, 0.6);
  },
  recall: c => { fond(c, soleil, 26); for (let i = 0; i < 3; i++) comete(c, t => polaire(TAU * i / 3 + t * 3.0, 236 - t * 150), 20, soleil, { graine: i + 1 }); orbital(c, 256, 256, 62, soleil, { graine: 3 }); },
  'transform-slot': c => { fond(c, vide, 27); orbite(c, 256, 256, 142, 142, 0, vide, { w: 1.4, force: 0.5 }); EMBLEMES.forEach((dessin, i) => dessin(c, ...polaire(TAU * i / 4 - Math.PI * 0.75, 142), 84)); point(c, 256, 256, 16, blanc); },

  /* ---------------- Formes ---------------- */
  satellite: c => { fond(c, cyan, 3); FORMES.satellite(c); },
  bastion: c => { fond(c, azur, 5); FORMES.bastion(c); },
  halo: c => { fond(c, soleil, 4); FORMES.halo(c); },
  anchor: c => { fond(c, vide, 6); FORMES.anchor(c); },
  'satellite-jeton': FORMES.satellite,
  'bastion-jeton': FORMES.bastion,
  'halo-jeton': FORMES.halo,
  'anchor-jeton': FORMES.anchor,
  inertia: c => {
    fond(c, azur, 28); for (let i = 0; i < 7; i++) { const y0 = 120 + i * 45, s = y0 < 256 ? -1 : 1, e = Math.abs(y0 - 256); trainee(c, courbe([-10, y0], [120, y0], [200, y0 + s * Math.max(40, 160 - e)], [520, y0 + s * (190 - e * 0.4)]), 5, soleil, { monte: false, w0: 1, filets: 1, graine: i }); }
    bulle(c, 300, 256, 150, azur, { choc: Math.PI, epais: 0.06, graine: 3 }); planete(c, 300, 256, 66, azur, { graine: 2, lumiere: Math.PI * 0.85 });
  },
  'egide-vectorielle': c => {
    fond(c, azur, 29); arme(c, ECU, 276, 270, 1.6, azur, { graine: 3 }); trainee(c, courbe([10, 30], [90, 80], [190, 170]), 22, soleil, { graine: 2, filets: 3 });
    comete(c, courbe([196, 176], [260, 120], [330, 92], [420, 70]), 18, soleil, { graine: 4 }); point(c, 196, 178, 20, blanc); etincelles(c, 196, 178, soleil, { n: 26, r0: 12, r1: 80, de: Math.PI * 0.6, a: Math.PI * 1.6 });
  },
  'onde-de-resonance': c => { fond(c, azur, 30); for (const [r, f] of [[104, 1], [150, 0.8], [200, 0.6]]) anneauGaz(c, 256, 256, r, azur, { epais: 0.07, coeur: false, dedans: 0, force: f, graine: r }); astre(c, 256, 256, 58, azur, { graine: 6 }); },
  'impulsion-forcee': c => { fond(c, vide, 31); front(c, 92, 256, 140, -0.8, 0.8, vide, { graine: 2 }); front(c, 92, 256, 200, -0.7, 0.7, vide, { graine: 3, force: 0.7 }); astre(c, 92, 256, 62, vide, { graine: 2 }); comete(c, droite(190, 256, 420, 256), 34, soleil, { graine: 2 }); },
  'flash-photospherique': c => { fond(c, blanc, 32, { etoiles: 0.6 }); lueur(c, 256, 256, 300, blanc.lueur, 0.6); etincelle(c, 256, 256, 250, blanc.clair, 1, 0, 8); astre(c, 256, 256, 56, blanc, { portee: 3, force: 1.3 }); lueur(c, 256, 256, 110, '#ffffff', 1); },
  'singularite-relayee': c => {
    fond(c, vide, 33); for (let i = 0; i < 3; i++) trainee(c, t => polaire(TAU * i / 3 + 0.3 + t * 2.0, 196 - t * 120), 13, cyan, { graine: i + 2, filets: 2 });
    trouNoir(c, 256, 256, 42, vide, { etendue: 3, graine: 4 }); for (let i = 0; i < 3; i++) orbital(c, ...polaire(TAU * i / 3 + 0.3, 196), 26, cyan, { graine: i + 2 });
  },
  'horizon-evenementiel': c => { fond(c, vide, 12); trouNoir(c, 256, 256, 92, blanc, { etendue: 2.7, incl: 0.22, rot: 0.18, graine: 2 }); },
  'vecteur-de-collision': c => { fond(c, soleil, 34); comete(c, courbe([0, 20], [150, 110], [340, 330]), 54, soleil, { graine: 2, filets: 6 }); etincelles(c, 340, 330, soleil, { n: 30, r0: 40, r1: 130, de: -0.6, a: 1.9 }); },
  'propulsion-stellaire': c => { fond(c, cyan, 35); trainee(c, courbe([40, 530], [130, 450], [210, 384]), 56, cyan, { filets: 5, graine: 2 }); etre(c, LEVEE, 276, 262, 0.68, cyan, { rot: 0.5, graine: 4 }); },
  'impact-vectoriel': c => {
    fond(c, soleil, 36); planete(c, 410, 420, 220, soleil, { type: 'roche', lumiere: -2.4, graine: 3 }); comete(c, courbe([0, 40], [110, 90], [254, 262]), 34, cyan, { graine: 2 });
    ondes(c, 260, 268, [36, 58], cyan, { w: 3, aplat: 0.5, rot: -0.8 }); point(c, 258, 266, 26, blanc); etincelles(c, 258, 266, cyan, { n: 30, r0: 14, r1: 110, de: Math.PI * 0.75, a: Math.PI * 1.75 });
  },

  /* ---------------- Techniques ---------------- */
  // A star running so fast that it pushes a wave of gas before it
  'acceleration-d-urgence': c => {
    fond(c, cyan, 37); for (let i = -2; i <= 2; i++) trainee(c, droite(-20 + i * 20, 470 - i * 30, 300 - Math.abs(i) * 30 + i * 8, 212 + i * 12 + Math.abs(i) * 20), 6 - Math.abs(i), cyan, { filets: 1, graine: i + 3 });
    front(c, 326, 196, 74, -1.9, 0.6, cyan, { epais: 0.16, graine: 2 }); astre(c, 326, 196, 42, cyan, { graine: 3 });
  },
  // A pulsar, its two beams sweeping the sky
  'balise-orbitale': c => {
    fond(c, soleil, 38); for (const s of [-1, 1]) { faisceau(c, 256, 256, s * Math.PI / 2 - 0.4, 290, 140, soleil, { force: 1.5 }); faisceau(c, 256, 256, s * Math.PI / 2 - 0.4, 260, 60, blanc); }
    orbite(c, 256, 256, 70, 24, -0.4, soleil, { w: 2 }); orbite(c, 256, 256, 104, 36, -0.4, soleil, { w: 1.4, force: 0.6 }); point(c, 256, 256, 26, blanc); orbital(c, 256, 256, 20, blanc);
  },
  // A cluster of galaxies bending the light of those behind into arcs
  'cartographie-gravitationnelle': c => {
    fond(c, vide, 39); for (const [x, y, r, rot] of [[84, 90, 30, 0.4], [430, 120, 24, -0.8], [96, 420, 26, 1.2], [420, 410, 32, -0.2], [380, 250, 16, 0.9]]) galaxie(c, x, y, r, soleil, { incl: 0.45, rot, graine: x });
    lueur(c, 256, 256, 120, '#ffe0a8', 0.7); amas(c, 256, 256, 70, soleil, { n: 500, graine: 2 });
    for (const [a0, a1, r] of [[-2.6, -1.6, 150], [-1.2, -0.2, 158], [0.3, 1.0, 146], [1.5, 2.6, 154]]) trainee(c, arc(256, 256, r, a0, a1), 8, azur, { monte: false, w0: 1, filets: 2, graine: a0 + 5 });
  },
  'compression-gravitationnelle': c => {
    fond(c, vide, 40); for (let i = 0; i < 10; i++) trainee(c, t => polaire(TAU * i / 10 + t * 0.6, 246 - t * 176), 10, vide, { graine: i, filets: 2 });
    bulle(c, 256, 256, 84, vide, { epais: 0.1, graine: 2 }); astre(c, 256, 256, 42, vide, { portee: 2.8, graine: 5 });
  },
  'convergence-stellaire': c => {
    fond(c, vide, 41); for (const [x, y, p] of [[70, 80, cyan], [442, 80, soleil], [70, 432, soleil], [442, 432, cyan]]) comete(c, droite(x, y, x + (256 - x) * 0.55, y + (256 - y) * 0.55), 22, p, { graine: x + y });
    astre(c, 256, 256, 58, blanc, { graine: 4 });
  },
  'derivation-structurelle': c => {
    fond(c, azur, 42); trainee(c, droite(-10, 290, 196, 266), 18, sang, { graine: 2, filets: 3 }); planete(c, 236, 262, 48, azur, { graine: 4, lumiere: Math.PI });
    for (const a of [-0.55, 0, 0.55]) comete(c, t => polaire(a * (0.3 + 0.7 * t), 70 + t * 150, 236, 262), 16, azur, { graine: a * 7 + 3 });
  },
  'effondrement-de-constellation': c => {
    fond(c, sang, 43); const pts = [0, 1, 2, 3, 4].map(i => polaire(sommet(i, 5) + 0.1, 208)); lignes(c, pts, [[0, 1], [1, 2], [2, 3], [3, 4], [1, 4]], sang, 0.45);
    [cyan, azur, soleil, vide, soleil].forEach((p, i) => { trainee(c, t => polaire(sommet(i, 5) + 0.1 + t * 0.55, 200 - t * 130), 10, p, { filets: 2, graine: i }); orbital(c, ...pts[i], 24, p, { graine: i + 2 }); });
    trouNoir(c, 256, 256, 44, sang, { etendue: 3, graine: 5 });
  },
  'forge-stellaire': c => { fond(c, soleil, 44); astre(c, 256, 220, 150, soleil, { graine: 6, portee: 1.9 }); cristal(c, 256, 290, 250, blanc, { graine: 3 }); etincelles(c, 256, 290, soleil, { n: 60, r0: 70, r1: 230, graine: 3 }); },
  // A passage through space, showing another sky
  'passage-orbital': c => {
    fond(c, cyan, 45); lueur(c, 256, 256, 250, cyan.lueur, 0.5);
    c.save(); c.clip(disque(256, 256, 150)); fond(c, soleil, 9, { force: 1.3, poussiere: 0.3, vives: 0.4 }); galaxie(c, 256, 256, 96, soleil, { incl: 0.45, rot: 0.4, graine: 3 }); c.restore();
    ondes(c, 256, 256, [150], cyan, { w: 5 }); ondes(c, 256, 256, [162], cyan, { w: 2, force: 0.5 });
  },
  'rail-orbital': c => {
    fond(c, sang, 46); for (const [x, y, r, p, l] of [[120, 372, 48, azur, -0.6], [262, 160, 58, soleil, 2.4], [402, 330, 44, vide, -2.2]]) planete(c, x, y, r, p, { graine: x, lumiere: l });
    comete(c, courbe([-20, 500], [10, 300], [190, 250], [190, 60], [370, 90], [330, 300], [460, 330]), 13, soleil, { graine: 2 });
  },
  'reconfiguration-instantanee': c => { fond(c, vide, 47); [cyan, azur, soleil, vide].forEach((p, i) => comete(c, arc(256, 256, 160, TAU * i / 4 - 1.5, TAU * i / 4 - 0.25), 26, p, { graine: i + 2 })); point(c, 256, 256, 20, blanc); },
  'reconstitution-structurelle': c => {
    fond(c, aube, 48); planete(c, 256, 256, 100, aube, { type: 'roche', lumiere: -2.2, graine: 5 });
    for (let i = 0; i < 8; i++) { const a = TAU * i / 8 + 0.2, d = 160 + (i % 3) * 24, [x, y] = polaire(a, d), r = 16 + (i * 7 % 5) * 4; trainee(c, droite(...polaire(a, d + 80), x, y), r * 0.8, aube, { filets: 2, graine: i }); braise(c, x, y, r, aube, { fissures: 1.6, graine: i + 2 }); }
  },
  'reecriture-vectorielle': c => {
    fond(c, vide, 49); pointilles(c, droite(60, 440, 470, 140), cyan, { n: 16, r: 4, a: 0.8 });
    comete(c, courbe([60, 440], [250, 300], [140, 120], [330, 96]), 30, vide, { graine: 3 }); point(c, 60, 440, 12, cyan);
  },
  'translation-orbitale': c => {
    fond(c, cyan, 9); etre(c, FIGURE, 140, 300, 0.7, cyan, { force: 0.4, coeur: 0, halo: 0.3, graine: 2 }); poussiere(c, 140, 300, cyan, { n: 70, r1: 150, aplat: 1.5, graine: 3 });
    trainee(c, courbe([140, 230], [190, 40], [330, 50], [368, 180]), 18, cyan, { graine: 4, filets: 3 }); etre(c, FIGURE, 370, 290, 0.95, cyan, { graine: 5 });
  },

  /* ---------------- Soothing Star ---------------- */
  'soothing-star': c => { fond(c, aube, 8); nebuleuse(c, disque(256, 256, 200), aube, { flou: 60, force: 0.75, graine: 2, boite: boite(256, 256, 460) }); astre(c, 256, 256, 98, aube, { graine: 2 }); },
  'sillage-apaisant': c => { fond(c, aube, 50); comete(c, courbe([0, 470], [170, 500], [240, 200], [384, 156]), 40, aube, { filets: 6, graine: 2 }); poussiere(c, 200, 400, aube, { n: 30, r1: 120, graine: 3 }); },
  'presences-apaisantes': c => {
    fond(c, aube, 51); aurore(c, t => [10 + t * 492, 330 - Math.sin(t * Math.PI) * 50], 230, aube, { graine: 2 }); horizon(c, 386, aube, { graine: 2 });
    for (const [x, k] of [[150, 0.42], [256, 0.5], [362, 0.42]]) etre(c, FIGURE, x, 386 - 202 * k, k, aube, { coeur: 12, graine: x });
  },
  // The star rising behind a planet, seen from its orbit
  'second-dawn': c => { fond(c, aube, 52, { centre: [256, 360] }); lueur(c, 256, 352, 300, soleil.lueur, 0.6); astre(c, 256, 356, 68, soleil, { portee: 3, rayons: 1 }); etincelle(c, 256, 350, 200, soleil.clair, 1, 0, 8); horizon(c, 352, azur, { contre: true }); lueur(c, 256, 352, 70, '#ffffff', 0.8); },

  /* ---------------- Héliarque (refonte) ---------------- */
  'refonte-heliarque': c => { fond(c, sang, 60); etre(c, BUSTE, 256, 300, 1.12, sang, { coeur: 0, graine: 3 }); astre(c, 256, 430, 62, soleil, { portee: 3.4, rayons: 1.3, pointes: 12, graine: 4 }); etincelles(c, 256, 430, soleil, { n: 50, r0: 70, r1: 220 }); },
  'refonte-orbitals': c => { fond(c, soleil, 61); for (let i = 0; i < 3; i++) comete(c, arc(256, 256, 150, sommet(i, 3) - 1.8, sommet(i, 3)), 30, soleil, { graine: i + 2 }); lueur(c, 256, 256, 80, soleil.lueur, 0.5); },
  // A disc of dust turning around a shard as it takes shape
  'refonte-faconnage': c => {
    fond(c, soleil, 62); anneaux(c, 256, 300, 80, 236, 0.3, -0.12, soleil, { partie: 'arriere', graine: 2 }); lueur(c, 256, 300, 230, soleil.lueur, 0.35);
    cristal(c, 256, 246, 230, soleil, { graine: 4 }); anneaux(c, 256, 300, 80, 236, 0.3, -0.12, soleil, { partie: 'avant', graine: 2 });
  },
  'refonte-maitrise': c => {
    fond(c, soleil, 63); orbite(c, 256, 268, 150, 150, 0, soleil, { w: 1.4, force: 0.5 });
    for (let i = 0; i < 3; i++) { const [x, y] = polaire(sommet(i, 3), 150, 256, 268); orbite(c, x, y, 54, 54, 0, soleil, { w: 1.4 }); orbital(c, x, y, 26, soleil, { graine: i + 4 }); orbital(c, ...polaire(i * 2.1, 54, x, y), 9, blanc, { graine: i }); }
    astre(c, 256, 268, 40, blanc, { graine: 3 });
  },
  'refonte-impregnation': c => { fond(c, cyan, 64); arme(c, EPEE, 256, 270, 1.3, cyan, { graine: 2 }); point(c, 256, 30, 12, cyan); },
  'refonte-assemblage': c => {
    fond(c, soleil, 65); for (const [x, y] of [[150, 340], [362, 340]]) trainee(c, droite(x, y, 256, 236), 12, soleil, { filets: 2, graine: x });
    cristal(c, 150, 340, 150, soleil, { rot: -0.6, graine: 1 }); cristal(c, 362, 340, 150, soleil, { rot: 0.6, graine: 3 }); cristal(c, 256, 210, 200, soleil, { graine: 5 });
  },
  // A comet broken in a string of pieces that follow the same path
  'refonte-controle': c => {
    fond(c, soleil, 66); astre(c, 410, 400, 90, soleil, { graine: 2 }); const f = courbe([20, 90], [200, 40], [330, 160], [330, 290]);
    for (let i = 0; i < 6; i++) { const t = 0.12 + i * 0.16, [x, y] = f(t), [a, b] = f(t - 0.08); comete(c, droite(a, b, x, y), 9 + i, soleil, { graine: i, filets: 1 }); orbital(c, x, y, 8 + i * 2.4, soleil, { graine: i + 3 }); }
  },
  'refonte-lancer': c => { fond(c, soleil, 67); croissant(c, 180, 340, 140, soleil, { lumiere: -0.7, graine: 3 }); comete(c, courbe([210, 300], [270, 220], [400, 110]), 40, soleil, { graine: 2 }); },
  'refonte-matrice': c => { fond(c, vide, 68); amas(c, 256, 256, 200, soleil, { graine: 4 }); },
  'refonte-domination': c => {
    fond(c, vide, 69); astre(c, 256, 256, 116, vide, { graine: 4, taches: 0.4 });
    [cyan, soleil, azur, sang].forEach((p, i) => { const a = TAU * i / 4 + 0.5, q = polaire(a, 206); trainee(c, courbe(q, polaire(a + 0.5, 170), polaire(a + 0.9, 124)), 8, p, { monte: false, w0: 2, filets: 2, graine: i }); orbital(c, ...q, 18, p, { graine: i + 5 }); });
  },
  // The web of gas that joins the galaxies
  'refonte-architecture': c => {
    fond(c, vide, 70, { etoiles: 0.6, vives: 0.5 }); const n = [[70, 90], [210, 60], [360, 96], [470, 60], [140, 210], [300, 230], [450, 250], [60, 340], [220, 360], [380, 390], [120, 470], [300, 480], [470, 440]];
    const l = [[0, 1], [1, 2], [2, 3], [0, 4], [1, 4], [1, 5], [2, 5], [2, 6], [3, 6], [4, 5], [5, 6], [4, 7], [4, 8], [5, 8], [5, 9], [6, 9], [7, 8], [8, 9], [7, 10], [8, 10], [8, 11], [9, 11], [9, 12], [6, 12], [10, 11], [11, 12]];
    const p = new Path2D(); for (const [i, j] of l) p.addPath(bande(n[i], n[j], 14)); nebuleuse(c, p, vide, { graine: 3, flou: 11, veines: 0.4, echelle: 80, seuil: 0.2 }); lignes(c, n, l, vide, 0.3);
    n.forEach(([x, y], i) => { lueur(c, x, y, 64, soleil.lueur, 0.6); galaxie(c, x, y, 14 + (i % 3) * 5, soleil, { incl: 0.5, rot: i, graine: i }); point(c, x, y, 6 + (i % 3) * 2, soleil); });
  },
  'refonte-remodelage': c => {
    fond(c, soleil, 71); const g = new Path2D(); g.rect(0, 0, 256, T); const d = new Path2D(); d.rect(256, 0, 256, T);
    c.save(); c.clip(g); braise(c, 256, 256, 168, soleil, { graine: 5, fissures: 1.4 }); c.restore(); c.save(); c.clip(d); cristal(c, 256, 256, 400, soleil, { larg: 0.8, coeur: false, graine: 2 }); c.restore();
    faisceau(c, 256, 256, -Math.PI / 2, 230, 14, blanc); faisceau(c, 256, 256, Math.PI / 2, 230, 14, blanc); point(c, 256, 256, 18, blanc);
  },
  // A great star in a cloud blown into two lobes
  'refonte-noyau': c => {
    fond(c, soleil, 72); for (const s of [-1, 1]) { const l = pose(new Path2D('M0,0 C70,-10 120,-70 110,-150 C100,-210 30,-230 0,-230 C-30,-230 -100,-210 -110,-150 C-120,-70 -70,-10 0,0 Z'), 256, 256, 1, -0.5 + (s < 0 ? 0 : Math.PI)); nebuleuse(c, l, soleil, { graine: s + 4, flou: 12, veines: 0.5, echelle: 90, seuil: 0.14 }); lisere(c, l, soleil, { w: 5, a: 0.45 }); }
    anneauGaz(c, 256, 256, 60, soleil, { aplat: 0.35, rot: -0.5 + Math.PI / 2, epais: 0.4, coeur: false, graine: 2 }); point(c, 256, 256, 32, blanc);
  },
  'refonte-reallumage': c => {
    fond(c, soleil, 73); braise(c, 256, 256, 138, soleil, { graine: 2, fissures: 2.6 }); const m = trace([[0, 0], [512, 0], [512, 140], [0, 380]]);
    c.save(); c.clip(m); astre(c, 256, 256, 138, soleil, { nu: true, graine: 4 }); c.restore(); flammes(c, 256, 256, 138, soleil, { haut: 0.7, vers: -2.2, graine: 3 }); etincelles(c, 256, 256, soleil, { n: 40, r0: 150, r1: 240, de: -3.6, a: -0.6 });
  },
  'refonte-masse': c => { fond(c, soleil, 74); for (let i = 0; i < 12; i++) trainee(c, t => polaire(TAU * i / 12 + t * 0.9, 246 - t * 110), 7, soleil, { filets: 1, graine: i }); astre(c, 256, 256, 120, blanc, { graine: 11, sombre: 0.08 }); },
  'refonte-radiance': c => { fond(c, blanc, 75); nebuleuse(c, disque(256, 240, 220), soleil, { flou: 60, force: 0.8, graine: 2, boite: boite(256, 240, 480) }); etre(c, FIGURE, 256, 270, 1.05, soleil, { coeur: 18, graine: 3 }); },
  'refonte-supernova': c => { fond(c, soleil, 76); coquille(c, 256, 256, 218, soleil, { graine: 6 }); lueur(c, 256, 256, 120, '#fff0c8', 0.6); etre(c, FIGURE, 256, 262, 0.72, blanc, { coeur: 18, graine: 2 }); },
  'refonte-module': c => { fond(c, soleil, 10); lueur(c, 256, 256, 240, soleil.lueur, 0.4); FORMES.module(c); },
  'refonte-module-jeton': FORMES.module,
  'refonte-engager': c => {
    fond(c, soleil, 77); systeme(c, 256, 256, soleil, [{ rx: 210, ry: 76, rot: -0.25, w: 2.4, corps: [{ a: 0.9, dessin: (x, y, k) => cristal(c, x, y, 110 * k, soleil, { rot: 0.3, graine: 2 }) }] }], () => astre(c, 256, 256, 70, soleil, { graine: 5 }));
  },
  'refonte-liberer': c => {
    fond(c, soleil, 78); astre(c, 150, 370, 82, soleil, { graine: 3 });
    trainee(c, t => { const a = 0.9 - t * 1.69, r = 100 + t * 240; return [150 + Math.cos(a) * r, 370 + Math.sin(a) * r]; }, 22, soleil, { graine: 2 }); cristal(c, 388, 128, 108, soleil, { rot: 0.7, graine: 4 });
  },
  'refonte-impact': c => {
    fond(c, soleil, 79); planete(c, 410, 420, 180, soleil, { type: 'roche', lumiere: -2.4, graine: 6 }); arme(c, EPEE, 165, 165, 0.95, soleil, { rot: 2.36, graine: 2 });
    point(c, 292, 292, 30, blanc); etincelles(c, 292, 292, soleil, { n: 40, r0: 16, r1: 130 }); ondes(c, 296, 296, [40, 64], soleil, { w: 3, aplat: 0.45, rot: -0.78 });
  },
  'refonte-refection': c => { fond(c, aube, 80); nebuleuse(c, disque(256, 256, 210), aube, { flou: 40, force: 0.6, graine: 3, boite: boite(256, 256, 470) }); braise(c, 256, 256, 128, aube, { fissures: 2.8, graine: 7 }); orbite(c, 256, 256, 200, 60, -0.3, aube, { w: 2 }); poussiere(c, 256, 256, aube, { n: 40, r0: 150, r1: 230, graine: 4 }); },
  'refonte-impulsion': c => { fond(c, vide, 81); front(c, 96, 416, 140, -1.55, -0.02, vide, { graine: 2 }); front(c, 96, 416, 204, -1.45, -0.12, vide, { graine: 3, force: 0.7 }); astre(c, 96, 416, 60, vide, { graine: 3 }); comete(c, droite(190, 322, 400, 112), 34, soleil, { graine: 2 }); },
  'refonte-egide': c => { fond(c, azur, 82); arme(c, ECU, 256, 262, 1.75, azur, { graine: 4 }); astre(c, 256, 246, 44, soleil, { graine: 3 }); },
  'refonte-egide-partagee': c => { fond(c, aube, 83); planete(c, 188, 284, 68, aube, { graine: 2, lumiere: -2.0 }); planete(c, 336, 224, 54, azur, { graine: 4, lumiere: -2.6 }); bulle(c, 256, 256, 206, aube, { aplat: 0.84, epais: 0.07, graine: 3 }); },
  'refonte-recomposition': c => {
    fond(c, vide, 84); for (let i = 0; i < 2; i++) trainee(c, arc(256, 256, 196, i * Math.PI, i * Math.PI + 2.4), 12, soleil, { filets: 2, graine: i + 1 });
    for (let i = 0; i < 7; i++) cristal(c, ...polaire(TAU * i / 7 + 0.3, 150 + (i % 2) * 30), 34 + (i % 3) * 10, soleil, { rot: i, coeur: false, graine: i });
    cristal(c, 256, 256, 190, soleil, { graine: 3 });
  },
  'refonte-extra-attack': c => { fond(c, soleil, 85); arme(c, EPEE, 256, 256, 1.12, soleil, { rot: -0.62, graine: 2 }); arme(c, EPEE, 256, 256, 1.12, cyan, { rot: 0.62, graine: 5 }); point(c, 256, 240, 22, blanc); },
  'refonte-weapon-mastery': c => { fond(c, soleil, 86); orbite(c, 256, 256, 214, 214, 0, soleil, { w: 1.4, force: 0.5 }); arme(c, LANCE, 256, 262, 1.12, soleil, { rot: -0.7, graine: 2 }); arme(c, HACHE, 262, 262, 1.12, cyan, { rot: 0.7, graine: 4 }); point(c, 258, 262, 18, blanc); },
  'refonte-not-yet': c => { fond(c, aube, 87); coeurNebuleuse(c, 256, 262, 1.2, aube, 6); orbite(c, 256, 256, 212, 212, 0, aube, { w: 1.4, force: 0.6 }); for (let i = 0; i < 6; i++) orbital(c, ...polaire(sommet(i, 6), 212), 14, aube, { graine: i }); point(c, 256, 246, 20, blanc); },
  'refonte-second-dawn': c => {
    fond(c, aube, 88, { centre: [256, 380] }); lueur(c, 256, 382, 280, soleil.lueur, 0.5); astre(c, 256, 376, 60, soleil, { portee: 3, rayons: 1 }); etincelle(c, 256, 380, 170, soleil.clair, 1, 0, 8);
    horizon(c, 382, aube, { contre: true, graine: 4 }); lueur(c, 256, 382, 60, '#ffffff', 0.7); aurore(c, t => [t * 512, 384 - Math.sin(t * Math.PI) * 24], 190, aube, { graine: 3, force: 0.5 });
  },
  'refonte-soothing-star': c => { fond(c, aube, 89); astre(c, 334, 176, 80, aube, { graine: 3 }); croissant(c, 196, 330, 158, aube, { lumiere: -0.86, graine: 2 }); },
  'refonte-sillage-apaisant': c => { fond(c, aube, 90); comete(c, t => [26 + t * 388, 310 + Math.sin(t * 6.6) * 76 - t * 128], 34, aube, { graine: 2, filets: 5 }); for (const [x, y] of [[110, 430], [240, 420], [372, 400]]) point(c, x, y, 10, soleil); },
  'refonte-presences-apaisantes': c => { fond(c, aube, 91); bulle(c, 256, 250, 220, aube, { epais: 0.06, graine: 4 }); cristal(c, 256, 220, 150, aube, { graine: 2 }); for (const x of [126, 386]) etre(c, FIGURE, x, 346, 0.52, aube, { graine: x }); },

  /* ---------------- Cruel Sun ---------------- */
  'refonte-cruel-sun': c => { fond(c, sang, 7); flammes(c, 256, 256, 128, sang, { haut: 0.5, graine: 6 }); astre(c, 256, 256, 128, sang, { taches: 1, graine: 3, rayons: 1 }); },
  'refonte-cruel-radiance': c => {
    fond(c, sang, 92); front(c, 170, 256, 184, -0.6, 0.6, sang, { graine: 2 }); front(c, 170, 256, 250, -0.5, 0.5, sang, { graine: 3, force: 0.7 }); astre(c, 170, 256, 110, sang, { graine: 4, taches: 0.6 });
    flammes(c, 412, 256, 48, sang, { vers: Math.PI, haut: 0.7, graine: 3 }); planete(c, 412, 256, 48, sang, { type: 'roche', lumiere: Math.PI, graine: 6 });
  },
  'refonte-cruel-sun-burst': c => { fond(c, sang, 93); for (let i = 0; i < 8; i++) comete(c, t => polaire(TAU * i / 8 + 0.2, 92 + t * 130), 19, sang, { graine: i + 2 }); astre(c, 256, 256, 86, sang, { taches: 0.6, graine: 5 }); },
  // Three stars chasing each other on one figure-eight path, a dance with no end
  'refonte-merciless-geometry': c => {
    fond(c, sang, 94); const huit = t => { const a = t * TAU, d = 1 + Math.sin(a) ** 2; return [256 + 214 * Math.cos(a) / d, 262 + 214 * Math.sin(a) * Math.cos(a) / d]; };
    pointilles(c, huit, sang, { n: 72, r: 1.8, a: 0.6 }); for (let i = 0; i < 3; i++) trainee(c, t => huit(i / 3 - 0.3 + t * 0.3), 13, sang, { graine: i + 2, filets: 2 }); for (let i = 0; i < 3; i++) orbital(c, ...huit(i / 3), 30, sang, { graine: i + 3 });
  },
  // Three burning scars across a planet
  'refonte-sunscar': c => {
    fond(c, sang, 95); planete(c, 256, 256, 160, sang, { type: 'roche', lumiere: -2.4, graine: 4 }); const p = new Path2D();
    for (const [x, k] of [[-50, 0.9], [0, 1], [50, 0.85]]) p.addPath(new Path2D(`M${x - 60},${-130 * k} C${x - 20},${-50 * k} ${x + 10},${40 * k} ${x + 70},${130 * k}`), new DOMMatrix().translate(256, 256));
    c.save(); c.clip(disque(256, 256, 160)); for (const [w, col, b] of [[26, sang.lueur, 10], [11, sang.vif, 3], [4, sang.clair, 1]]) calque(c, k => { k.lineCap = 'round'; k.strokeStyle = rgba(col, 0.95); k.lineWidth = w; k.stroke(p); }, { filtre: `blur(${b}px)`, mode: 'lighter' }); c.restore();
  },
  'refonte-zenith': c => { fond(c, sang, 96); faisceau(c, 256, 140, Math.PI / 2, 300, 200, sang); faisceau(c, 256, 140, Math.PI / 2, 300, 90, sang); horizon(c, 404, sang, { graine: 5 }); astre(c, 256, 132, 78, sang, { graine: 2, taches: 0.4 }); },

  /* ---------------- Imprégnations ---------------- */
  'refonte-imp-condensation': c => { fond(c, vide, 100); galaxie(c, 370, 136, 112, vide, { incl: 0.6, rot: 0.3, graine: 4, bras2: cyan }); trainee(c, courbe([360, 140], [300, 220], [250, 240]), 14, vide, { filets: 2 }); arme(c, EPEE, 220, 300, 1.08, vide, { rot: 0.62, graine: 3 }); },
  'refonte-imp-guidage': c => { fond(c, cyan, 101); comete(c, arc(256, 256, 196, 1.2, -3.7), 22, cyan, { graine: 3 }); arme(c, HACHE, 262, 258, 1.1, cyan, { rot: 0.6, graine: 2 }); },
  'refonte-imp-incandescence': c => {
    fond(c, soleil, 11); const lame = d => [240 + Math.sin(0.62) * d, 290 - Math.cos(0.62) * d];
    for (const [d, r] of [[200, 26], [150, 34], [96, 38], [44, 34]]) flammes(c, ...lame(d), r, soleil, { vers: -Math.PI / 2, haut: 1.3, graine: d });
    arme(c, EPEE, 240, 290, 1.14, soleil, { rot: 0.62, graine: 4 }); etincelles(c, 320, 180, soleil, { n: 30, r0: 40, r1: 180, graine: 3, de: -2.6, a: -0.3 });
  },
  // Two stars joined by loops of plasma, as by the lines of a field
  'refonte-imp-polarite': c => {
    fond(c, vide, 102); for (const s of [-1, 1]) for (const [h, d, p] of [[64, 10, vide], [118, -14, cyan], [176, 20, vide]]) trainee(c, courbe([150, 256 + s * 12], [196 + d, 256 + s * h], [314 + d, 256 + s * (h + d)], [362, 256 + s * 10]), 6, p, { monte: false, w0: 1.5, filets: 2, graine: h + s });
    astre(c, 150, 256, 58, vide, { graine: 3 }); astre(c, 362, 256, 58, cyan, { graine: 5 });
  },
  'refonte-imp-propulsion': c => { fond(c, cyan, 103); trainee(c, courbe([10, 530], [80, 460], [150, 420]), 52, cyan, { filets: 4, graine: 2 }); arme(c, BOTTE, 268, 276, 1.28, cyan, { rot: -0.32, graine: 3 }); },
  'refonte-imp-ancrage': c => { fond(c, vide, 104); ondes(c, 256, 470, [170, 130], vide, { aplat: 0.18, w: 4 }); arme(c, ANCRE, 256, 280, 1.42, vide, { graine: 2 }); trouNoir(c, 256, 52, 16, vide, { etendue: 2.6, graine: 3 }); },
  'refonte-imp-blindage': c => { fond(c, azur, 105); bulle(c, 256, 262, 236, azur, { epais: 0.05, force: 0.7, graine: 2 }); arme(c, PLASTRON, 256, 262, 1.66, azur, { graine: 3 }); lisere(c, pose('M-86,64 C-40,84 40,84 86,64 M-80,90 C-40,108 40,108 80,90 M0,-90 L0,60', 256, 262, 1.66), azur, { w: 3, a: 0.6 }); },
  'refonte-imp-adherence': c => {
    fond(c, aube, 106); trainee(c, courbe([226, 250], [290, 200], [330, 170], [366, 170]), 16, aube, { monte: false, w0: 4, filets: 3, graine: 2 });
    planete(c, 196, 300, 112, aube, { graine: 3, lumiere: -1.6 }); planete(c, 384, 166, 44, aube, { type: 'lune', graine: 5, lumiere: -2.6 });
  },
  'refonte-imp-servomoteur': c => {
    fond(c, soleil, 107); anneauGaz(c, 256, 256, 176, soleil, { aplat: 0.32, epais: 0.22, coeur: false, graine: 2 }); orbital(c, 256, 256, 52, soleil, { graine: 4 });
    for (let i = 0; i < 2; i++) comete(c, arc(256, 256, 200, i * Math.PI + 0.2, i * Math.PI + 1.5, 64), 12, soleil, { graine: i + 3, filets: 2 });
  },
  'refonte-imp-surdensite': c => { fond(c, vide, 108); bulle(c, 256, 256, 210, vide, { epais: 0.04, graine: 3 }); cristal(c, 256, 256, 330, vide, { graine: 2 }); },
  'refonte-imp-thermoregulation': c => {
    fond(c, azur, 109); const demi = x => { const p = new Path2D(); p.rect(x, 0, 256, T); return p; };
    c.save(); c.clip(demi(0)); astre(c, 256, 256, 140, soleil, { graine: 4 }); c.restore();
    c.save(); c.clip(demi(256)); lueur(c, 256, 256, 250, azur.lueur, 0.5); planete(c, 256, 256, 140, azur, { type: 'lune', lumiere: Math.PI, graine: 3, atmo: 0.6 }); poussiere(c, 330, 256, azur, { n: 40, r0: 150, r1: 220, graine: 2 }); c.restore();
    faisceau(c, 256, 256, -Math.PI / 2, 236, 12, blanc); faisceau(c, 256, 256, Math.PI / 2, 236, 12, blanc);
  },

  /* ---------------- Windows and chat cards ---------------- */
  'fenetre-ciel': c => { fond(c, vide, 12, { etoiles: 1.4, force: 0.6, vives: 0.5 }); galaxie(c, 420, 96, 52, vide, { incl: 0.4, rot: 0.5, force: 0.6, graine: 3 }); },
  'fenetre-soleil': c => astre(c, 256, 256, 112, soleil, { portee: 2.2, graine: 3 })
};

/* -------------------------------------------- */

/** Pictures on a transparent background. */
const jeton = nom => nom.endsWith('-jeton') || nom === 'fenetre-soleil';
const taille = nom => nom === 'fenetre-ciel' ? T : jeton(nom) ? 400 : 256;
function dessiner(nom) {
  const c = toile(); SCENES[nom](c.getContext('2d'));
  finir(c, { jeton: jeton(nom) });
  return nom.endsWith('-jeton') ? cadrer(c) : c;
}

/** Enlarge a token's subject to the edges of its space, and let its glow die before them. */
function cadrer(c) {
  const { data } = c.getContext('2d').getImageData(0, 0, T, T), centre = T / 2;
  let portee = 1;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 130) continue;
    const n = (i - 3) / 4; portee = Math.max(portee, Math.abs(n % T - centre), Math.abs(Math.floor(n / T) - centre));
  }
  const k = Math.max(1, centre * 0.97 / portee), r = toile(), ctx = r.getContext('2d');
  ctx.imageSmoothingQuality = 'high'; ctx.translate(centre, centre); ctx.scale(k, k); ctx.drawImage(c, -centre, -centre);
  const img = ctx.getImageData(0, 0, T, T), d = img.data;
  for (let i = 3; i < d.length; i += 4) {
    if (d[i] > 200) continue;
    const n = (i - 3) / 4; d[i] *= Math.min(1, Math.max(0, (centre - Math.hypot(n % T - centre, Math.floor(n / T) - centre)) / (centre * 0.35)));
  }
  ctx.putImageData(img, 0, 0);
  return r;
}
const reduire = (c, t) => { const r = toile(t), k = r.getContext('2d'); k.imageSmoothingQuality = 'high'; k.drawImage(c, 0, 0, t, t); return r; };

/** The file of a picture, in base64: 256 px, 400 px for a token, 512 px for the sky of the windows. */
export const fichier = nom => reduire(dessiner(nom), taille(nom)).toDataURL('image/webp', 0.9).split(',')[1];

/** Contact sheet: each picture, with its size on a character sheet in the corner. */
export function planche(noms, colonnes = 8, t = 200) {
  const p = toile(colonnes * (t + 10) + 10, Math.ceil(noms.length / colonnes) * (t + 30) + 10), k = p.getContext('2d');
  k.fillStyle = '#22232b'; k.fillRect(0, 0, p.width, p.height); k.font = '13px sans-serif'; k.textAlign = 'center';
  noms.forEach((n, i) => {
    const x = 10 + (i % colonnes) * (t + 10), y = 10 + Math.floor(i / colonnes) * (t + 30);
    if (jeton(n)) { k.fillStyle = '#8d8f86'; k.fillRect(x, y, t, t); }
    const d = reduire(dessiner(n), 256); k.imageSmoothingQuality = 'high'; k.drawImage(d, x, y, t, t); k.drawImage(d, x + t - 34, y + t - 34, 32, 32); k.fillStyle = '#ddd'; k.fillText(n, x + t / 2, y + t + 16);
  });
  return p.toDataURL('image/png').split(',')[1];
}
