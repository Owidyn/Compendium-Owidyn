/**
 * Serment vivant (general feat, paladins). The rules are in serment-regles.mjs.
 * - State: flag `serment` of the feat (the day's draw and vows, the deed counters, the titles worn); the Ferveur is the
 *   feat's uses (no recovery). A new feat starts without Ferveur; when the maximum changes (Proficiency Bonus, Parole
 *   donnée), the spent uses follow so the Ferveur itself does not change.
 * - Vows: drawn at the end of each Long Rest (the window then opens for the player), pronounced, marked kept or broken by
 *   the owner; the GM cancels them (window or chat card). A broken vow puts the effect Lumière ternie on the paladin and
 *   the spends are refused until the next Long Rest.
 * - Spends: the feat's activities (native consumption of the uses); Foi renouvelée gives back a Channel Divinity use.
 * - Counters, on the client that applies the damage or the effect (through the GM relay when it does not own the
 *   paladin): Lay on Hands healing, allies raised from 0 Hit Points, Undead and Fiends slain, Nature's Wrath restraints.
 * - Titles: Parole donnée raises the maximum; Main secourable and Fléau du crépuscule add to the damage rolls; Cœur de
 *   ronce deals its damage at the start of the restrained creature's turn (active GM); Rempart des vivants and Lumière des
 *   Anciens are activities of the feat, refused unless the title is worn.
 */
import { MODULE_ID } from './compendiums.mjs';
import { registerGM, asGM } from '../heliarque/socket.mjs';
import {
  ANCIENTS, CARD, COMPTEURS, DEPENSES, FEAT, FLAG, PRINCIPES, TERNIE, annuler, depenseDe, etatInitial, ferveurMax, formuleMax,
  marquer, nombreVoeux, nouveauJour, ouvert, porter, prononcer, sermentDe, ternie, titresActifs, titresDe, titresPortables,
  TITRES, voeuDe
} from './serment-regles.mjs';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const TERNIE_ICON = 'icons/magic/light/orb-lightbulb-gray.webp';
const CHANNEL_DIVINITY = 'channel-divinity-paladin';
const NATURES_WRATH = 'natures-wrath';
const LAY_ON_HANDS = 'lay-on-hands';
const FLEAU_TYPES = new Set(['undead', 'fiend']);

const escape = value => foundry.utils.escapeHTML(String(value ?? ''));
const isActiveGM = () => game.users.activeGM?.isSelf ?? false;
const warn = message => ui.notifications.warn(message);
const report = err => console.error(`${MODULE_ID} | serment :`, err);
const featOf = actor => actor?.items?.find(i => (i.type === 'feat') && (i.system.identifier === FEAT)) ?? null;
const etatOf = feat => feat?.getFlag(MODULE_ID, FLAG) ?? null;
const subclassOf = actor => actor?.items?.find(i => (i.type === 'subclass') && (i.system.classIdentifier === 'paladin')) ?? null;
const sermentOf = actor => sermentDe(subclassOf(actor)?.system.identifier);
const niveauOf = actor => actor?.classes?.paladin?.system.levels ?? actor?.system.details?.level ?? 1;
const profOf = actor => actor?.system.attributes?.prof ?? 2;
const itemOf = (actor, identifier) => actor?.items?.find(i => i.system.identifier === identifier) ?? null;
const activityOf = (feat, key) => feat?.system.activities?.find(a => a.flags?.[MODULE_ID]?.serment === key) ?? null;
const ferveurOf = feat => ({ value: feat?.system.uses.value ?? 0, max: feat?.system.uses.max ?? 0, spent: feat?.system.uses.spent ?? 0 });
const speakerOf = actor => ChatMessage.implementation.getSpeaker({ actor });
const say = (actor, html, options = {}) => ChatMessage.implementation.create({ speaker: speakerOf(actor), content: html, ...options });
const quote = id => `« ${escape(voeuDe(id)?.texte.replace(/\.$/, ''))} »`;

