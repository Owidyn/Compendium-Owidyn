/**
 * Gardien des ombres (origin feat). The rules are in ombres-regles.mjs.
 * - Extraction: when damage from a chat card of a character with the feat brings a non-player creature to 0 Hit Points,
 *   a card offers the extraction roll (1d20 + Proficiency Bonus against DC 10 + CR); the activity Extraire une ombre
 *   does the same for the targeted fallen creature. One attempt per creature (flag ombreTentee on the creature).
 * - A shadow is a world actor (folder Ombres › <character>) copied from the creature at full Hit Points, owned by the
 *   character's owners, with a linked token: its wounds stay between summons. It is destroyed (actor and tokens) at
 *   0 Hit Points, and its master's Long Rest gives it a Long Rest.
 * - The window Réserve d'ombres (activity of the feat) summons a shadow (action, one use of the feat, placed like a
 *   token), swaps the present one for another (Bonus Action, one use), sends it back or releases it. One shadow at a time;
 *   in its master's combat, it rolls its own Initiative.
 * - Lien télépathique (Bonus Action): the present shadow's token sees for its master until the start of their next turn
 *   (its sight is otherwise off), through an effect on the master that ends the sight when it expires or is deleted.
 * - Creating and deleting actors, tokens and combatants runs on the active GM's client (Héliarque's GM relay).
 */
import { MODULE_ID } from './compendiums.mjs';
import { registerGM, asGM } from '../heliarque/socket.mjs';
import { FEAT, FLAG, ATTEMPT, extractionDC, capacity, compatibility, extractionSucceeds, formatCR, shadowData } from './ombres-regles.mjs';

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const LINK = 'ombreLien';
const CARD = 'ombreExtraction';
const LINK_ICON = 'icons/magic/perception/shadow-stealth-eyes-purple.webp';
const SUMMARY = '<h3>Réserve d\'ombres</h3>';

const escape = value => foundry.utils.escapeHTML(String(value ?? ''));
const isActiveGM = () => game.users.activeGM?.isSelf ?? false;
const warn = message => ui.notifications.warn(message);
const featOf = actor => actor?.items?.find(i => (i.type === 'feat') && (i.system.identifier === FEAT));
const shadowFlag = actor => actor?.getFlag?.(MODULE_ID, FLAG) ?? null;
const profOf = actor => actor?.system.attributes?.prof ?? 2;
/** Id of the world actor a character is: its original when transformed, the base actor of its token. */
const masterIdOf = actor => actor.getFlag('dnd5e', 'originalActor') ?? (actor.isToken ? actor.token?.actorId : actor.id);
const shadowsOf = masterId => game.actors.filter(a => shadowFlag(a)?.master === masterId)
  .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
/** Tokens of a master's shadows, on every scene. */
function tokensOf(masterId) {
  const ids = new Set(shadowsOf(masterId).map(a => a.id));
  return game.scenes.contents.flatMap(scene => scene.tokens.filter(t => ids.has(t.actorId)));
}
const presentOf = masterId => tokensOf(masterId)[0] ?? null;
/** The users (not GMs) who own a character: they own its shadows. */
const ownersOf = actor => game.users.filter(u => !u.isGM && actor.testUserPermission(u, 'OWNER')).map(u => u.id);
const readersOf = actor => game.users.filter(u => u.isGM || actor.testUserPermission(u, 'OWNER')).map(u => u.id);
const speakerOf = actor => ChatMessage.implementation.getSpeaker({ actor });
/** A chat message of the Gardien des ombres, in its card. */
const say = (actor, html, options = {}) => ChatMessage.implementation.create({
  speaker: speakerOf(actor), ...options,
  content: `<div class="owidyn-ombres-card"><header class="owidyn-ombres-card-title"><i class="fa-solid fa-ghost"></i>Gardien des ombres</header>${html}</div>`
});
const describe = actor => ({
  type: actor?.type, hasPlayerOwner: actor?.hasPlayerOwner, isShadow: !!shadowFlag(actor), hpMax: actor?.system.attributes?.hp?.max
});
const hpOf = actor => actor.system.attributes?.hp ?? {};

/* -------------------------------------------- */
/*  GM operations                               */
/* -------------------------------------------- */

/** The master of a request, which its user must own. */
function masterFor(masterId, userId) {
  const master = game.actors.get(masterId);
  if (!master) throw new Error('Personnage introuvable.');
  const user = game.users.get(userId);
  if (!user?.isGM && !master.testUserPermission(user, 'OWNER')) throw new Error(`Vous ne contrôlez pas ${master.name}.`);
  return master;
}

