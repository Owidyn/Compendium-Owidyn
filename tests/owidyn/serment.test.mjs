// Run with: node tests/owidyn/serment.test.mjs
// Regression checks of the Serment vivant rules; the window, the counters and the titles' rolls need a Foundry test.
import assert from 'node:assert/strict';
import {
  DEPENSES, TIRAGE, TITRES, VOEUX, annuler, etatInitial, ferveurMax, formuleMax, marquer, nombreVoeux, ouvert, porter, prononcer,
  sermentDe, ternie, tirer, titresActifs, titresDe, titresPortables
} from '../../scripts/owidyn/serment-regles.mjs';

const cases = [];
const test = (name, run) => cases.push({ name, run });
// A fixed sequence for the draws
const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

test('the lists are complete and consistent', () => {
  assert.equal(new Set(VOEUX.map(v => v.id)).size, VOEUX.length, 'vow ids are unique');
  assert.equal(VOEUX.filter(v => v.serment === 'ancients').length, 12);
  assert.ok(VOEUX.filter(v => v.serment === 'commun').length >= TIRAGE, 'the common list can fill a draw');
  assert.ok(DEPENSES.every(d => d.cout >= 2), 'every spend costs at least 2 Ferveur');
  assert.deepEqual(TITRES.map(t => t.seuil), [20, 200, 10, 25, 20, 5]);
});

test('the oath of the Ancients has its own vows, spends and titles', () => {
  assert.equal(sermentDe('oath-of-the-ancients'), 'ancients');
  assert.equal(sermentDe('oath-of-glory'), 'commun');
  assert.equal(sermentDe(undefined), 'commun');
  const ronces = DEPENSES.find(d => d.id === 'ronces');
  assert.ok(ouvert(ronces, 'ancients') && !ouvert(ronces, 'commun'));
  assert.ok(ouvert(DEPENSES[0], 'commun'));
  assert.equal(titresDe(etatInitial('commun'), 'commun').length, 3);
  assert.equal(titresDe(etatInitial('ancients'), 'ancients').length, 6);
});

test('a draw gives 4 distinct vows of the oath', () => {
  for (let seed = 1; seed < 40; seed++) {
    const ids = tirer('ancients', TIRAGE, seeded(seed));
    assert.equal(ids.length, 4);
    assert.equal(new Set(ids).size, 4);
    assert.ok(ids.every(id => VOEUX.find(v => v.id === id).serment === 'ancients'));
  }
  assert.ok(tirer('commun').every(id => VOEUX.find(v => v.id === id).serment === 'commun'));
});

test('vows, titles and Ferveur grow with the paladin', () => {
  assert.deepEqual([4, 5, 10, 11, 20].map(nombreVoeux), [1, 2, 2, 3, 3]);
  assert.deepEqual([4, 10, 11].map(titresPortables), [1, 1, 2]);
  assert.equal(ferveurMax(2), 4);
  assert.equal(ferveurMax(6, ['parole']), 14);
  assert.equal(formuleMax([]), '@prof * 2');
  assert.equal(formuleMax(['parole']), '@prof * 2 + 2');
});

test('pronouncing takes 1 to N vows of the draw, once', () => {
  const etat = etatInitial('ancients', { rng: seeded(3) });
  const [a, b, c] = etat.jour.tirage;
  assert.ok(!prononcer(etat, [], 5).ok, 'no vow');
  assert.ok(!prononcer(etat, [a, b, c], 5).ok, 'too many at level 5');
  assert.ok(!prononcer(etat, ['inconnu'], 5).ok, 'not in the draw');
  const done = prononcer(etat, [a, b], 5);
  assert.ok(done.ok);
  assert.equal(done.etat.libre, false, 'the titles are locked once the vows are pronounced');
  assert.deepEqual(done.etat.jour.voeux.map(v => v.etat), ['attente', 'attente']);
  assert.ok(!prononcer(done.etat, [c], 5).ok, 'already pronounced');
});

test('a kept vow gives Ferveur, a broken one tarnishes the light, the GM cancels both', () => {
  let etat = etatInitial('ancients');
  etat = { ...etat, jour: { id: 'j', tirage: ['clemence', 'joie', 'bonte', 'espoir'], voeux: null } };
  etat = prononcer(etat, ['clemence', 'joie'], 5).etat;
  const kept = marquer(etat, 0, 'tenu', 10);
  assert.equal(kept.ferveur, 2, 'a major vow gives 2');
  assert.equal(kept.etat.compteurs.voeux, 1);
  assert.ok(!marquer(kept.etat, 0, 'rompu').ok, 'already resolved');
  const capped = marquer(etat, 0, 'tenu', 1);
  assert.equal(capped.ferveur, 1, 'no more than the room left under the maximum');
  const broken = marquer(kept.etat, 1, 'rompu', 10);
  assert.equal(broken.ferveur, 0);
  assert.ok(ternie(broken.etat));
  const undo = annuler(broken.etat, 0);
  assert.equal(undo.ferveur, 2, 'the GM takes the Ferveur back');
  assert.equal(undo.etat.compteurs.voeux, 0);
  assert.equal(undo.etat.jour.voeux[0].etat, 'attente');
  const light = annuler(broken.etat, 1);
  assert.ok(!ternie(light.etat), 'cancelling the broken vow restores the light');
  assert.ok(!annuler(light.etat, 1).ok, 'a pending vow cannot be cancelled');
});

test('titles: unlocked by their counter, worn up to the limit, changed only before the vows', () => {
  let etat = etatInitial('ancients');
  const opts = { serment: 'ancients', niveau: 6 };
  assert.ok(!porter(etat, 'parole', true, opts).ok, 'not unlocked');
  etat = { ...etat, compteurs: { ...etat.compteurs, voeux: 20, fleau: 25 } };
  etat = porter(etat, 'parole', true, opts).etat;
  assert.deepEqual(etat.titres, ['parole']);
  assert.ok(!porter(etat, 'fleau', true, opts).ok, 'one title below level 11');
  assert.deepEqual(porter(etat, 'fleau', true, { ...opts, niveau: 11 }).etat.titres, ['parole', 'fleau']);
  assert.ok(!porter(etat, 'fleau', true, { serment: 'commun', niveau: 11 }).ok, 'an Ancients title for another oath');
  assert.deepEqual(porter(etat, 'parole', false, opts).etat.titres, []);
  assert.ok(!porter({ ...etat, libre: false }, 'parole', false, opts).ok, 'locked after the vows');
  assert.deepEqual(titresActifs({ titres: ['parole', 'fleau'] }, 'commun'), ['parole'], 'an Ancients title is idle for another oath');
});

let failures = 0;
for (const { name, run } of cases) {
  try { await run(); console.log(`PASS ${name}`); }
  catch (error) { failures++; console.error(`FAIL ${name}
${error.stack}`); }
}
console.log(`${cases.length - failures}/${cases.length} Serment vivant checks passed.`);
if (failures) process.exitCode = 1;