// One change at a time per feat: counters and vows are read, changed and written back
const queues = new Map();
function enqueue(feat, task) {
  const key = feat.uuid;
  const next = (queues.get(key) ?? Promise.resolve()).then(task).catch(report);
  queues.set(key, next);
  return next;
}
const setEtat = (feat, etat, extra = {}) => feat.update({ [`flags.${MODULE_ID}.${FLAG}`]: etat, ...extra });

/* -------------------------------------------- */
/*  State                                       */
/* -------------------------------------------- */

/**
 * The feat's state, created if missing: no Ferveur, the first draw. A new feat gets it once the whole batch it came
 * with is on the actor (the class and the oath of a character created in one go).
 */
async function ensure(feat) {
  if (etatOf(feat) || !feat.isOwner || !feat.actor) return etatOf(feat);
  const max = ferveurMax(profOf(feat.actor));
  await setEtat(feat, etatInitial(sermentOf(feat.actor), { max }), { 'system.uses.spent': max });
  return etatOf(feat);
}

Hooks.on('createItem', (item, options, userId) => {
  if ((userId !== game.user.id) || (item.type !== 'feat') || (item.system.identifier !== FEAT) || !item.actor) return;
  enqueue(item, () => ensure(item));
});

/** Keep the Ferveur when its maximum changes: the spent uses follow the maximum. */
function syncMax(feat) {
  return enqueue(feat, async () => {
    const etat = etatOf(feat);
    if (!etat || !feat.isOwner) return;
    const { max, spent } = ferveurOf(feat);
    const before = etat.max ?? max;
    if (before === max) return;
    await setEtat(feat, { ...etat, max }, { 'system.uses.spent': Math.clamp(spent + (max - before), 0, max) });
  });
}

/** The effect Lumière ternie follows the day's vows. */
async function syncTernie(actor, etat) {
  const effect = actor.effects.find(e => e.getFlag(MODULE_ID, TERNIE));
  if (ternie(etat) && !effect) {
    await ActiveEffect.implementation.create({
      name: 'Lumière ternie', img: TERNIE_ICON, type: 'base',
      description: '<p>Vous avez rompu un vœu : vous ne pouvez pas dépenser de Ferveur avant la fin de votre prochain Long Rest.</p>',
      flags: { [MODULE_ID]: { [TERNIE]: true } }
    }, { parent: actor });
  } else if (!ternie(etat) && effect) await effect.delete();
}

/** A new day (end of a Long Rest): 4 vows drawn, titles free to change; yesterday's vows are gone. */
function newDay(actor) {
  const feat = featOf(actor);
  if (!feat?.isOwner) return null;
  return enqueue(feat, async () => {
    const etat = etatOf(feat) ?? etatInitial(sermentOf(actor), { max: ferveurOf(feat).max });
    const next = { ...etat, libre: true, jour: nouveauJour(sermentOf(actor)) };
    await setEtat(feat, next);
    await syncTernie(actor, next);
  });
}

/* -------------------------------------------- */
/*  Vows                                        */
/* -------------------------------------------- */

function pronounce(actor, ids) {
  const feat = featOf(actor);
  if (!feat) return null;
  return enqueue(feat, async () => {
    const result = prononcer(etatOf(feat), ids, niveauOf(actor));
    if (!result.ok) return warn(result.reason);
    await setEtat(feat, result.etat);
    const list = result.etat.jour.voeux.map(v => `<li>${quote(v.id)} <em>(${voeuDe(v.id)?.majeur ? 'majeur' : 'mineur'})</em></li>`).join('');
    await say(actor, `<div class="owidyn-serment-carte"><p><strong>${escape(actor.name)}</strong> prononce ses vœux du jour :</p><ul>${list}</ul></div>`);
  });
}