/** The actor folder of a master's shadows (Ombres › name), created when missing. */
async function folderFor(master) {
  const find = key => game.folders.find(f => (f.type === 'Actor') && (f.getFlag(MODULE_ID, 'ombres') === key));
  const root = find('root') ?? await Folder.implementation.create({
    name: 'Ombres', type: 'Actor', color: '#3b2a4f', flags: { [MODULE_ID]: { ombres: 'root' } }
  });
  return find(master.id) ?? await Folder.implementation.create({
    name: master.name, type: 'Actor', folder: root.id, flags: { [MODULE_ID]: { ombres: master.id } }
  });
}

/** Delete tokens and the combatants of these tokens. */
async function removeTokens(tokens) {
  if (!tokens.length) return;
  for (const combat of game.combats) {
    const ids = combat.combatants.filter(c => tokens.some(t => (t.id === c.tokenId) && (t.parent?.id === c.sceneId))).map(c => c.id);
    if (ids.length) await combat.deleteEmbeddedDocuments('Combatant', ids);
  }
  const byScene = new Map();
  for (const token of tokens) byScene.set(token.parent, [...(byScene.get(token.parent) ?? []), token.id]);
  for (const [scene, ids] of byScene) await scene.deleteEmbeddedDocuments('Token', ids.filter(id => scene.tokens.has(id)));
}

/** Delete a shadow and its tokens. */
async function release(shadowId) {
  const shadow = game.actors.get(shadowId);
  if (!shadow) return null;
  await removeTokens(game.scenes.contents.flatMap(scene => scene.tokens.filter(t => t.actorId === shadowId)));
  const name = shadow.name;
  await shadow.delete();
  return name;
}

/** The state of the reserve at the end of the feat's description, like the Tarots of the Cartomancien. */
async function refreshSummary(master) {
  const feat = featOf(master);
  if (!feat) return;
  const current = feat.system.description.value ?? '';
  const base = current.split(SUMMARY)[0];
  const shadows = shadowsOf(master.id);
  const present = new Set(tokensOf(master.id).map(t => t.actorId));
  const list = shadows.length
    ? `<ul>${shadows.map(s => `<li>${escape(s.name)} (CR ${formatCR(shadowFlag(s).cr)})${present.has(s.id) ? ' : <em>présente</em>' : ''}</li>`).join('')}</ul>`
    : '<p><em>Aucune ombre pour l\'instant.</em></p>';
  const value = `${base}${SUMMARY}<p>${shadows.length}/${capacity(profOf(master))} ombres.</p>${list}`;
  if (value !== current) await feat.update({ 'system.description.value': value });
}

registerGM('ombres.tenter', async ({ creature, master }, userId) => {
  masterFor(master, userId);
  const actor = await fromUuid(creature);
  if (!actor) throw new Error('Créature introuvable.');
  if (actor.getFlag(MODULE_ID, ATTEMPT)) return false;
  await actor.setFlag(MODULE_ID, ATTEMPT, master);
  return true;
});

registerGM('ombres.creer', async ({ creature, master: masterId, replace = null }, userId) => {
  const master = masterFor(masterId, userId);
  const source = await fromUuid(creature);
  if (!source) throw new Error('Créature introuvable.');
  const shadows = shadowsOf(masterId);
  if (replace && !shadows.some(s => s.id === replace)) throw new Error('Cette ombre n\'est pas dans la réserve.');
  if (!replace && (shadows.length >= capacity(profOf(master)))) throw new Error(`La réserve de ${master.name} est pleine.`);
  const folder = await folderFor(master);
  const replaced = replace ? await release(replace) : null;
  const effects = source.effects.filter(e => !e.isTemporary && !e.statuses.size).map(e => e.toObject());
  const data = shadowData(source.toObject(), { master: masterId, owners: ownersOf(master), hpMax: hpOf(source).max, folder: folder.id, effects });
  const shadow = await Actor.implementation.create(data);
  await refreshSummary(master);
  return { id: shadow.id, name: shadow.name, replaced };
});

