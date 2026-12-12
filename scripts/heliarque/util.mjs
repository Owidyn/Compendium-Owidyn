/** Shared helpers. Nothing here reads Foundry globals at import time. */
import { PACKS } from '../owidyn/compendiums.mjs';

export const MODULE_ID = 'compendium-owidyn';
/** Version of the Héliarque content: characters' features and Orbitals are refreshed when it changes. */
export const HELIARQUE_VERSION = '2.9.0';
/** Compendium holding the class, its features and techniques (folder Héliarque); the Forms are in Creatures › Construct. */
export const ITEM_PACK = `${MODULE_ID}.${PACKS.classes}`;
/** Every Héliarque flag lives under flags.compendium-owidyn.heliarque. */
export const flagsOf = doc => doc?.flags?.[MODULE_ID]?.heliarque ?? {};
export const FORMS = Object.freeze({
  satellite: 'Satellite', bastion: 'Bastion', halo: 'Halo', ancre: 'Ancre gravitationnelle'
});
/** A picture of the Héliarque, drawn by tools/heliarque/images.mjs. */
export const image = name => `modules/${MODULE_ID}/assets/heliarque/${name}.webp`;
/** Picture and role of each Form, shown in the choice windows. */
export const FORM_ICONS = Object.freeze({ satellite: image('satellite'), bastion: image('bastion'), halo: image('halo'), ancre: image('anchor') });
export const FORM_HINTS = Object.freeze({
  satellite: 'Canon stellaire, Origine des Techniques', bastion: 'Rempart, Cover et Onde de pression',
  halo: 'Porté par un allié, Impulsion coronaire', ancre: 'Champ gravitationnel et Traction'
});
/** Forms known at level 1; the others at level 2. */
export const FORM_LEVEL = Object.freeze({ satellite: 1, bastion: 1, halo: 2, ancre: 2 });
/** Spellcasting method of the Techniques stellaires and of Manifestation orbitale. */
export const TECHNIQUE_METHOD = 'technique';
/** Highest Technique spell level at an Héliarque level (1, 5, 9, 13, 17 → 1–5). */
export const techniqueTier = level => Math.min(5, Math.ceil(level / 4));

export const meta = activity => flagsOf(activity);
export const itemKey = item => item?.flags?.[MODULE_ID]?.heliarque?.key;
export const formKey = actor => actor?.flags?.[MODULE_ID]?.heliarque?.form ?? null;

export const heliarqueClass = actor => actor?.classes?.heliarque ?? null;
export const levelOf = actor => heliarqueClass(actor)?.system.levels ?? 0;
export const subclassOf = actor => heliarqueClass(actor)?.subclass?.identifier ?? null;
/** Value of a ScaleValue advancement: number/distance → value, dice → the object itself. */
export function scaleOf(actor, key) {
  const scale = actor?.system?.scale?.heliarque?.[key];
  if (!scale) return null;
  return scale.faces !== undefined ? scale : scale.value;
}
export const knownForms = actor => Object.keys(FORMS).filter(f => levelOf(actor) >= FORM_LEVEL[f]);

export function featureItem(actor, key) {
  return actor?.items.find(i => itemKey(i) === key || i.system?.identifier === key) ?? null;
}

/** Orbital actor data: { summoner: UUID of its Héliarque, index: 1…6 }. */
export const orbitalData = actor => actor?.flags?.[MODULE_ID]?.heliarque?.orbital ?? null;

/** The Héliarque who manifested this Form actor. */
export function summonerOf(actor) {
  if (!formKey(actor)) return null;
  const orbital = orbitalData(actor);
  if (orbital) return fromUuidSync(orbital.summoner, { strict: false });
  const origin = actor.flags?.dnd5e?.summon?.origin;
  if (!origin) return null;
  return fromUuidSync(origin, { strict: false })?.actor ?? null;
}

/** All Form tokens manifested by an Héliarque, on every scene. */
export function formTokens(summoner, { includeConsumed = false, form = null } = {}) {
  if (!summoner) return [];
  const tokens = [];
  for (const scene of game.scenes) {
    for (const token of scene.tokens) {
      const actor = token.actor;
      if (!formKey(actor) || (form && formKey(actor) !== form)) continue;
      if (!includeConsumed && token.getFlag(MODULE_ID, 'heliarque.consumed')) continue;
      if (summonerOf(actor)?.uuid === summoner.uuid) tokens.push(token);
    }
  }
  return tokens;
}

/** The token of a Form actor: its synthetic token, or the token of an Orbital (linked) on any scene. */
export function formTokenOf(actor) {
  if (!actor) return null;
  if (actor.token) return actor.token;
  if (!orbitalData(actor)) return null;
  for (const scene of [canvas?.scene, ...game.scenes].filter(Boolean)) {
    const token = scene.tokens.find(t => t.actorLink && t.actorId === actor.id);
    if (token) return token;
  }
  return null;
}

/** Token of an actor on the viewed scene (the controlled one when several). */
export function tokenOf(actor) {
  if (!actor) return null;
  if (actor.token) return actor.token;
  if (orbitalData(actor)) return formTokenOf(actor);
  const controlled = canvas.tokens?.controlled.find(t => t.actor === actor);
  if (controlled) return controlled.document;
  return actor.getActiveTokens(false, true)[0] ?? null;
}

/** Combat turn identifier, or null outside combat. */
export function turnKey() {
  const c = game.combat;
  return c?.started ? `${c.id}.${c.round}.${c.turn}` : null;
}