function mark(actor, index, statut) {
  const feat = featOf(actor);
  if (!feat) return null;
  return enqueue(feat, async () => {
    const etat = etatOf(feat);
    const { value, max, spent } = ferveurOf(feat);
    const result = marquer(etat, index, statut, max - value);
    if (!result.ok) return warn(result.reason);
    await setEtat(feat, result.etat, { 'system.uses.spent': Math.max(0, spent - result.ferveur) });
    await syncTernie(actor, result.etat);
    const v = result.etat.jour.voeux[index];
    const kind = voeuDe(v.id)?.majeur ? 'majeur' : 'mineur';
    const text = (statut === 'tenu')
      ? `<p><strong>${escape(actor.name)}</strong> tient son vœu ${kind} : ${quote(v.id)}.</p><p class="owidyn-serment-gain">+${result.ferveur} Ferveur</p>`
      : `<p><strong>${escape(actor.name)}</strong> rompt son vœu ${kind} : ${quote(v.id)}.</p><p class="owidyn-serment-gain">Sa lumière se ternit jusqu'à son prochain Long Rest.</p>`;
    await say(actor, `<div class="owidyn-serment-carte ${statut}">${text}`
      + '<button type="button" data-action="owidynSermentAnnuler"><i class="fa-solid fa-gavel"></i> Annuler (MJ)</button></div>',
    { flags: { [MODULE_ID]: { [CARD]: { actor: actor.uuid, jour: etat.jour.id, index, etat: statut } } } });
  });
}

/** The GM cancels a kept or broken vow: it is pending again and its Ferveur is taken back. */
function cancel(actor, index) {
  const feat = featOf(actor);
  if (!feat || !game.user.isGM) return null;
  return enqueue(feat, async () => {
    const etat = etatOf(feat);
    const result = annuler(etat, index);
    if (!result.ok) return warn(result.reason);
    const { max, spent } = ferveurOf(feat);
    await setEtat(feat, result.etat, { 'system.uses.spent': Math.min(max, spent + result.ferveur) });
    await syncTernie(actor, result.etat);
    const v = result.etat.jour.voeux[index];
    await say(actor, `<div class="owidyn-serment-carte"><p>Le MJ annule la déclaration de <strong>${escape(actor.name)}</strong> sur son vœu ${quote(v.id)}`
      + `${result.ferveur ? ` (−${result.ferveur} Ferveur)` : ''} : le vœu est de nouveau en attente.</p></div>`);
  });
}

Hooks.on('renderChatMessageHTML', (message, html) => {
  const data = message.getFlag(MODULE_ID, CARD);
  const button = data && html.querySelector('[data-action="owidynSermentAnnuler"]');
  if (!button) return;
  if (!game.user.isGM) {
    button.remove();
    return;
  }
  const actor = fromUuidSync(data.actor, { strict: false });
  const etat = etatOf(featOf(actor));
  const current = (etat?.jour?.id === data.jour) ? etat.jour.voeux?.[data.index] : null;
  if (current?.etat !== data.etat) {
    button.disabled = true;
    button.innerHTML = current ? '<i class="fa-solid fa-check"></i> Annulé' : '<i class="fa-solid fa-hourglass-end"></i> Jour passé';
    return;
  }
  button.addEventListener('click', async event => {
    event.preventDefault();
    button.disabled = true;
    await cancel(actor, data.index);
    ui.chat?.updateMessage?.(message);
  });
});

/* -------------------------------------------- */
/*  Titles and deeds                            */
/* -------------------------------------------- */

function wear(actor, id, porte) {
  const feat = featOf(actor);
  if (!feat) return null;
  return enqueue(feat, async () => {
    const etat = etatOf(feat);
    const result = porter(etat, id, porte, { serment: sermentOf(actor), niveau: niveauOf(actor) });
    if (!result.ok) return warn(result.reason);
    await setEtat(feat, result.etat, { 'system.uses.max': formuleMax(result.etat.titres) });
  }).then(() => syncMax(feat));
}

