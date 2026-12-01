// Run with: node tests/owidyn/ombres.test.mjs
// Regression checks of the Gardien des ombres rules; the extraction card, the window and the summons need a Foundry test.
import assert from 'node:assert/strict';
import { ATTEMPT, FLAG, capacity, compatibility, extractionDC, extractionSucceeds, formatCR, shadowData } from '../../scripts/owidyn/ombres-regles.mjs';

const cases = [];
const test = (name, run) => cases.push({ name, run });

test('the extraction DC is 10 + the Challenge Rating rounded down', () => {
  assert.equal(extractionDC(0), 10);
  assert.equal(extractionDC(0.125), 10);
  assert.equal(extractionDC(0.5), 10);
  assert.equal(extractionDC(1), 11);
  assert.equal(extractionDC(13), 23);
  assert.equal(extractionDC(null), 10, 'a creature without CR counts as CR 0');
  assert.ok(extractionSucceeds(11, 11), 'equal to the DC succeeds');
  assert.ok(!extractionSucceeds(10, 11));
});

test('the reserve holds Proficiency Bonus + 1 shadows', () => {
  assert.equal(capacity(2), 3);
  assert.equal(capacity(6), 7);
});

test('only a non-player creature with Hit Points gives a shadow', () => {
  assert.ok(compatibility({ type: 'npc', hasPlayerOwner: false, isShadow: false, hpMax: 7 }).ok);
  assert.ok(!compatibility({ type: 'character', hasPlayerOwner: true, hpMax: 30 }).ok, 'a player character');
  assert.ok(!compatibility({ type: 'npc', hasPlayerOwner: true, hpMax: 10 }).ok, 'a summon or companion of a player');
  assert.ok(!compatibility({ type: 'npc', isShadow: true, hpMax: 10 }).ok, 'a shadow');
  assert.ok(!compatibility({ type: 'vehicle', hpMax: 100 }).ok, 'a vehicle');
  assert.ok(!compatibility({ type: 'npc', hpMax: 0 }).ok, 'an object without Hit Points');
});

test('Challenge Ratings are written as in a stat block', () => {
  assert.equal(formatCR(0.125), '1/8');
  assert.equal(formatCR(0.25), '1/4');
  assert.equal(formatCR(0.5), '1/2');
  assert.equal(formatCR(5), '5');
});

test('a shadow is the creature at full Hit Points, owned by the master, with a linked token without sight', () => {
  const creature = {
    _id: 'abcdefghijklmnop', name: 'Goblin Warrior', type: 'npc', sort: 5, folder: 'monsters00000000',
    ownership: { default: 0 }, _stats: { compendiumSource: 'Compendium.dnd5e.actors24.Actor.x', createdTime: 1 },
    system: { attributes: { hp: { value: 0, max: 10, temp: 3, tempmax: 0 } }, details: { cr: 0.25 } },
    effects: [{ name: 'Dead', statuses: ['dead'] }, { name: 'Aura', statuses: [] }],
    prototypeToken: { name: 'Goblin', actorLink: false, disposition: -1, sight: { enabled: true, range: 60 } },
    flags: { dnd5e: { summon: {} }, 'compendium-owidyn': { [ATTEMPT]: 'master0000000000' } }
  };
  const data = shadowData(creature, { master: 'master0000000000', owners: ['player0000000000'], hpMax: 10, folder: 'folder0000000000' });
  assert.equal(data._id, undefined);
  assert.equal(data.folder, 'folder0000000000');
  assert.deepEqual(data.ownership, { default: 0, player0000000000: 3 });
  assert.deepEqual(data.system.attributes.hp, { value: 10, max: 10, temp: 0, tempmax: 0 });
  assert.deepEqual(data.effects.map(e => e.name), ['Aura'], 'its conditions stay behind');
  assert.equal(data.prototypeToken.actorLink, true);
  assert.equal(data.prototypeToken.disposition, 1);
  assert.equal(data.prototypeToken.sight.enabled, false);
  assert.equal(data.prototypeToken.sight.range, 60, 'its senses are kept for the Lien télépathique');
  assert.equal(data.prototypeToken.name, 'Goblin Warrior');
  assert.deepEqual(data.flags['compendium-owidyn'], { [FLAG]: { master: 'master0000000000', cr: 0.25 } });
  assert.equal(data.flags.dnd5e.summon, undefined);
  assert.equal(data._stats.compendiumSource, 'Compendium.dnd5e.actors24.Actor.x');
  assert.equal(creature.system.attributes.hp.value, 0, 'the creature itself is not changed');
  const kept = shadowData(creature, { master: 'm', hpMax: 10, effects: [{ name: 'Passive' }] });
  assert.deepEqual(kept.effects.map(e => e.name), ['Passive'], 'Foundry passes the effects to keep');
});

let failures = 0;
for (const { name, run } of cases) {
  try { await run(); console.log(`PASS ${name}`); }
  catch (error) { failures++; console.error(`FAIL ${name}\n${error.stack}`); }
}
console.log(`${cases.length - failures}/${cases.length} shadow checks passed.`);
if (failures) process.exitCode = 1;