export const isActiveGM = () => game.users.activeGM?.isSelf ?? false;
export const escape = value => foundry.utils.escapeHTML(String(value ?? ''));
export const notify = (message, type = 'info') => ui.notifications[type](message);

/** Evaluate a deterministic formula against roll data, e.g. "@summoner.scale.heliarque.vol". */
export function evaluate(formula, rollData) {
  if (formula === undefined || formula === null || formula === '') return 0;
  if (typeof formula === 'number') return formula;
  try {
    const roll = new Roll(String(formula), rollData);
    return roll.evaluateSync({ strict: false }).total ?? 0;
  } catch {
    return Number(formula) || 0;
  }
}

/* -------------------------------------------- */
/*  Dialogs                                     */
/* -------------------------------------------- */

const DialogV2 = () => foundry.applications.api.DialogV2;
/** The Héliarque's windows are a night sky: always dark, whatever the interface's colour scheme. */
export const WINDOW_CLASSES = Object.freeze(['heliarque-window', 'themed', 'theme-dark']);

/**
 * Up to six options seen as bodies orbiting a star; the chosen one is lit and its hint is read under the orbit.
 * @param {{value: string, label: string, img?: string, hint?: string, checked?: boolean}[]} options
 * @param {string} [attributes]  Added to each radio button.
 */
export function orrery(options, attributes = 'name="choice"') {
  const bodies = options.map((o, i) => `
    <label class="heliarque-body" style="--i: ${i}">
      <input type="radio" value="${escape(o.value)}" ${o.checked ? 'checked' : ''} ${attributes}>
      <span class="heliarque-ray" aria-hidden="true"></span>
      <img src="${escape(o.img)}" alt="">
      <strong>${escape(o.label)}</strong>
      ${o.hint ? `<small>${escape(o.hint)}</small>` : ''}
    </label>`).join('');
  return `<div class="heliarque-orrery${options.some(o => o.hint) ? ' has-hints' : ''}" data-bodies="${options.length}" style="--n: ${options.length}">`
    + `<span class="heliarque-star" aria-hidden="true"></span>${bodies}</div>`;
}

/**
 * Ask the user to pick one option. Resolves to the chosen value or null.
 * @param {string} title
 * @param {{value: string, label: string, img?: string, hint?: string, checked?: boolean}[]} options
 */
export async function choose(title, options, { prompt = '', multiple = false, max = Infinity } = {}) {
  if (!options.length) return multiple ? [] : null;
  // One choice among a few pictures: an orrery. Several choices, long lists and options without a picture: a list.
  const orbits = !multiple && options.length <= 6 && options.every(o => o.img);
  const rows = () => options.map((o, i) => `
    <label class="heliarque-choice">
      <input type="${multiple ? 'checkbox' : 'radio'}" name="choice" value="${escape(o.value)}" ${(multiple ? o.checked : i === 0) ? 'checked' : ''}>
      ${o.img ? `<img src="${escape(o.img)}" alt="">` : ''}
      <span class="heliarque-choice-text"><strong>${escape(o.label)}</strong>${o.hint ? `<small>${escape(o.hint)}</small>` : ''}</span>
      <span class="heliarque-orb" aria-hidden="true"></span>
    </label>`).join('');
  const limit = multiple && Number.isFinite(max) ? `<small class="heliarque-limit">${max} au maximum</small>` : '';
  const content = (prompt || limit ? `<p class="heliarque-prompt"><span>${prompt}</span>${limit}</p>` : '')
    + (orbits ? orrery(options.map((o, i) => ({ ...o, checked: i === 0 }))) : `<div class="heliarque-choices">${rows()}</div>`);
  const result = await DialogV2().wait({
    classes: [...WINDOW_CLASSES],
    window: { title, icon: 'fa-solid fa-sun' },
    position: { width: orbits && options.length > 4 ? 540 : 460 },
    content,
    rejectClose: false,
    buttons: [
      {
        action: 'ok', label: 'Valider', default: true, icon: 'fa-solid fa-check',
        callback: (event, button) => {
          const checked = [...button.form.querySelectorAll('input[name="choice"]:checked')].map(i => i.value);
          return multiple ? checked.slice(0, max) : (checked[0] ?? null);
        }
      },
      { action: 'cancel', label: 'Annuler', icon: 'fa-solid fa-xmark', callback: () => (multiple ? [] : null) }
    ]
  });
  return result ?? (multiple ? [] : null);
}

export async function confirm(title, content) {
  return DialogV2().confirm({
    classes: [...WINDOW_CLASSES], window: { title, icon: 'fa-solid fa-sun' }, position: { width: 420 },
    content: `<div class="heliarque-question"><span class="heliarque-star" aria-hidden="true"></span><p>${content}</p></div>`,
    yes: { label: 'Oui' }, no: { label: 'Non' }, rejectClose: false
  });
}

/** Short whispered/public chat card from the module. */
export async function card(actor, html, { whisper = null, flags = {} } = {}) {
  return ChatMessage.implementation.create({
    speaker: ChatMessage.implementation.getSpeaker({ actor }),
    content: `<div class="heliarque-card"><header class="heliarque-card-title"><span class="heliarque-star" aria-hidden="true"></span>Héliarque</header>${html}</div>`,
    whisper: whisper ?? undefined,
    flags: { [MODULE_ID]: { heliarque: flags } }
  });
}

export const ownersOf = actor => game.users.filter(u => !u.isGM && actor.testUserPermission(u, 'OWNER')).map(u => u.id);