/** Add to a deed counter of a paladin (through the GM when this client does not own them). */
async function count(actor, key, delta = 1) {
  const feat = featOf(actor);
  if (!feat || !COMPTEURS.includes(key) || !delta) return null;
  if (!feat.isOwner) return asGM('serment.compter', { uuid: feat.uuid, key, delta });
  return enqueue(feat, async () => {
    const etat = etatOf(feat) ?? await ensure(feat);
    if (!etat) return;
    const before = etat.compteurs?.[key] ?? 0;
    const after = Math.max(0, before + delta);
    if (after === before) return;
    // A title is announced the first time it is unlocked
    const gained = TITRES.filter(t => (t.compteur === key) && ouvert(t, sermentOf(actor)) && (after >= t.seuil) && !etat.annonces?.includes(t.id));
    const annonces = [...(etat.annonces ?? []), ...gained.map(t => t.id)];
    await setEtat(feat, { ...etat, annonces, compteurs: { ...etat.compteurs, [key]: after } });
    for (const t of gained) {
      await say(actor, `<div class="owidyn-serment-carte"><p><strong>${escape(actor.name)}</strong> gagne le titre <strong>${escape(t.nom)}</strong> (${t.seuil} ${escape(t.condition)}).</p><p>${escape(t.bonus)}</p></div>`);
    }
  });
}

registerGM('serment.compter', async ({ uuid, key, delta }) => {
  const feat = await fromUuid(uuid);
  if (feat?.system?.identifier !== FEAT) throw new Error('Don introuvable.');
  return count(feat.actor, key, Number(delta) || 0);
});

/** The paladin whose Nature's Wrath applied an effect. */
function natureWrathSource(effect) {
  const uuid = effect.system?.origin?.activity ?? effect.system?.origin?.item ?? effect.origin;
  if (!uuid) return null;
  const item = fromUuidSync(String(uuid).split('.Activity.')[0], { strict: false });
  return (item?.system?.identifier === NATURES_WRATH) ? item.actor : null;
}

const wears = (actor, id) => titresActifs(etatOf(featOf(actor)), sermentOf(actor)).includes(id);
const isFleauTarget = actor => FLEAU_TYPES.has(actor?.system.details?.type?.value);
const isAlly = actor => actor.hasPlayerOwner
  || ((actor.token ?? actor.prototypeToken)?.disposition === CONST.TOKEN_DISPOSITIONS.FRIENDLY);
function sourceOf(options) {
  const origin = options?.originatingMessage;
  const message = (typeof origin === 'string') ? game.messages.get(origin) : origin;
  const actor = message?.getAssociatedActor?.() ?? (message?.speaker ? ChatMessage.implementation.getSpeakerActor(message.speaker) : null);
  return { message, actor };
}

// Healing and killing blows applied from a paladin's chat cards
const APPLIED = Symbol('owidynSerment');
Hooks.on('dnd5e.preApplyDamage', (actor, amount, updates, options) => {
  const hp = updates?.['system.attributes.hp.value'];
  if (hp !== undefined) options[APPLIED] = { before: actor.system.attributes?.hp?.value ?? 0, after: hp };
});

Hooks.on('dnd5e.applyDamage', (actor, amount, options) => {
  const hp = options?.[APPLIED];
  if (!hp) return;
  delete options[APPLIED];
  const { message, actor: paladin } = sourceOf(options);
  if (!featOf(paladin)) return;
  const { before, after } = hp;
  const tasks = [];
  if (after > before) {
    if (message?.getAssociatedItem?.()?.system.identifier === LAY_ON_HANDS) tasks.push(count(paladin, 'soins', after - before));
    if ((before <= 0) && (actor.uuid !== paladin.uuid) && isAlly(actor)) tasks.push(count(paladin, 'releves', 1));
  } else if ((before > 0) && (after <= 0) && isFleauTarget(actor)) tasks.push(count(paladin, 'fleau', 1));
  Promise.all(tasks).catch(report);
});

// Restraints of Nature's Wrath, counted by the client that applies the effect
Hooks.on('createActiveEffect', (effect, options, userId) => {
  if ((userId !== game.user.id) || (effect.parent?.documentName !== 'Actor') || !effect.statuses?.has('restrained')) return;
  const paladin = natureWrathSource(effect);
  if (featOf(paladin)) count(paladin, 'ronce', 1)?.catch(report);
});