registerGM('ombres.invoquer', async ({ master: masterId, shadow: shadowId, scene: sceneId, position = {}, replace = null }, userId) => {
  const master = masterFor(masterId, userId);
  const shadow = game.actors.get(shadowId);
  if (shadowFlag(shadow)?.master !== masterId) throw new Error('Cette ombre n\'est pas dans la réserve.');
  if (hpOf(shadow).value <= 0) throw new Error(`L'ombre de ${shadow.name} est détruite.`);
  const present = tokensOf(masterId);
  let scene = game.scenes.get(sceneId);
  let place = position;
  let previous = null;
  if (replace) {
    const old = present.find(t => t.uuid === replace);
    if (!old) throw new Error('L\'ombre à échanger n\'est plus présente.');
    if (old.actorId === shadowId) throw new Error(`L'ombre de ${shadow.name} est déjà présente.`);
    previous = old.name;
    scene = old.parent;
    place = { x: old.x, y: old.y, elevation: old.elevation, level: old.level, rotation: old.rotation };
  } else if (present.length) throw new Error('Une ombre est déjà présente : échangez-la ou renvoyez-la.');
  if (!scene) throw new Error('Scène introuvable.');
  await removeTokens(present);
  const fields = Object.fromEntries(Object.entries(place).filter(([, value]) => (value !== undefined) && (value !== null)));
  const data = (await shadow.getTokenDocument({ ...fields, hidden: false }, { parent: scene })).toObject();
  const [token] = await scene.createEmbeddedDocuments('Token', [data]);
  // In its master's combat, the shadow rolls its own Initiative and acts on its own turn
  const combats = game.combats.filter(c => c.combatants.some(cb => cb.actor && (masterIdOf(cb.actor) === masterId)));
  const combat = combats.find(c => c.active) ?? combats[0];
  if (combat && token) {
    const [combatant] = await combat.createEmbeddedDocuments('Combatant', [{ tokenId: token.id, sceneId: scene.id, actorId: shadow.id, hidden: false }]);
    if (combatant) await combat.rollInitiative([combatant.id]);
  }
  await refreshSummary(master);
  return { token: token?.uuid ?? null, previous };
});

registerGM('ombres.renvoyer', async ({ master: masterId }, userId) => {
  const master = masterFor(masterId, userId);
  const present = tokensOf(masterId);
  await removeTokens(present);
  await refreshSummary(master);
  return present[0]?.name ?? null;
});

registerGM('ombres.liberer', async ({ master: masterId, shadow }, userId) => {
  const master = masterFor(masterId, userId);
  if (shadowFlag(game.actors.get(shadow))?.master !== masterId) throw new Error('Cette ombre n\'est pas dans la réserve.');
  const name = await release(shadow);
  await refreshSummary(master);
  return name;
});

/** A shadow at 0 Hit Points is destroyed: it leaves the reserve. */
const destroying = new Set();
async function destroy(shadow) {
  if (destroying.has(shadow.id)) return;
  destroying.add(shadow.id);
  try {
    const master = game.actors.get(shadowFlag(shadow).master);
    const name = await release(shadow.id);
    if (master) {
      await refreshSummary(master);
      await say(master, `<p>L'ombre de <strong>${escape(name)}</strong> est détruite : elle disparaît de la réserve de ${escape(master.name)}.</p>`, { whisper: readersOf(master) });
    }
  } finally {
    destroying.delete(shadow.id);
  }
}

/* -------------------------------------------- */
/*  Extraction                                  */
/* -------------------------------------------- */

/** Ask which shadow leaves the full reserve for the new one; null to let the new one fade. */
async function chooseReplacement(master, creature, shadows) {
  const options = shadows.map((s, i) => `<label class="owidyn-ombres-choice"><input type="radio" name="replace" value="${s.id}"${i ? '' : ' checked'}>`
    + `<img src="${escape(s.img)}" alt=""><span>${escape(s.name)} <small>CR ${formatCR(shadowFlag(s).cr)}, ${hpOf(s).value}/${hpOf(s).max} HP</small></span></label>`).join('');
  const result = await DialogV2.wait({
    window: { title: 'Réserve pleine', icon: 'fa-solid fa-ghost' },
    classes: ['owidyn-ombres-dialog'],
    content: `<p>La réserve de ${escape(master.name)} est pleine. Libérer une ombre pour accueillir celle de ${escape(creature.name)} ?</p><div class="owidyn-ombres-choices">${options}</div>`,
    buttons: [
      { action: 'replace', label: 'Libérer et remplacer', icon: 'fa-solid fa-right-left', default: true, callback: (event, button) => button.form.elements.replace.value },
      { action: 'fade', label: 'Laisser l\'ombre se dissiper', icon: 'fa-solid fa-wind', callback: () => null }
    ],
    rejectClose: false
  });
  return result || null;
}

