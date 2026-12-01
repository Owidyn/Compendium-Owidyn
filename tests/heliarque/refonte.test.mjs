import { test, run } from './harness.mjs';
import assert from 'node:assert/strict';
import { allContent } from '../../tools/heliarque/content/index.mjs';
import { MODULE_ID, itemUuid } from '../../tools/heliarque/content/helpers.mjs';

const { items, actors } = allContent();
const meta = doc => doc.flags[MODULE_ID]?.heliarque;
const byKey = key => items.find(i => meta(i)?.key === key);
const cls = byKey('heliarque-refonte');
const refonte = items.filter(i => meta(i)?.key?.startsWith('refonte-'));
const advancements = type => cls.system.advancement.filter(a => a.type === type);
const scale = id => advancements('ScaleValue').find(a => a.configuration.identifier === id).configuration.scale;
const valueAt = (scaleData, level) => {
  const keys = Object.keys(scaleData).map(Number).filter(l => l <= level).sort((a, b) => b - a);
  return keys.length ? scaleData[keys[0]] : null;
};
const activitiesOf = item => Object.values(item.system.activities ?? {});
const activity = (key, name) => activitiesOf(byKey(key)).find(a => a.name === name);
const PB = level => Math.ceil(level / 4) + 1;

test('the class table matches the rework document', () => {
  // Level → [Dé de Fusion, Imprégnations]
  const table = {
    1: [4, 0], 2: [6, 3], 3: [6, 3], 4: [6, 3], 5: [8, 4], 6: [8, 4], 7: [8, 4], 8: [8, 4], 9: [8, 5], 10: [8, 5],
    11: [10, 5], 12: [10, 5], 13: [10, 6], 14: [10, 6], 15: [10, 6], 16: [10, 6], 17: [12, 7], 18: [12, 7], 19: [12, 7], 20: [12, 7]
  };
  const choice = advancements('ItemChoice')[0].configuration.choices;
  let known = 0;
  for (const [level, [die, impregnations]] of Object.entries(table)) {
    known += choice[level]?.count ?? 0;
    assert.equal(valueAt(scale('fusion'), level).faces, die, `Dé de Fusion niveau ${level}`);
    assert.equal(known, impregnations, `Imprégnations choisies niveau ${level}`);
    if (impregnations) assert.equal(valueAt(scale('impregnations'), level).value, impregnations, `Imprégnations niveau ${level}`);
    // Surcharge: 1 + PB Orbitals from level 2; Assemblage: PB Orbitals from level 5.
    assert.equal(valueAt(scale('surcharge'), level).value, level >= 2 ? 1 + PB(level) : 1, `Surcharge niveau ${level}`);
    assert.equal(valueAt(scale('assemblage'), level).value, level >= 5 ? PB(level) : 1, `Assemblage niveau ${level}`);
  }
  assert.equal(valueAt(scale('masse'), 16).value, 0);
  assert.equal(valueAt(scale('masse'), 17).value, 1, 'Masse critique : 1 Orbital par tour (révision 10)');
  assert.equal(valueAt(scale('parfaite'), 19).value, 0);
  assert.equal(valueAt(scale('parfaite'), 20).value, 6);
});

test('every class feature is granted at its level', () => {
  const grants = {};
  for (const a of advancements('ItemGrant')) (grants[a.level] ??= []).push(...a.configuration.items.map(i => i.uuid));
  const expected = {
    1: ['weapon-mastery', 'orbitals', 'faconnage-stellaire'], 2: ['maitrise-orbitale', 'impregnations-stellaires'],
    5: ['extra-attack', 'assemblage-stellaire', 'controle-orbital'], 7: ['arsenal-orbital'], 9: ['matrice-orbitale'],
    11: ['domination-vectorielle', 'architecture-gravitationnelle'], 13: ['remodelage-stellaire'],
    15: ['noyau-supercritique', 'reallumage-du-noyau'], 17: ['masse-critique'], 18: ['radiance-astrale'], 20: ['supernova-vivante']
  };
  for (const [level, keys] of Object.entries(expected)) {
    assert.deepEqual(grants[level], keys.map(k => itemUuid(`refonte-${k}`)), `niveau ${level}`);
    for (const k of keys) assert.equal(byKey(`refonte-${k}`).system.prerequisites.level, Number(level), k);
  }
  assert.deepEqual(advancements('AbilityScoreImprovement').map(a => a.level), [4, 8, 12, 16, 19]);
  assert.equal(advancements('Subclass')[0].level, 3);
  const mastery = advancements('Trait').find(a => a.configuration.mode === 'mastery');
  assert.equal(mastery.configuration.choices[0].count, 2, 'Weapon Mastery : deux types d\'armes');
});