// Main secourable and Fléau du crépuscule in the paladin's damage and healing rolls
Hooks.on('dnd5e.preRollDamage', config => {
  const activity = config.subject;
  const actor = activity?.actor;
  const first = config.rolls?.[0];
  if (!first || !featOf(actor)) return;
  const types = first.options?.types?.length ? first.options.types : [first.options?.type];
  const healing = types.every(t => t in CONFIG.DND5E.healingTypes);
  if (healing) {
    if ((activity.item?.system.identifier === LAY_ON_HANDS) && wears(actor, 'secourable')) first.parts.push('@prof');
    return;
  }
  const targets = [...game.user.targets].map(t => t.actor).filter(Boolean);
  if (wears(actor, 'fleau') && targets.length && targets.every(isFleauTarget)) {
    config.rolls.push({ parts: ['2'], data: first.data, options: { type: 'radiant', types: ['radiant'], properties: first.options?.properties ?? [] } });
  }
});

// Cœur de ronce: at the start of its turn, a creature restrained by the paladin's Nature's Wrath takes 1d6 piercing
Hooks.on('combatTurnChange', (combat, previous, current) => {
  if (!isActiveGM() || !current?.combatantId) return;
  const actor = combat.combatants.get(current.combatantId)?.actor;
  if (!actor) return;
  for (const effect of actor.effects) {
    if (effect.disabled || !effect.statuses?.has('restrained')) continue;
    const paladin = natureWrathSource(effect);
    if (!paladin || !wears(paladin, 'ronce')) continue;
    thorns(actor, paladin).catch(report);
    break;
  }
});

async function thorns(actor, paladin) {
  const roll = await new Roll('1d6').evaluate();
  const message = await roll.toMessage({
    speaker: speakerOf(paladin),
    flavor: `Cœur de ronce — les ronces de ${escape(paladin.name)} lacèrent ${escape(actor.name)} (dégâts perforants)`
  });
  await actor.applyDamage([{ value: roll.total, type: 'piercing' }], { originatingMessage: message });
}

/* -------------------------------------------- */
/*  Activities                                  */
/* -------------------------------------------- */

const channelSpent = actor => (itemOf(actor, CHANNEL_DIVINITY)?.system.uses.spent ?? 0) > 0;

Hooks.on('dnd5e.preUseActivity', activity => {
  const key = activity.flags?.[MODULE_ID]?.serment;
  const actor = activity.actor;
  if (!key || !actor) return;
  if (key === 'fenetre') {
    open(actor);
    return false;
  }
  const etat = etatOf(activity.item);
  const serment = sermentOf(actor);
  const spend = depenseDe(key);
  if (spend) {
    if (!ouvert(spend, serment)) {
      warn(`${spend.nom} est réservé à l'Oath of the Ancients.`);
      return false;
    }
    if (ternie(etat)) {
      warn('Votre lumière est ternie : vous ne pouvez pas dépenser de Ferveur avant votre prochain Long Rest.');
      return false;
    }
    if ((key === 'foi') && !channelSpent(actor)) {
      warn('Vous n\'avez dépensé aucune utilisation de Channel Divinity.');
      return false;
    }
    return;
  }
  const title = TITRES.find(t => t.activite === key);
  if (!title) return;
  if (!titresActifs(etat, serment).includes(title.id)) {
    warn(`Il faut porter le titre ${title.nom}.`);
    return false;
  }
  if (key === 'anciens') {
    ancients(actor, activity).catch(report);
    return false;
  }
});

// Foi renouvelée gives back a use of Channel Divinity
Hooks.on('dnd5e.postUseActivity', activity => {
  if (activity.flags?.[MODULE_ID]?.serment !== 'foi') return;
  const channel = itemOf(activity.actor, CHANNEL_DIVINITY);
  if (channel?.system.uses.spent > 0) channel.update({ 'system.uses.spent': channel.system.uses.spent - 1 }).catch(report);
});

/** Lumière des Anciens: Nature's Wrath without its Channel Divinity, once per Long Rest. */
async function ancients(actor, activity) {
  const wrath = itemOf(actor, NATURES_WRATH)?.system.activities?.find(a => a.type === 'save');
  if (!wrath) return warn('Vous n\'avez pas Nature\'s Wrath.');
  if (!(activity.uses.value > 0)) return warn('Vous avez déjà utilisé Lumière des Anciens depuis votre dernier Long Rest.');
  const results = await wrath.use({ consume: { resources: [] } }, { configure: false });
  if (results) await activity.update({ 'uses.spent': activity.uses.spent + 1 });
}

