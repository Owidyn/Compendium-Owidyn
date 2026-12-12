/**
 * Outlines of the things the pictures show, drawn around (0, 0): people, weapons and armour. They are never drawn as
 * themselves, only filled with the stuff of stars (see matiere in dessin.js).
 */
import { PAL, etincelle, lueur, matiere, pose } from './dessin.js';

/**
 * A symmetric outline from its right half: a start point on the axis side, then segments ['L', x, y],
 * ['Q', cx, cy, x, y] or ['C', c1x, c1y, c2x, c2y, x, y]; the left half is the mirror, walked back.
 */
function symetrique(depart, segments) {
  const pts = [depart], m = ([x, y]) => `${-x},${y}`;
  for (const s of segments) pts.push(s.slice(-2));
  let d = `M${m(depart)} L${depart.join(',')}`;
  for (const s of segments) d += ` ${s[0]}${s.slice(1).join(',')}`;
  for (let i = segments.length - 1; i >= 0; i--) {
    const s = segments[i], debut = pts[i];
    if (s[0] === 'L') d += ` L${m(debut)}`;
    else if (s[0] === 'Q') d += ` Q${m(s.slice(1, 3))} ${m(debut)}`;
    else d += ` C${m(s.slice(3, 5))} ${m(s.slice(1, 3))} ${m(debut)}`;
  }
  return d + ' Z';
}
const tete = (y, rx, ry) => ` M${rx},${y} A${rx},${ry} 0 1 1 ${-rx},${y} A${rx},${ry} 0 1 1 ${rx},${y} Z`;

/** The legs and hips shared by the standing figures, from the waist down to the crotch. */
const JAMBES = [['Q', 30, -16, 40, 8], ['Q', 40, 50, 30, 100], ['Q', 32, 140, 20, 182], ['L', 24, 196], ['Q', 24, 202, 6, 202], ['L', 5, 190], ['Q', 8, 140, 8, 100], ['Q', 8, 40, 0, 18]];

/** A person standing, arms a little apart from the body, 400 high. */
export const FIGURE = symetrique([9, -152], [['L', 10, -140], ['Q', 28, -136, 46, -131], ['Q', 60, -127, 61, -110], ['Q', 66, -80, 68, -55], ['Q', 74, -20, 78, 12],
  ['C', 82, 24, 80, 42, 72, 46], ['Q', 63, 44, 65, 14], ['Q', 60, -18, 55, -52], ['Q', 50, -80, 44, -100], ['Q', 42, -72, 32, -42], ...JAMBES]) + tete(-176, 20, 25);

/** A person with both arms raised to the sky. */
export const LEVEE = symetrique([9, -152], [['L', 10, -140], ['Q', 26, -137, 40, -136], ['Q', 62, -160, 80, -196], ['Q', 96, -224, 108, -250],
  ['C', 106, -266, 116, -282, 128, -278], ['C', 138, -274, 136, -258, 128, -246], ['Q', 116, -218, 100, -186], ['Q', 84, -152, 62, -118], ['Q', 50, -104, 44, -96],
  ['Q', 40, -70, 32, -42], ...JAMBES]) + tete(-176, 20, 25);

/** Head and shoulders. */
export const BUSTE = symetrique([30, -34], [['L', 32, 0], ['C', 50, 12, 100, 20, 130, 36], ['C', 150, 46, 160, 70, 162, 100], ['L', 170, 190], ['L', 0, 190]]) + tete(-98, 60, 76);