/** Try to extract the shadow of a fallen creature for a character. */
async function extract(master, creature) {
  if (!featOf(master)) return warn(`${master.name} n'a pas le don Gardien des ombres.`);
  if (!creature) return warn('Créature introuvable.');
  const check = compatibility(describe(creature));
  if (!check.ok) return warn(`${creature.name} ${check.reason} : pas d'ombre à extraire.`);
  if (hpOf(creature).value > 0) return warn(`${creature.name} n'est pas tombée.`);
  if (creature.getFlag(MODULE_ID, ATTEMPT)) return warn(`L'extraction de l'ombre de ${creature.name} a déjà été tentée.`);
  const masterId = masterIdOf(master);
  try {
    if (!await asGM('ombres.tenter', { creature: creature.uuid, master: masterId })) return warn(`L'extraction de l'ombre de ${creature.name} a déjà été tentée.`);
  } catch (err) {
    return ui.notifications.error(err.message);
  }
  const dc = extractionDC(creature.system.details?.cr);
  const roll = await new Roll('1d20 + @prof', master.getRollData()).evaluate();
  const success = extractionSucceeds(roll.total, dc);
  await roll.toMessage({ speaker: speakerOf(master), flavor: `Extraction d'ombre : ${escape(creature.name)} (DD ${dc}), <strong>${success ? 'réussite' : 'échec'}</strong>` });
  if (!success) return say(master, `<p>L'ombre de ${escape(creature.name)} se dissipe.</p>`);
  const shadows = shadowsOf(masterId);
  let replace = null;
  if (shadows.length >= capacity(profOf(master))) {
    replace = await chooseReplacement(master, creature, shadows);
    if (!replace) return say(master, `<p>La réserve est pleine : l'ombre de ${escape(creature.name)} se dissipe.</p>`);
  }
  try {
    const { replaced } = await asGM('ombres.creer', { creature: creature.uuid, master: masterId, replace });
    await say(master, `<p>L'ombre de <strong>${escape(creature.name)}</strong> se relève et rejoint la réserve de ${escape(master.name)}.${replaced ? ` Elle prend la place de ${escape(replaced)}.` : ''}</p>`);
  } catch (err) {
    ui.notifications.error(err.message);
  }
}

/** The extraction card offered after a killing blow. */
async function postCard(master, creature) {
  const dc = extractionDC(creature.system.details?.cr);
  await say(master, '<div class="owidyn-ombres-extraction">'
    + `<p><strong>${escape(creature.name)}</strong> tombe sous les coups de ${escape(master.name)}.</p>`
    + `<p>Extraction d'ombre : 1d20 + Proficiency Bonus contre DD ${dc}.</p>`
    + '<button type="button" data-action="owidynOmbreExtraire"><i class="fa-solid fa-ghost"></i> Extraire l\'ombre</button></div>',
  { flags: { [MODULE_ID]: { [CARD]: { creature: creature.uuid, master: masterIdOf(master), dc } } } });
}

// The killing blow: damage that brings a creature from above 0 to 0 Hit Points, from a character's chat card
const KILL = Symbol('owidynOmbreKill');
Hooks.on('dnd5e.preApplyDamage', (actor, amount, updates, options) => {
  const hp = updates?.['system.attributes.hp.value'];
  if ((amount > 0) && (hp !== undefined) && (hp <= 0) && (hpOf(actor).value > 0)) options[KILL] = true;
});

Hooks.on('dnd5e.applyDamage', (actor, amount, options) => {
  if (!options?.[KILL]) return;
  delete options[KILL];
  const origin = options.originatingMessage;
  const message = typeof origin === 'string' ? game.messages.get(origin) : origin;
  const killer = message?.getAssociatedActor?.() ?? (message?.speaker ? ChatMessage.implementation.getSpeakerActor(message.speaker) : null);
  if (!featOf(killer) || !compatibility(describe(actor)).ok || actor.getFlag(MODULE_ID, ATTEMPT)) return;
  postCard(killer, actor).catch(err => console.error(`${MODULE_ID} | ombres :`, err));
});