/* -------------------------------------------- */
/*  Window                                      */
/* -------------------------------------------- */

const windows = new Set();
const percent = (value, max) => (max ? Math.round(100 * Math.clamp((value ?? 0) / max, 0, 1)) : 0);
const voeuCard = id => {
  const v = voeuDe(id);
  const principe = PRINCIPES[v?.principe] ?? {};
  return { id, texte: v?.texte ?? id, majeur: !!v?.majeur, gain: v?.majeur ? 2 : 1, principe: principe.nom ?? '', icone: principe.icone ?? 'fa-solid fa-sun' };
};

class SermentApp extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(actor, options = {}) {
    super(options);
    this.actor = actor;
  }

  static DEFAULT_OPTIONS = {
    classes: ['dnd5e2', 'titlebar', 'owidyn-serment'],
    tag: 'div',
    window: { title: 'Serment vivant', icon: 'fa-solid fa-hands-praying', resizable: true },
    position: { width: 640, height: 'auto' },
    actions: {
      prononcer: SermentApp.#onPronounce,
      tenu: SermentApp.#onKept,
      rompu: SermentApp.#onBroken,
      annuler: SermentApp.#onCancel,
      depense: SermentApp.#onSpend,
      porter: SermentApp.#onWear,
      retirer: SermentApp.#onTakeOff,
      compteur: SermentApp.#onCounter,
      activite: SermentApp.#onActivity
    }
  };

  static PARTS = { main: { template: `modules/${MODULE_ID}/templates/serment/serment.hbs`, scrollable: [''] } };

  get title() {
    return `Serment vivant — ${this.actor.name}`;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.actor;
    const feat = featOf(actor);
    if (!feat) return { ...context, hasFeat: false };
    const etat = etatOf(feat) ?? await enqueue(feat, () => ensure(feat)) ?? etatInitial(sermentOf(actor));
    const serment = sermentOf(actor);
    const ferveur = ferveurOf(feat);
    const sombre = ternie(etat);
    const niveau = niveauOf(actor);
    const portables = titresPortables(niveau);
    const jour = etat.jour ?? {};
    const isOwner = actor.isOwner;
    const titres = titresDe(etat, serment);
    const portes = titres.filter(t => t.porte).length;
    return {
      ...context,
      hasFeat: true,
      isOwner,
      isGM: game.user.isGM,
      oath: subclassOf(actor)?.name ?? 'Aucun serment',
      ancients: serment === 'ancients',
      ferveur: { ...ferveur, pct: percent(ferveur.value, ferveur.max) },
      ferveurPips: Array.from({ length: Math.max(0, ferveur.max) }, (_, i) => ({ on: i < ferveur.value })),
      ternie: sombre,
      nombre: nombreVoeux(niveau),
      tirage: jour.voeux ? null : (jour.tirage ?? []).map(voeuCard),
      voeux: jour.voeux?.map((v, index) => ({
        ...voeuCard(v.id), index, attente: v.etat === 'attente', tenu: v.etat === 'tenu', rompu: v.etat === 'rompu', gagne: v.gain
      })) ?? null,
      depenses: DEPENSES.filter(d => ouvert(d, serment)).map(d => ({
        ...d, anciens: !!d.serment, possible: isOwner && !sombre && (ferveur.value >= d.cout)
      })),
      libre: !!etat.libre,
      portes,
      portables,
      titres: titres.map(t => ({
        ...t,
        anciens: !!t.serment,
        pct: percent(t.valeur, t.seuil),
        peutPorter: isOwner && etat.libre && t.debloque && !t.porte && (portes < portables),
        peutRetirer: isOwner && etat.libre && t.porte,
        utilisable: isOwner && t.porte && !!t.activite,
        usesLeft: t.activite ? (activityOf(feat, t.activite)?.uses?.value ?? 0) : 0
      }))
    };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    // Pronouncing: no more boxes than vows of the day
    const boxes = [...this.element.querySelectorAll('input[name="voeu"]')];
    const limit = () => {
      const checked = boxes.filter(b => b.checked).length;
      for (const box of boxes) box.disabled = !box.checked && (checked >= (context.nombre ?? 1));
      const button = this.element.querySelector('[data-action="prononcer"]');
      if (button) button.disabled = !checked;
    };
    for (const box of boxes) box.addEventListener('change', limit);
    if (boxes.length) limit();
  }

  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    windows.add(this);
  }

  _onClose(options) {
    super._onClose?.(options);
    windows.delete(this);
  }

  static #index(target) {
    return Number(target.closest('[data-index]')?.dataset.index);
  }

  static async #onPronounce() {
    const ids = [...this.element.querySelectorAll('input[name="voeu"]:checked')].map(b => b.value);
    await pronounce(this.actor, ids);
  }

  static async #onKept(event, target) {
    await mark(this.actor, SermentApp.#index(target), 'tenu');
  }

  static async #onBroken(event, target) {
    const ok = await foundry.applications.api.DialogV2.confirm({
      classes: ['owidyn-serment-dialog'],
      window: { title: 'Rompre un vœu', icon: 'fa-solid fa-hands-praying' },
      content: '<p>Rompre ce vœu ternit votre lumière : vous ne pourrez plus dépenser de Ferveur avant votre prochain Long Rest.</p>'
    });
    if (ok) await mark(this.actor, SermentApp.#index(target), 'rompu');
  }

  static async #onCancel(event, target) {
    await cancel(this.actor, SermentApp.#index(target));
  }

  static async #onSpend(event, target) {
    const activity = activityOf(featOf(this.actor), target.dataset.key);
    if (activity) await activity.use({ event });
  }

  static async #onActivity(event, target) {
    const activity = activityOf(featOf(this.actor), target.dataset.key);
    if (activity) await activity.use({ event });
  }

  static async #onWear(event, target) {
    await wear(this.actor, target.dataset.id, true);
  }

  static async #onTakeOff(event, target) {
    await wear(this.actor, target.dataset.id, false);
  }

  /** GM: correct a counter or grant a deed. */
  static async #onCounter(event, target) {
    if (!game.user.isGM) return;
    await count(this.actor, target.dataset.key, Number(target.dataset.delta) || 0);
  }
}