/* Weapons, armour and the rest */
export const ECU = 'M0,-120 C38,-98 74,-92 104,-92 C106,-10 84,78 0,128 C-84,78 -106,-10 -104,-92 C-74,-92 -38,-98 0,-120 Z';
export const EPEE = 'M0,-190 L15,-160 L13,52 L-13,52 L-15,-160 Z M-66,46 C-34,58 34,58 66,46 C70,56 66,68 56,74 C28,66 -28,66 -56,74 C-66,68 -70,56 -66,46 Z M-8,68 L8,68 L7,128 L-7,128 Z M0,124 A17,17 0 1 1 -0.1,124 Z';
export const LANCE = 'M0,-200 C18,-166 26,-140 22,-118 L8,-96 L-8,-96 L-22,-118 C-26,-140 -18,-166 0,-200 Z M-15,-98 L15,-98 L10,-76 L-10,-76 Z M-6,-78 L6,-78 L6,190 L-6,190 Z';
export const HACHE = 'M-8,-150 L8,-150 L10,170 L-10,170 Z M8,-128 C44,-140 78,-150 104,-146 C122,-96 120,-50 98,-12 C72,-26 40,-36 8,-40 Z M-8,-112 L-46,-84 L-8,-58 Z';
export const ANCRE = 'M0,-160 A30,30 0 1 1 -0.1,-160 Z M0,-144 A14,14 0 1 0 0.1,-144 Z M-12,-102 L12,-102 L14,88 C56,80 84,54 94,18 L70,26 L108,-34 L138,30 L116,24 C104,86 60,130 0,138 C-60,130 -104,86 -116,24 L-138,30 L-108,-34 L-70,26 L-94,18 C-84,54 -56,80 -14,88 Z M-62,-78 L62,-78 L62,-56 L-62,-56 Z';
export const PLASTRON = 'M-72,-132 L-42,-132 C-36,-92 36,-92 42,-132 L72,-132 C88,-126 100,-114 106,-98 C86,-70 86,-34 104,-2 C104,44 88,88 70,122 C36,138 -36,138 -70,122 C-88,88 -104,44 -104,-2 C-86,-34 -86,-70 -106,-98 C-100,-114 -88,-126 -72,-132 Z';
export const BOTTE = 'M-52,-130 L44,-130 L40,-10 C46,26 78,42 116,48 C146,53 164,66 164,88 L164,100 L-8,100 L-14,112 L-58,112 L-60,80 C-62,40 -54,-20 -56,-70 C-57,-100 -55,-118 -52,-130 Z M-58,-150 L50,-150 L48,-124 L-56,-124 Z';
export const COEUR = 'M0,120 C-60,70 -128,20 -128,-48 C-128,-96 -92,-124 -58,-124 C-30,-124 -10,-108 0,-84 C10,-108 30,-124 58,-124 C92,-124 128,-96 128,-48 C128,20 60,70 0,120 Z';

const autour = (x, y, w, h = w) => [x - w / 2, y - h / 2, w, h];

/**
 * A being of stars: a person's outline filled with gas and stars, its edge burning, and a star where the heart is.
 * `forme`: FIGURE, LEVEE or BUSTE; `coeur`: radius of that star (0: none), at `poitrine` in the outline's units.
 */
export function etre(c, forme, x, y, k, pal, { rot = 0, coeur = 10, poitrine = [0, -100], graine = 1, force = 1, halo = 1 } = {}) {
  const p = pose(forme, x, y, k, rot), [u, v] = poitrine, cx = x + (u * Math.cos(rot) - v * Math.sin(rot)) * k, cy = y + (u * Math.sin(rot) + v * Math.cos(rot)) * k;
  matiere(c, p, pal, { graine, boite: autour(x, y, 600 * k), force, bord: Math.max(0.5, k * 0.9), halo, echelle: 70, eclat: 0.62 });
  if (coeur) { lueur(c, cx, cy, coeur * k * 5, pal.lueur, 0.8 * force); lueur(c, cx, cy, coeur * k * 2, PAL.blanc.clair, 0.9 * force); etincelle(c, cx, cy, coeur * k * 5, pal.clair, force, 0.2); }
}

/** A weapon or a piece of armour of stellar matter. */
export function arme(c, forme, x, y, k, pal, { rot = 0, graine = 1, force = 1 } = {}) {
  matiere(c, pose(forme, x, y, k, rot), pal, { graine, boite: autour(x, y, 440 * k), force, bord: Math.max(0.6, k * 0.85) });
}