Hooks.on('renderChatMessageHTML', (message, html) => {
  const data = message.getFlag(MODULE_ID, CARD);
  const button = data && html.querySelector('[data-action="owidynOmbreExtraire"]');
  if (!button) return;
  const master = game.actors.get(data.master);
  const creature = fromUuidSync(data.creature, { strict: false });
  const done = !creature || !!creature.getFlag(MODULE_ID, ATTEMPT);
  if (done) button.innerHTML = '<i class="fa-solid fa-check"></i> Extraction tentée';
  if (done || !master?.isOwner) {
    button.disabled = true;
    return;
  }
  button.addEventListener('click', async event => {
    event.preventDefault();
    button.disabled = true;
    await extract(master, creature);
    ui.chat?.updateMessage?.(message);
  });
});

/* -------------------------------------------- */
/*  Summons                                     */
/* -------------------------------------------- */

/** Summon a shadow of the reserve (action, one use of the feat), placed by its master on the scene shown. */
async function invoke(master, shadow, app = null) {
  const feat = featOf(master);
  const masterId = masterIdOf(master);
  if (!feat || (shadowFlag(shadow)?.master !== masterId)) return warn('Cette ombre n\'est pas dans la réserve.');
  if (presentOf(masterId)) return warn('Une ombre est déjà présente : échangez-la (Bonus Action) ou renvoyez-la.');
  if (!(feat.system.uses.value > 0)) return warn(`${master.name} n'a plus d'Invocation d'ombre avant son prochain Long Rest.`);
  if (!canvas.ready || !canvas.scene) return warn('Affichez la scène où invoquer l\'ombre.');
  const preview = (await shadow.getTokenDocument({ level: canvas.level?.id }, { parent: canvas.scene })).toObject();
  const near = master.getActiveTokens(false, true)[0];
  if (near) Object.assign(preview, { x: near.x + (near.width * canvas.grid.size), y: near.y, elevation: near.elevation });
  await app?.minimize();
  let placed;
  try {
    [placed] = await canvas.tokens.placeTokens([preview], { create: false });
  } catch (err) {
    ui.notifications.error(err.message);
  } finally {
    await app?.maximize();
  }
  if (!placed) return;
  const position = { x: placed.x, y: placed.y, elevation: placed.elevation, level: placed.level, rotation: placed.rotation };
  try {
    await asGM('ombres.invoquer', { master: masterId, shadow: shadow.id, scene: canvas.scene.id, position });
  } catch (err) {
    return ui.notifications.error(err.message);
  }
  await feat.update({ 'system.uses.spent': (feat.system.uses.spent ?? 0) + 1 });
  await say(master, `<p>${escape(master.name)} invoque l'ombre de <strong>${escape(shadow.name)}</strong> (action).</p>`);
}

/** Swap the present shadow for another one of the reserve (Bonus Action, one use of the feat). */
async function swap(master, shadow) {
  const feat = featOf(master);
  const masterId = masterIdOf(master);
  const present = presentOf(masterId);
  if (!present) return warn('Aucune ombre n\'est présente : invoquez-en une.');
  if (!(feat?.system.uses.value > 0)) return warn(`${master.name} n'a plus d'utilisation de sa réserve d'ombres avant son prochain Long Rest.`);
  try {
    const { previous } = await asGM('ombres.invoquer', { master: masterId, shadow: shadow.id, replace: present.uuid });
    await feat.update({ 'system.uses.spent': (feat.system.uses.spent ?? 0) + 1 });
    await say(master, `<p>${escape(master.name)} renvoie ${escape(previous)} dans sa réserve et fait surgir l'ombre de <strong>${escape(shadow.name)}</strong> à sa place (Bonus Action).</p>`);
  } catch (err) {
    ui.notifications.error(err.message);
  }
}

/** Send the present shadow back to the reserve. */
async function dismiss(master) {
  try {
    const name = await asGM('ombres.renvoyer', { master: masterIdOf(master) });
    if (name) await say(master, `<p>${escape(master.name)} renvoie l'ombre de ${escape(name)} dans sa réserve.</p>`);
  } catch (err) {
    ui.notifications.error(err.message);
  }
}

/** Release a shadow for good. */
async function releaseShadow(master, shadow) {
  const confirmed = await DialogV2.confirm({
    classes: ['owidyn-ombres-dialog'],
    window: { title: 'Libérer une ombre', icon: 'fa-solid fa-dove' },
    content: `<p>Libérer l'ombre de <strong>${escape(shadow.name)}</strong> ? Elle quitte la réserve pour toujours.</p>`,
    rejectClose: false
  });
  if (!confirmed) return;
  try {
    const name = await asGM('ombres.liberer', { master: masterIdOf(master), shadow: shadow.id });
    await say(master, `<p>${escape(master.name)} libère l'ombre de ${escape(name)}.</p>`);
  } catch (err) {
    ui.notifications.error(err.message);
  }
}

