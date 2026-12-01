/**
 * Gardien des ombres — the rules, without Foundry (tested by tests/owidyn/ombres.test.mjs).
 * - Extraction: when the character lands the killing blow on a non-player creature, 1d20 + Proficiency Bonus against
 *   DC 10 + the creature's Challenge Rating (rounded down); one attempt per creature.
 * - Reserve: Proficiency Bonus + 1 shadows at most; a new shadow may take the place of one of them.
 * - A shadow is a copy of the creature at full Hit Points, a world actor owned by its master's owners, with a linked
 *   token (its wounds stay between summons) whose own sight is off (the Lien télépathique turns it on).
 */
export const FEAT = 'gardien-des-ombres';
export const FLAG = 'ombre';
/** Flag of a creature whose shadow was tried: the id of the character who tried. */
export const ATTEMPT = 'ombreTentee';

/** DC of the extraction of a creature of this Challenge Rating. */
export const extractionDC = cr => 10 + Math.max(0, Math.floor(Number(cr) || 0));

/** Number of shadows the reserve holds. */
export const capacity = prof => Math.max(0, Number(prof) || 0) + 1;

/** Whether a creature can give a shadow: `{ ok, reason }`. */
export function compatibility({ type, hasPlayerOwner, isShadow, hpMax } = {}) {
  if (isShadow) return { ok: false, reason: 'est déjà une ombre' };
  if (type !== 'npc') return { ok: false, reason: 'n\'est pas une créature non-joueur' };
  if (hasPlayerOwner) return { ok: false, reason: 'appartient à un joueur' };
  if (!(hpMax > 0)) return { ok: false, reason: 'n\'a pas de Hit Points' };
  return { ok: true, reason: '' };
}

/** Result of an extraction roll. */
export const extractionSucceeds = (total, dc) => Number(total) >= Number(dc);

const FRACTIONS = { 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' };
/** A Challenge Rating as written in a stat block. */
export const formatCR = cr => {
  const value = Number(cr) || 0;
  return FRACTIONS[value] ?? String(value);
};

/**
 * The data of a new shadow from the data of the fallen creature (`creature.toObject()`, a token's actor included).
 * @param {object} data       The creature's data (not modified).
 * @param {object} options
 * @param {string} options.master    Id of the master (a world actor).
 * @param {string[]} options.owners  Ids of the users who own the master.
 * @param {number} options.hpMax     The creature's Hit Point maximum.
 * @param {string|null} [options.folder]
 * @param {object[]} [options.effects]  The creature's effects to keep (Foundry knows which ones are temporary); by
 *   default, those without a condition.
 */
export function shadowData(data, { master, owners = [], hpMax, folder = null, effects }) {
  const copy = JSON.parse(JSON.stringify(data));
  delete copy._id;
  delete copy.sort;
  copy.folder = folder;
  copy.ownership = { default: 0, ...Object.fromEntries(owners.map(id => [id, 3])) };
  copy._stats = { compendiumSource: copy._stats?.compendiumSource ?? null };
  const attributes = copy.system.attributes ??= {};
  attributes.hp = { ...(attributes.hp ?? {}), value: hpMax, temp: 0, tempmax: 0 };
  if ('exhaustion' in attributes) attributes.exhaustion = 0;
  copy.effects = effects ? JSON.parse(JSON.stringify(effects)) : (copy.effects ?? []).filter(effect => !effect.statuses?.length);
  const token = copy.prototypeToken ?? {};
  copy.prototypeToken = { ...token, name: copy.name, actorLink: true, disposition: 1, sight: { ...(token.sight ?? {}), enabled: false } };
  const flags = copy.flags ??= {};
  if (flags.dnd5e) for (const key of ['isPolymorphed', 'originalActor', 'previousActorIds', 'summon']) delete flags.dnd5e[key];
  const own = { ...(flags['compendium-owidyn'] ?? {}) };
  delete own[ATTEMPT];
  flags['compendium-owidyn'] = { ...own, [FLAG]: { master, cr: Number(data.system?.details?.cr) || 0 } };
  return copy;
}