test('traits and starting equipment follow « Traits principaux »', () => {
  assert.deepEqual(cls.system.primaryAbility, { value: ['str', 'cha'], all: true });
  assert.equal(cls.system.hd.denomination, 'd8');
  const traits = advancements('Trait');
  const grantsOf = name => traits.find(t => t.name === name).configuration.grants;
  assert.deepEqual(grantsOf('Maîtrises des Saving Throws'), ['saves:con', 'saves:cha']);
  assert.deepEqual(grantsOf('Maîtrises d\'armes'), ['weapon:sim', 'weapon:mar']);
  assert.deepEqual(grantsOf('Formation aux armures'), ['armor:lgt', 'armor:med', 'armor:shl']);
  const skills = traits.find(t => t.name === 'Maîtrises de compétences').configuration.choices[0];
  assert.equal(skills.count, 2);
  assert.equal(skills.pool.length, 8);
  assert.equal(cls.system.wealth, '150');
  const equipment = cls.system.startingEquipment.filter(e => e.group);
  assert.deepEqual(equipment.map(e => e.type), ['linked', 'linked', 'weapon', 'linked', 'linked', 'currency']);
  assert.equal(equipment.find(e => e.type === 'weapon').key, 'mar');
  assert.equal(equipment.find(e => e.key?.endsWith('phbwepJavelin000')).count, 5);
  assert.equal(equipment.find(e => e.type === 'currency').count, 9);
});

test('Orbitals are a native counter that every Orbital cost points to', () => {
  const orbitals = byKey('refonte-orbitals');
  assert.equal(orbitals.system.identifier, 'refonte-orbitals');
  assert.equal(orbitals.system.uses.max, 'max(1, @classes.heliarque-refonte.levels + @abilities.cha.mod)');
  assert.deepEqual(orbitals.system.uses.recovery.map(r => r.period), ['lr', 'sr', 'turnStart', 'initiative']);
  const all = [...refonte, ...actors.flatMap(a => a.items)].flatMap(activitiesOf);
  // An empty target is the feature's own uses (NOT YET, SUPERNOVA…).
  const targets = all.flatMap(a => a.consumption.targets.filter(t => t.type === 'itemUses' && t.target).map(t => t.target));
  assert.ok(targets.length > 20);
  for (const target of targets) assert.equal(target, 'feat:refonte-orbitals');
});

test('Surcharge adds one Dé de Fusion per extra Orbital', () => {
  const scaled = refonte.flatMap(activitiesOf).filter(a => a.consumption.scaling.allowed);
  assert.ok(scaled.length >= 8);
  for (const a of scaled) {
    const orbitals = a.consumption.targets.find(t => t.target === 'feat:refonte-orbitals');
    assert.equal(orbitals.scaling.mode, 'amount', `${a.name} : un Orbital de plus par palier`);
    const parts = [...(a.damage?.parts ?? []), ...(a.healing ? [a.healing] : [])].filter(p => p.scaling.mode);
    for (const p of parts) assert.match(p.custom.formula, /^\dd@scale\.heliarque-refonte\.fusion\.faces/, `${a.name} : formule`);
  }
  for (const [key, name] of [['refonte-orbitals', 'Réfection stellaire'], ['refonte-orbitals', 'Impact orbital'],
    ['refonte-arsenal-orbital', 'Lancer orbital'], ['refonte-maitrise-orbitale', 'Égide orbitale']]) {
    assert.equal(activity(key, name).consumption.scaling.max, '@scale.heliarque-refonte.surcharge', name);
  }
});