/* -------------------------------------------- */
/*  Lien télépathique                           */
/* -------------------------------------------- */

/** See through the present shadow's eyes until the start of the master's next turn (Bonus Action). */
async function telepathy(master) {
  const feat = featOf(master);
  const token = presentOf(masterIdOf(master));
  if (!token) return warn('Aucune ombre n\'est présente.');
  if (!token.isOwner) return warn(`Vous ne contrôlez pas ${token.name}.`);
  const old = master.effects.filter(e => e.getFlag(MODULE_ID, LINK)).map(e => e.id);
  if (old.length) await master.deleteEmbeddedDocuments('ActiveEffect', old);
  await token.update({ 'sight.enabled': true });
  await master.createEmbeddedDocuments('ActiveEffect', [{
    name: 'Lien télépathique', img: LINK_ICON, origin: feat?.uuid ?? null,
    duration: { value: null, units: 'rounds', expiry: 'targetStart', expired: false },
    description: `<p>Vous voyez par les yeux de ${escape(token.name)} et entendez ce qu'elle entend, avec ses sens particuliers, jusqu'au début de votre prochain tour.</p>`,
    flags: { [MODULE_ID]: { [LINK]: token.uuid } }
  }]);
  await say(master, `<p>${escape(master.name)} regarde à travers les yeux de ${escape(token.name)} (Bonus Action).</p>`);
}

/** The end of the link turns the shadow's sight off. */
function endLink(effect) {
  const uuid = effect.getFlag(MODULE_ID, LINK);
  const token = uuid ? fromUuidSync(uuid, { strict: false }) : null;
  if (token?.sight?.enabled && token.isOwner) token.update({ 'sight.enabled': false });
}
Hooks.on('deleteActiveEffect', (effect, options, userId) => {
  if (userId === game.user.id) endLink(effect);
});
Hooks.on('updateActiveEffect', (effect, changes, options, userId) => {
  if ((userId === game.user.id) && ((changes.duration?.expired === true) || (changes.disabled === true))) endLink(effect);
});

/* -------------------------------------------- */
/*  Window                                      */
/* -------------------------------------------- */

const windows = new Set();
const localize = entry => game.i18n.localize((typeof entry === 'string' ? entry : entry?.label) ?? '');
const signed = value => (Number(value) >= 0 ? `+${Number(value)}` : String(value));
const percent = (value, max) => (max ? Math.round(100 * Math.clamp((value ?? 0) / max, 0, 1)) : 0);
const SKILLS = { prc: 'fa-solid fa-eye', ste: 'fa-solid fa-hood-cloak', sur: 'fa-solid fa-bow-arrow' };
/** Creature types with an illustration in dnd5e (the background of the group sheet's members). */
const UNDERLAYS = new Set(['aberration', 'beast', 'celestial', 'construct', 'dragon', 'elemental', 'fey', 'fiend', 'giant', 'humanoid', 'monstrosity', 'ooze', 'plant', 'undead']);