/** Open the Serment vivant window of a paladin. */
function open(actor) {
  const app = [...windows].find(w => w.actor === actor) ?? new SermentApp(actor);
  app.render({ force: true });
  return app;
}

function refresh(actor) {
  if (!actor) return;
  for (const app of windows) if (app.rendered && (app.actor === actor)) app.render();
}

/* -------------------------------------------- */
/*  Hooks                                       */
/* -------------------------------------------- */

// A new draw at the end of each Long Rest; the window opens for the player who rested
Hooks.on('dnd5e.restCompleted', (actor, result, config) => {
  if ((config?.type !== 'long') || !featOf(actor) || !actor.isOwner) return;
  newDay(actor)?.then(() => {
    if (!game.user.isGM) open(actor);
  });
});

// The maximum of Ferveur follows the Proficiency Bonus
Hooks.on('updateItem', (item, changes, options, userId) => {
  if ((item.system?.identifier === FEAT) && item.actor) refresh(item.actor);
  if ((item.type === 'class') && (userId === game.user.id) && (foundry.utils.getProperty(changes, 'system.levels') !== undefined)) {
    const feat = featOf(item.actor);
    if (feat) syncMax(feat);
  }
});
for (const hook of ['createItem', 'deleteItem']) Hooks.on(hook, (item, options, userId) => {
  if (!item.actor) return;
  refresh(item.actor);
  if ((userId === game.user.id) && ['class', 'subclass'].includes(item.type) && featOf(item.actor)) syncMax(featOf(item.actor));
});
for (const hook of ['createActiveEffect', 'deleteActiveEffect']) Hooks.on(hook, effect => {
  if (effect.getFlag(MODULE_ID, TERNIE)) refresh(effect.parent);
});

Hooks.once('ready', () => {
  const module = game.modules.get(MODULE_ID);
  module.api = { ...module.api, serment: { open, count, pronounce, mark, cancel, wear, newDay, ANCIENTS } };
});