test('the accepted balance revisions are in the class', () => {
  assert.match(activity('refonte-orbitals', 'Impact orbital').activation.condition, /^Une fois par tour/, 'révision 6');
  const maitrise = byKey('refonte-maitrise-orbitale').system.description.value;
  assert.ok(!/Charisma Check/.test(maitrise), 'révision 7 : pas de test de Charisma');
  assert.equal(activity('refonte-maitrise-orbitale', 'Recomposition orbitale').uses.max, '@prof');
  assert.match(byKey('refonte-faconnage-stellaire').system.description.value, /une armure \(un Shield reste possible\)/, 'révision 8');
  const refonteActivity = activity('refonte-remodelage-stellaire', 'Refonte');
  assert.equal(refonteActivity.uses.max, '@prof', 'révision 9');
  assert.deepEqual(refonteActivity.uses.recovery.map(r => r.period), ['lr']);
  assert.match(byKey('refonte-masse-critique').system.description.value, /<strong>1 Orbital dépensé<\/strong>/, 'révision 10');
});

test('Imprégnations: eleven choices, prerequisites and native enchantments', () => {
  const pool = advancements('ItemChoice')[0].configuration.pool.map(p => p.uuid);
  const imps = items.filter(i => i.system.type?.subtype === 'impregnation');
  assert.equal(imps.length, 11);
  assert.deepEqual([...pool].sort(), imps.map(i => itemUuid(meta(i).key)).sort());
  const levels = Object.fromEntries(imps.map(i => [i.name, i.system.prerequisites.level]));
  assert.deepEqual(levels, {
    Incandescence: null, Condensation: null, Guidage: null, Blindage: null, Ancrage: null, Adhérence: null,
    Thermorégulation: 5, Propulsion: 5, Polarité: 5, Servomoteur: 9, Surdensité: 13
  });
  for (const imp of imps) {
    const [main] = activitiesOf(imp);
    assert.equal(main.activation.type, 'bonus', imp.name);
    assert.equal(main.consumption.targets[0].value, '1', `${imp.name} : engage 1 Orbital`);
    const ids = new Set(imp.effects.map(e => e._id));
    for (const e of main.effects) assert.ok(ids.has(e._id), `${imp.name} : effet ${e._id}`);
    if (main.type === 'enchant') assert.equal(imp.effects.find(e => e._id === main.effects[0]._id).type, 'enchantment', imp.name);
  }
  const propulsion = imps.find(i => i.name === 'Propulsion');
  const rider = propulsion.effects.find(e => e.type === 'base');
  assert.deepEqual(propulsion.flags.dnd5e.riders.effect, [rider._id], 'le +10 ft ne s\'applique pas à l\'Héliarque');
});

test('both Disciplines grant their features at 3, 6, 10 and 14', () => {
  const subclasses = items.filter(i => i.type === 'subclass' && i.system.classIdentifier === 'heliarque-refonte');
  assert.deepEqual(subclasses.map(s => s.name), ['Soothing Star', 'Cruel Sun']);
  for (const sub of subclasses) {
    assert.deepEqual(sub.system.advancement.map(a => a.level), [3, 6, 10, 14], sub.name);
    for (const adv of sub.system.advancement) {
      for (const { uuid } of adv.configuration.items) {
        const feature = items.find(i => itemUuid(meta(i).key) === uuid);
        assert.equal(feature.system.prerequisites.level, adv.level, `${sub.name} → ${feature.name}`);
      }
    }
  }
  assert.deepEqual(byKey('refonte-not-yet').system.uses.recovery.map(r => r.period), ['sr']);
  assert.deepEqual(byKey('refonte-second-dawn').system.uses.recovery.map(r => r.period), ['lr']);
  assert.deepEqual(byKey('refonte-cruel-sun').system.uses.recovery.map(r => r.period), ['sr']);
  assert.deepEqual(byKey('refonte-zenith').system.uses.recovery.map(r => r.period), ['lr']);
});

test('nothing collides with the Forms version', () => {
  for (const item of refonte) assert.ok(item.system.identifier.startsWith('refonte-'), item.name);
  assert.equal(cls.system.identifier, 'heliarque-refonte');
  const module = actors.find(a => a.name === 'Module stellaire');
  assert.equal(meta(module).form, undefined, 'le Module n\'est pas une Forme');
  const summon = activity('refonte-faconnage-stellaire', 'Créer un Module');
  assert.equal(summon.profiles[0].count, '@scaling', 'un Module par Orbital engagé');
  assert.equal(summon.consumption.scaling.max, '@scale.heliarque-refonte.assemblage');
});

run();