/** What the window shows of a shadow, like a member of dnd5e's group sheet, with its abilities, senses and speeds. */
function shadowCard(shadow) {
  const system = shadow.system;
  const attributes = system.attributes ?? {};
  const hp = attributes.hp ?? {};
  const hd = attributes.hd;
  const type = system.details?.type?.value;
  const movement = attributes.movement ?? {};
  const senses = attributes.senses ?? {};
  const unitOf = units => localize(CONFIG.DND5E.movementUnits?.[units]?.abbreviation ?? units ?? 'ft');
  const speedOf = key => movement[key] ?? movement.speeds?.[key];
  const moveUnits = unitOf(movement.units);
  const otherSpeeds = Object.entries(CONFIG.DND5E.movementTypes ?? {}).filter(([key]) => !['walk', 'jump'].includes(key) && speedOf(key))
    .map(([key, config]) => `${localize(config)} ${speedOf(key)} ${moveUnits}${(key === 'fly') && movement.hover ? ' (hover)' : ''}`);
  const senseUnits = unitOf(senses.units);
  const senseList = Object.entries(CONFIG.DND5E.senses ?? {}).map(([key, config]) => [config, senses.ranges?.[key] ?? senses[key]])
    .filter(([, range]) => range).map(([config, range]) => `${localize(config)} ${range} ${senseUnits}`);
  if (senses.special) senseList.push(senses.special);
  const prc = system.skills?.prc;
  if (prc) senseList.push(`Passive Perception ${prc.passive}`);
  const walk = speedOf('walk');
  return {
    id: shadow.id, name: shadow.name, img: shadow.img,
    underlay: UNDERLAYS.has(type) ? `url("${foundry.utils.getRoute(`systems/dnd5e/ui/official/npcs/${type}.webp`)}")` : 'none',
    cr: formatCR(shadowFlag(shadow).cr),
    type: localize(CONFIG.DND5E.creatureTypes?.[type]) || type || '',
    size: localize(CONFIG.DND5E.actorSizes?.[system.traits?.size]),
    hp: { value: hp.value ?? 0, max: hp.max ?? 0, temp: hp.temp || 0, pct: percent(hp.value, hp.max) },
    hd: hd?.max ? { value: hd.value ?? 0, max: hd.max, pct: percent(hd.value, hd.max) } : null,
    ac: attributes.ac?.value ?? '—',
    speed: walk ? `${walk} ${moveUnits}` : '—',
    speedTooltip: ['Speed', ...otherSpeeds].join(' · '),
    otherSpeeds: otherSpeeds.join(' · '),
    senses: senseList.join(' · '),
    skills: Object.entries(SKILLS).filter(([key]) => system.skills?.[key]).map(([key, icon]) => ({
      key, icon, label: localize(CONFIG.DND5E.skills[key]), total: signed(system.skills[key].total), passive: system.skills[key].passive
    })),
    abilities: Object.entries(CONFIG.DND5E.abilities).filter(([key]) => system.abilities?.[key]).map(([key, config]) => ({
      key, label: localize(config), abbr: localize(config.abbreviation) || key, mod: signed(system.abilities[key].mod ?? 0)
    }))
  };
}

class ReserveApp extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(actor, options = {}) {
    super({ id: `owidyn-ombres-${actor.id}`, ...options });
    this.actor = actor;
  }

  static DEFAULT_OPTIONS = {
    classes: ['dnd5e2', 'titlebar', 'owidyn-ombres'],
    tag: 'div',
    window: { title: 'Réserve d\'ombres', icon: 'fa-solid fa-ghost', resizable: true },
    position: { width: 720, height: 'auto' },
    actions: {
      invoquer: ReserveApp.#onInvoke,
      echanger: ReserveApp.#onSwap,
      renvoyer: ReserveApp.#onDismiss,
      liberer: ReserveApp.#onRelease,
      fiche: ReserveApp.#onSheet,
      lien: ReserveApp.#onLink,
      roll: ReserveApp.#onRoll
    }
  };

  static PARTS = { main: { template: `modules/${MODULE_ID}/templates/ombres/reserve.hbs`, scrollable: [''] } };

  get title() {
    return `Réserve d'ombres — ${this.actor.name}`;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const masterId = masterIdOf(this.actor);
    const feat = featOf(this.actor);
    const present = presentOf(masterId);
    const shadows = shadowsOf(masterId).map(shadow => ({ ...shadowCard(shadow), present: present?.actorId === shadow.id }));
    const uses = { value: feat?.system.uses.value ?? 0, max: feat?.system.uses.max ?? 0 };
    const current = shadows.find(s => s.present);
    const slots = (n, filled) => Array.from({ length: Math.max(0, n) }, (_, i) => ({ filled: i < filled }));
    return {
      ...context,
      hasFeat: !!feat,
      count: shadows.length,
      capacity: capacity(profOf(this.actor)),
      reserveSlots: slots(Math.max(capacity(profOf(this.actor)), shadows.length), shadows.length),
      uses,
      useSlots: slots(uses.max, uses.value),
      hasUses: uses.value > 0,
      present: current ? { ...current, scene: present.parent?.name ?? '' } : null,
      stock: shadows.filter(s => !s.present)
    };
  }

  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    windows.add(this);
  }

  _onClose(options) {
    super._onClose?.(options);
    windows.delete(this);
  }

  static #shadow(target) {
    return game.actors.get(target.closest('[data-id]')?.dataset.id);
  }

  static async #onInvoke(event, target) {
    const shadow = ReserveApp.#shadow(target);
    if (shadow) await invoke(this.actor, shadow, this);
  }

  static async #onSwap(event, target) {
    const shadow = ReserveApp.#shadow(target);
    if (shadow) await swap(this.actor, shadow);
  }

  static async #onDismiss() {
    await dismiss(this.actor);
  }

  static async #onRelease(event, target) {
    const shadow = ReserveApp.#shadow(target);
    if (shadow) await releaseShadow(this.actor, shadow);
  }

  static #onSheet(event, target) {
    ReserveApp.#shadow(target)?.sheet.render({ force: true });
  }

  static async #onLink() {
    await telepathy(this.actor);
  }

  /** A skill or ability check of the shadow, like the group sheet's rolls. */
  static async #onRoll(event, target) {
    const shadow = ReserveApp.#shadow(target);
    const { type, key } = target.dataset;
    if (!shadow?.isOwner) return;
    if (type === 'skill') await shadow.rollSkill({ skill: key, event });
    else if (type === 'ability') await shadow.rollAbilityCheck({ ability: key, event });
  }
}

/** Open the reserve window of a character. */
function open(actor) {
  const app = [...windows].find(w => w.actor === actor) ?? new ReserveApp(actor);
  app.render({ force: true });
  return app;
}

function refresh(masterId) {
  if (!masterId) return;
  for (const app of windows) if (app.rendered && (masterIdOf(app.actor) === masterId)) app.render();
}

/* -------------------------------------------- */
/*  Hooks                                       */
/* -------------------------------------------- */

Hooks.on('dnd5e.preUseActivity', activity => {
  const action = activity.flags?.[MODULE_ID]?.ombres;
  const actor = activity.actor;
  if (!action || !actor) return;
  if (action === 'reserve') open(actor);
  else if (action === 'lien') telepathy(actor);
  else if (action === 'extraire') {
    const targets = [...game.user.targets];
    if (targets.length !== 1) warn('Ciblez la créature tombée dont vous voulez extraire l\'ombre.');
    else extract(actor, targets[0].actor);
  }
  return false;
});

// A shadow at 0 Hit Points is destroyed (on the GM's client, who deletes actors and tokens), once dnd5e is done with
// its fall (the defeated combatant, the conditions)
const FALL_DELAY = 750;
Hooks.on('updateActor', (actor, changes) => {
  if (shadowFlag(actor)) refresh(shadowFlag(actor).master);
  if (!isActiveGM() || !shadowFlag(actor)) return;
  if (foundry.utils.getProperty(changes, 'system.attributes.hp.value') === undefined) return;
  if (hpOf(actor).value > 0) return;
  setTimeout(() => {
    const fallen = game.actors.get(actor.id);
    if (fallen && (hpOf(fallen).value <= 0)) destroy(fallen).catch(err => console.error(`${MODULE_ID} | ombres :`, err));
  }, FALL_DELAY);
});

// The master's Long Rest is the only rest of the shadows
Hooks.on('dnd5e.restCompleted', (actor, result, config) => {
  if ((config?.type !== 'long') || !featOf(actor) || !actor.isOwner) return;
  for (const shadow of shadowsOf(masterIdOf(actor))) {
    if (shadow.isOwner) shadow.longRest({ dialog: false, chat: false, advanceTime: false })
      .catch(err => console.error(`${MODULE_ID} | ombres :`, err));
  }
});

for (const hook of ['createActor', 'deleteActor']) Hooks.on(hook, actor => refresh(shadowFlag(actor)?.master));
for (const hook of ['createToken', 'updateToken', 'deleteToken']) Hooks.on(hook, token => refresh(shadowFlag(game.actors.get(token.actorId))?.master));
Hooks.on('updateItem', item => {
  if ((item.system?.identifier === FEAT) && item.actor) refresh(masterIdOf(item.actor));
});
for (const hook of ['createActiveEffect', 'deleteActiveEffect']) Hooks.on(hook, effect => {
  if (effect.getFlag(MODULE_ID, LINK) && effect.parent?.documentName === 'Actor') refresh(masterIdOf(effect.parent));
});

Hooks.once('ready', () => {
  const module = game.modules.get(MODULE_ID);
  module.api = { ...module.api, ombres: { open, extract, invoke, swap, dismiss, release: releaseShadow, telepathy } };
  // Shadows that fell while no GM was connected
  if (isActiveGM()) for (const actor of game.actors.filter(a => shadowFlag(a) && (hpOf(a).value <= 0))) destroy(actor);
});
