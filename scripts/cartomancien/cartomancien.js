import {
  CARTOMANCIEN_SPELLS,
  TAROTS_DESCRIPTION,
  ensureContent,
  ensureTarots,
  getAvailableCartomancienSpellSources,
  importSpellToActor,
  repairClassAdvancements,
  syncActorContent
} from "./content.js";
import { influxLevel, isConsecutiveDraw, cantripCount } from "./rules.js";
import { registerFeatureAutomation } from "./features.js";
import { migrated } from "../owidyn/migration.mjs";

const MODULE_ID = "compendium-owidyn";
const CARD_FACE_IMG = `modules/${MODULE_ID}/assets/cartomancien/tarot-card.svg`;
const CARD_BACK_IMG = `modules/${MODULE_ID}/assets/cartomancien/tarot-back.svg`;
const deckOperations = new Set();
const managers = new Set();

function withActorLock(operation) {
  return async (actor, ...args) => {
    const key = actor.uuid ?? actor.id;
    if (deckOperations.has(key)) return null;
    deckOperations.add(key);
    try { return await operation(actor, ...args); }
    finally {
      deckOperations.delete(key);
      refreshManagers(actor.id);
      refreshTarots(actor).catch(error => console.error(`${MODULE_ID} | Tarots`, error));
    }
  };
}

/**
 * The Tarots feature recalls the state of the deck under its text: the cards left to draw, the hand, and the size of
 * the discard pile (whose cards the Cartomancien can't look at).
 */
async function refreshTarots(actor) {
  if (!actor?.isOwner) return;
  const item = actor.items.find(i => i.type === "feat" && i.system.identifier === "tarots");
  if (!item) return;
  const { deck, hand, discard } = stacksOf(actor);
  const initialized = Boolean(actor.getFlag(MODULE_ID, "cartomancien.initialized"));
  const label = card => {
    const vm = buildCardVM(deck, card);
    return `${vm.name}${vm.spellName ? ` (<em>${vm.spellName}</em>)` : ""}`;
  };
  const byArcana = (a, b) => getArcanaIndex(a) - getArcanaIndex(b);
  let state;
  if (!initialized || !deck) state = "<p><em>Deck pas encore préparé : ouvrez les tarots et synchronisez le deck.</em></p>";
  else {
    const available = [...(deck.availableCards ?? [])].sort(byArcana);
    const held = [...(hand?.cards ?? [])].sort(byArcana);
    const mystery = actor.getFlag(MODULE_ID, "cartomancien.jackpotMystery") ? ["<em>carte mystère</em>"] : [];
    const handLabels = [...held.map(label), ...mystery];
    const discarded = discard?.cards?.size ?? 0;
    state = "<ul>"
      + `<li><strong>Deck (${available.length}/${deck.cards.size}) :</strong> ${available.map(label).join(", ") || "vide"}</li>`
      + `<li><strong>Main (${getHandCount(actor, hand)}/${getPB(actor)}) :</strong> ${handLabels.join(", ") || "vide"}</li>`
      + `<li><strong>Défausse :</strong> ${discarded} carte${discarded > 1 ? "s" : ""}</li>`
      + "</ul>";
  }
  const value = `${TAROTS_DESCRIPTION}<h3>État du deck</h3>${state}`;
  if (item.system.description.value !== value) await item.update({ "system.description.value": value });
}

function refreshManagers(actorId) {
  for (const app of managers) {
    if (app.rendered && app.actor.id === actorId) app.render({ force: false });
  }
}

const ARCANA = [
  { index: 0,  roman: "0",    name: "Le Fou",              unlock: 1,  spellLevel: 1, icon: "dog" },
  { index: 1,  roman: "I",    name: "Le Magicien",         unlock: 1,  spellLevel: 1, icon: "wand-magic-sparkles" },
  { index: 2,  roman: "II",   name: "La Papesse",          unlock: 2,  spellLevel: 1, icon: "book-open" },
  { index: 3,  roman: "III",  name: "L'Impératrice",       unlock: 3,  spellLevel: 1, icon: "crown" },
  { index: 4,  roman: "IV",   name: "L'Empereur",          unlock: 3,  spellLevel: 2, icon: "chess-king" },
  { index: 5,  roman: "V",    name: "Le Hiérophante",      unlock: 3,  spellLevel: 2, icon: "key" },
  { index: 6,  roman: "VI",   name: "L'Amoureux",          unlock: 4,  spellLevel: 2, icon: "heart" },
  { index: 7,  roman: "VII",  name: "Le Chariot",          unlock: 5,  spellLevel: 3, icon: "horse" },
  { index: 8,  roman: "VIII", name: "La Force",            unlock: 5,  spellLevel: 3, icon: "hand-fist" },
  { index: 9,  roman: "IX",   name: "L'Hermite",           unlock: 6,  spellLevel: 3, icon: "lightbulb" },
  { index: 10, roman: "X",    name: "La Roue de Fortune",  unlock: 7,  spellLevel: 4, icon: "dharmachakra" },
  { index: 11, roman: "XI",   name: "La Justice",          unlock: 8,  spellLevel: 4, icon: "scale-balanced" },
  { index: 12, roman: "XII",  name: "Le Pendu",            unlock: 9,  spellLevel: 4, icon: "person-falling" },
  { index: 13, roman: "XIII", name: "La Mort",             unlock: 9,  spellLevel: 5, icon: "skull" },
  { index: 14, roman: "XIV",  name: "Tempérance",          unlock: 10, spellLevel: 5, icon: "glass-water" },
  { index: 15, roman: "XV",   name: "Le Diable",           unlock: 18, spellLevel: 5, icon: "fire-flame-curved" },
  { index: 16, roman: "XVI",  name: "La Tour",             unlock: 11, spellLevel: 6, icon: "chess-rook" },
  { index: 17, roman: "XVII", name: "L'Étoile",            unlock: 19, spellLevel: 6, icon: "star" },
  { index: 18, roman: "XVIII",name: "La Lune",             unlock: 13, spellLevel: 7, icon: "moon" },
  { index: 19, roman: "XIX",  name: "Le Soleil",           unlock: 20, spellLevel: 7, icon: "sun" },
  { index: 20, roman: "XX",   name: "Le Jugement",         unlock: 15, spellLevel: 8, icon: "bullhorn" },
  { index: 21, roman: "XXI",  name: "Le Monde",            unlock: 17, spellLevel: 9, icon: "earth-europe" }
];

const normalize = (value = "") => String(value)
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .trim();

function isCartomancerClass(item) {
  if (item?.type !== "class") return false;
  const id = normalize(item.system?.identifier ?? "");
  const name = normalize(item.name);
  return id === "cartomancien" || id === "cartomancer" || name === "cartomancien" || name === "le cartomancien" || name === "cartomancer" || name === "the cartomancer";
}

function getCartomancerClass(actor) {
  return actor.items.find(isCartomancerClass);
}

function getCartomancerLevel(actor) {
  const cls = getCartomancerClass(actor);
  return Number(cls?.system?.levels ?? 0);
}

function getPB(actor) {
  return Number(actor.system?.attributes?.prof ?? 2);
}

function getHandCount(actor, hand) {
  return (hand?.cards?.size ?? 0) + (actor.getFlag(MODULE_ID, "cartomancien.jackpotMystery") ? 1 : 0);
}

function getCardDef(index) {
  return ARCANA.find(c => c.index === Number(index));
}

/**
 * Spells a card of this level can be bound to: the ones of that level on the character sheet, then the ones of the
 * Cartomancien Spell List found in the compendiums. One entry per spell name, keeping the bound copy; the copies dnd5e
 * keeps of spells cast through an item (`cachedFor`) belong to that item and are left out.
 */
async function getSpellChoices(actor, level, currentUuid = "") {
  const choices = new Map();
  for (const item of actor.items) {
    if (item.type !== "spell" || Number(item.system?.level ?? -1) !== Number(level) || item.flags?.dnd5e?.cachedFor) continue;
    const key = normalize(item.name);
    if (!choices.has(key) || item.uuid === currentUuid) choices.set(key, { name: item.name, uuid: item.uuid, spell: item });
  }
  const { available, missing } = await getAvailableCartomancienSpellSources(level, { actor });
  for (const entry of available) {
    if (!choices.has(normalize(entry.name))) choices.set(normalize(entry.name), entry);
  }
  return {
    choices: [...choices.values()].sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang)),
    missing
  };
}

function cardLabel(def) {
  return `${def.roman} — ${def.name}`;
}

function getArcanaIndex(card) {
  return Number(card?.getFlag?.(MODULE_ID, "cartomancien.arcanaIndex") ?? card?.flags?.[MODULE_ID]?.cartomancien?.arcanaIndex ?? -1);
}

function getSourceCard(deck, cardOrIndex) {
  const index = typeof cardOrIndex === "number" ? cardOrIndex : getArcanaIndex(cardOrIndex);
  return deck?.cards?.find(c => getArcanaIndex(c) === index) ?? null;
}

function spellNameFromUuid(uuid) {
  if (!uuid) return "— aucun sort lié —";
  const doc = fromUuidSync(uuid);
  return doc?.name ?? "— sort introuvable —";
}

async function ensureStacks(actor) {
  let ids = actor.getFlag(MODULE_ID, "cartomancien.stacks") ?? {};
  let deck = ids.deckId ? game.cards.get(ids.deckId) : null;
  let hand = ids.handId ? game.cards.get(ids.handId) : null;
  let discard = ids.discardId ? game.cards.get(ids.discardId) : null;

  const ownership = foundry.utils.deepClone(actor.ownership ?? {});
  ownership.default ??= CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE;

  if (!deck) {
    deck = await Cards.implementation.create({
      name: `${actor.name} — Deck du Cartomancien`,
      type: "deck",
      displayCount: true,
      ownership,
      flags: { [MODULE_ID]: { cartomancien: { actorId: actor.id, role: "deck" } } }
    });
  }
  if (!hand) {
    hand = await Cards.implementation.create({
      name: `${actor.name} — Main du Cartomancien`,
      type: "hand",
      displayCount: true,
      ownership,
      flags: { [MODULE_ID]: { cartomancien: { actorId: actor.id, role: "hand" } } }
    });
  }
  if (!discard) {
    discard = await Cards.implementation.create({
      name: `${actor.name} — Défausse du Cartomancien`,
      type: "pile",
      displayCount: true,
      ownership,
      flags: { [MODULE_ID]: { cartomancien: { actorId: actor.id, role: "discard" } } }
    });
  }

  const nextIds = { deckId: deck.id, handId: hand.id, discardId: discard.id };
  if (JSON.stringify(ids) !== JSON.stringify(nextIds)) await actor.setFlag(MODULE_ID, "cartomancien.stacks", nextIds);
  return { deck, hand, discard };
}

function stacksOf(actor) {
  const ids = actor.getFlag(MODULE_ID, "cartomancien.stacks") ?? {};
  return {
    deck: ids.deckId ? game.cards.get(ids.deckId) : null,
    hand: ids.handId ? game.cards.get(ids.handId) : null,
    discard: ids.discardId ? game.cards.get(ids.discardId) : null
  };
}

async function getStacks(actor) {
  return stacksOf(actor);
}

/* -------------------------------------------- */
/*  Folders of the card stacks                  */
/* -------------------------------------------- */

const isActiveGM = () => game.user.isGM && (!game.users.activeGM || (game.users.activeGM.id === game.user.id));
const folderFlag = folder => folder.getFlag(MODULE_ID, "cartomancien") ?? {};
const actorFolderOf = actorId => game.folders.find(f => (f.type === "Cards") && (folderFlag(f).actorId === actorId)) ?? null;

/** The Cards folder of a Cartomancien, in the folder Cartomancien: made if missing, renamed after the character. */
async function stacksFolder(actor) {
  let folder = actorFolderOf(actor.id);
  if (folder) {
    if (folder.name !== actor.name) await folder.update({ name: actor.name });
    return folder;
  }
  let root = game.folders.find(f => (f.type === "Cards") && folderFlag(f).root);
  root ??= await Folder.implementation.create({
    name: "Cartomancien", type: "Cards", sorting: "a", flags: { [MODULE_ID]: { cartomancien: { root: true } } }
  });
  return Folder.implementation.create({
    name: actor.name, type: "Cards", folder: root.id, sorting: "a", flags: { [MODULE_ID]: { cartomancien: { actorId: actor.id } } }
  });
}

/**
 * Put the deck, hand and discard of a Cartomancien in the folder Cartomancien › <character>. Done by the active GM, one
 * at a time (the three stacks are made together); a stack the GM moved to another folder stays there.
 */
let filing = Promise.resolve();
function fileStacks(actor, stacks) {
  if (!actor || !isActiveGM()) return filing;
  filing = filing.then(async () => {
    const loose = stacks.filter(stack => stack && !stack.folder && game.cards.has(stack.id));
    if (!loose.length) return;
    const folder = await stacksFolder(actor);
    await Cards.implementation.updateDocuments(loose.map(stack => ({ _id: stack.id, folder: folder.id })));
  }).catch(error => console.error(`${MODULE_ID} | rangement des cartes de ${actor.name}`, error));
  return filing;
}

/** Every stack of the Cartomancien in the world, by character (whose stacks are left where they are once filed). */
async function fileAllStacks() {
  const byActor = new Map();
  for (const stack of game.cards) {
    const actor = game.actors.get(stack.getFlag(MODULE_ID, "cartomancien.actorId"));
    if (actor) byActor.set(actor, [...(byActor.get(actor) ?? []), stack]);
  }
  for (const [actor, stacks] of byActor) await fileStacks(actor, stacks);
}

async function syncCardImages(stacks) {
  for (const stack of [stacks.deck, stacks.hand, stacks.discard].filter(Boolean)) {
    for (const card of [...stack.cards]) {
      const source = card.toObject();
      const faces = foundry.utils.deepClone(source.faces ?? []);
      if (faces[0]) faces[0].img = CARD_FACE_IMG;
      const back = { ...(foundry.utils.deepClone(source.back ?? {})), img: CARD_BACK_IMG };
      await card.update({ faces, back }, { render: false });
    }
  }
}

function makeCardData(def, actor) {
  const label = cardLabel(def);
  return {
    name: label,
    type: "base",
    suit: "Arcane majeur",
    value: def.index,
    face: 0,
    drawn: false,
    faces: [{ name: label, img: CARD_FACE_IMG, text: `Sort de niveau ${def.spellLevel}` }],
    back: { name: "Dos du tarot", img: CARD_BACK_IMG },
    description: `<p><strong>${label}</strong></p><p>Cette carte lance le sort qui lui est lié comme un sort de niveau ${def.spellLevel}.</p>`,
    flags: {
      [MODULE_ID]: {
        cartomancien: {
          actorId: actor.id,
          arcanaIndex: def.index,
          spellLevel: def.spellLevel,
          unlockLevel: def.unlock,
          spellUuid: ""
        }
      }
    }
  };
}

/**
 * Bind a spell of the card's exact level to a deck card: a spell of the character sheet, or one of the Cartomancien
 * Spell List from the compendiums, which is then added to the sheet. Returns "none" when no such spell is left for the
 * card (`quiet` skips the warning, for the synchronization to give a single one).
 */
async function chooseSpellForCard(actor, deck, arcanaIndex, { consumeCredit = false, quiet = false } = {}) {
  if (!actor.isOwner) return false;
  const def = getCardDef(arcanaIndex);
  const sourceCard = getSourceCard(deck, arcanaIndex);
  if (!def || !sourceCard) return false;

  const currentUuid = sourceCard.getFlag(MODULE_ID, "cartomancien.spellUuid") ?? "";
  if (consumeCredit && currentUuid && Number(actor.getFlag(MODULE_ID, "cartomancien.replacementCredits") ?? 0) <= 0) {
    ui.notifications.warn("Aucun changement de sort disponible pour ce niveau de Cartomancien.");
    return false;
  }
  // Each card records one preparation slot, not an exclusive spell restriction.
  const preparedElsewhere = new Set(deck.cards.filter(c => c.id !== sourceCard.id)
    .map(c => c.getFlag(MODULE_ID, "cartomancien.spellUuid")).filter(Boolean)
    .map(uuid => fromUuidSync(uuid)?.name).filter(Boolean).map(normalize));
  const { choices, missing } = await getSpellChoices(actor, def.spellLevel, currentUuid);
  const available = choices.filter(choice => !preparedElsewhere.has(normalize(choice.name)));

  if (!available.length) {
    if (!quiet) ui.notifications.warn(`Aucun sort de niveau ${def.spellLevel} n'est disponible, ni sur la fiche, ni dans la Spell List du Cartomancien.`);
    return "none";
  }

  const options = available.map(s => {
    const selected = s.uuid === currentUuid ? "selected" : "";
    const origin = s.spell ? "sur la fiche" : "Spell List";
    return `<option value="${s.uuid}" ${selected}>${foundry.utils.escapeHTML(`${s.name} — ${origin}`)}</option>`;
  }).join("");
  const missingNote = missing.length
    ? `<p class="hint"><strong>${missing.length}</strong> sort(s) de ce niveau de la Spell List ne sont disponibles dans aucun compendium activé.</p>`
    : "";

  const result = await foundry.applications.api.DialogV2.input({
    classes: ["cartomancien-dialog"], window: { title: `${cardLabel(def)} — choisir le sort` },
    content: `
      <div class="form-group">
        <label>Sort de niveau ${def.spellLevel}</label>
        <select name="spellUuid">${options}</select>
      </div>
      <p>La carte reçoit un sort de son niveau : un sort déjà sur la fiche du personnage, ou un sort de la <strong>Spell List du Cartomancien</strong>, qui est alors ajouté à la fiche.</p>
      ${missingNote}`,
    ok: { label: "Lier ce sort" },
    rejectClose: false,
    modal: true
  });

  const choice = available.find(s => s.uuid === result?.spellUuid);
  if (!choice) return false;

  const changing = consumeCredit && currentUuid && currentUuid !== choice.uuid;
  const credits = Number(actor.getFlag(MODULE_ID, "cartomancien.replacementCredits") ?? 0);
  if (changing && credits <= 0) {
    ui.notifications.warn("Aucun changement de sort disponible pour ce niveau de Cartomancien.");
    return false;
  }
  const spell = choice.spell ?? await importSpellToActor(actor, choice.uuid);
  if (!spell) {
    ui.notifications.error(`Impossible d'ajouter ${choice.name} à la fiche du personnage.`);
    return false;
  }
  if (changing) await actor.setFlag(MODULE_ID, "cartomancien.replacementCredits", credits - 1);

  await sourceCard.setFlag(MODULE_ID, "cartomancien.spellUuid", spell.uuid);
  ui.notifications.info(`${cardLabel(def)} est maintenant liée à ${spell.name}.`);
  return true;
}

/** Bring the deck in line with the class level; `quiet` skips the summary notice (the reset gives its own). */
async function synchronize(actor, { promptAssignments = true, quiet = false } = {}) {
  if (!actor.isOwner) return ui.notifications.warn("Vous devez contrôler ce personnage pour synchroniser son deck.");
  const level = getCartomancerLevel(actor);
  if (!level) {
    ui.notifications.warn("Classe Cartomancien introuvable sur cette fiche.");
    return null;
  }

  const firstSetup = !actor.getFlag(MODULE_ID, "cartomancien.initialized");
  const previousLevel = Number(actor.getFlag(MODULE_ID, "cartomancien.lastSyncedLevel") ?? level);
  const stacks = await ensureStacks(actor);
  await syncActorContent(actor);
  await syncCardImages(stacks);
  const eligible = ARCANA.filter(c => c.unlock <= level);
  // Keep a reversible copy of premature cards from 0.2.1 or level reductions.
  const archived = foundry.utils.deepClone(actor.getFlag(MODULE_ID, "cartomancien.archivedCards") ?? {});
  const retired = [...stacks.deck.cards].filter(card => getCardDef(getArcanaIndex(card))?.unlock > level);
  for (const source of retired) archived[getArcanaIndex(source)] = source.toObject();
  if (retired.length) {
    await actor.setFlag(MODULE_ID, "cartomancien.archivedCards", archived);
    for (const source of retired) {
      const copy = [...stacks.hand.cards, ...stacks.discard.cards].find(c => getArcanaIndex(c) === getArcanaIndex(source));
      if (copy) await copy.recall();
    }
    await stacks.deck.deleteEmbeddedDocuments("Card", retired.map(card => card.id));
  }
  const existing = new Set(stacks.deck.cards.map(getArcanaIndex));
  const missing = eligible.filter(c => !existing.has(c.index));

  let created = [];
  if (missing.length) {
    created = await stacks.deck.createEmbeddedDocuments("Card", missing.map(def => {
      const data = makeCardData(def, actor);
      const saved = archived[def.index]?.flags?.[MODULE_ID]?.cartomancien?.spellUuid;
      if (saved) data.flags[MODULE_ID].cartomancien.spellUuid = saved;
      return data;
    }));
  }

  let credits = Number(actor.getFlag(MODULE_ID, "cartomancien.replacementCredits") ?? 0);
  if (!firstSetup && level > previousLevel) credits += level - previousLevel;

  await actor.update({
    [`flags.${MODULE_ID}.cartomancien.initialized`]: true,
    [`flags.${MODULE_ID}.cartomancien.lastSyncedLevel`]: level,
    [`flags.${MODULE_ID}.cartomancien.replacementCredits`]: credits
  });

  if (promptAssignments) {
    // Spell levels of the cards left unbound because no spell of their level is left to give them
    const unbound = new Set();
    for (const card of [...stacks.deck.cards].filter(c => !c.getFlag(MODULE_ID, "cartomancien.spellUuid"))) {
      const index = getArcanaIndex(card);
      const result = await chooseSpellForCard(actor, stacks.deck, index, { consumeCredit: false, quiet: true });
      if (result === "none") unbound.add(getCardDef(index).spellLevel);
    }
    if (unbound.size) ui.notifications.warn(`Cartes sans sort : aucun sort de niveau ${[...unbound].sort((a, b) => a - b).join(", ")} n'est disponible, ni sur la fiche, ni dans la Spell List du Cartomancien. Ajoutez-en à la fiche, puis liez-les depuis le gestionnaire.`);
  }

  if (firstSetup && stacks.hand.cards.size === 0) {
    await stacks.deck.shuffle();
    const n = Math.min(getPB(actor), stacks.deck.availableCards.length);
    if (n > 0) await stacks.deck.deal([stacks.hand], n, { chatNotification: false });
  }

  if (quiet) return stacks;
  if (missing.length) ui.notifications.info(`${missing.length} nouvelle(s) carte(s) ajoutée(s) au deck.`);
  else ui.notifications.info("Deck déjà synchronisé avec le niveau du Cartomancien.");
  return stacks;
}

const syncActor = withActorLock(synchronize);

/**
 * Return every card to the deck, cancel the pending hand operations and deal a new starting hand. Spell bindings and
 * replacement credits are kept, so a reset can't bypass the one change of spell per level; only a GM can also unbind
 * every card.
 */
const resetDeck = withActorLock(async function (actor) {
  if (!actor.isOwner) return null;
  const { deck, hand, discard } = await getStacks(actor);
  if (!deck || !hand || !discard) return ui.notifications.warn("Initialisez d'abord le deck du Cartomancien.");
  const unbindOption = game.user.isGM
    ? `<label class="cartomancien-option"><input type="checkbox" name="unbind"> Délier aussi tous les sorts des cartes (MJ)</label>`
    : "";
  const choice = await foundry.applications.api.DialogV2.wait({
    classes: ["cartomancien-dialog"], window: { title: "Réinitialiser le deck" },
    content: `<p>Les cartes de la main et de la défausse reviennent dans le deck, qui est mélangé, puis une nouvelle main de ${getPB(actor)} carte(s) est piochée. Les opérations de main en attente sont annulées.</p><p>Les sorts liés aux cartes et les changements de sort disponibles sont conservés.</p>${unbindOption}`,
    buttons: [
      { action: "reset", label: "Réinitialiser", default: true,
        callback: (event, button) => ({ unbind: button.form?.elements?.unbind?.checked === true }) },
      { action: "cancel", label: "Annuler", callback: () => null }
    ],
    rejectClose: false,
    modal: true
  });
  if (!choice) return null;
  const unbind = game.user.isGM && choice.unbind === true;

  await deck.recall({ chatNotification: false });
  // Whatever stayed in the hand or the discard pile doesn't come from this deck
  for (const stack of [hand, discard]) {
    const leftovers = [...stack.cards].map(card => card.id);
    if (leftovers.length) await stack.deleteEmbeddedDocuments("Card", leftovers);
  }
  // One card per Arcana, keeping a bound one when a card was duplicated
  const kept = new Map();
  const duplicates = [];
  for (const card of [...deck.cards].sort((a, b) => Number(Boolean(b.getFlag(MODULE_ID, "cartomancien.spellUuid"))) - Number(Boolean(a.getFlag(MODULE_ID, "cartomancien.spellUuid"))))) {
    if (kept.has(getArcanaIndex(card))) duplicates.push(card.id);
    else kept.set(getArcanaIndex(card), card);
  }
  if (duplicates.length) await deck.deleteEmbeddedDocuments("Card", duplicates);
  for (const card of kept.values()) {
    if (card.getFlag(MODULE_ID, "cartomancien.coupEclat")) await card.unsetFlag(MODULE_ID, "cartomancien.coupEclat");
    if (unbind && card.getFlag(MODULE_ID, "cartomancien.spellUuid")) await card.setFlag(MODULE_ID, "cartomancien.spellUuid", "");
  }
  for (const key of ["redrawPending", "restPending", "lastCombatDraw", ...(unbind ? ["archivedCards"] : [])]) {
    if (actor.getFlag(MODULE_ID, `cartomancien.${key}`) !== undefined) await actor.unsetFlag(MODULE_ID, `cartomancien.${key}`);
  }

  await synchronize(actor, { promptAssignments: true, quiet: true });
  await deck.shuffle({ chatNotification: false });
  const n = Math.min(getPB(actor), deck.availableCards.length);
  if (n > 0) await deck.deal([hand], n, { chatNotification: false });
  ui.notifications.info(`Deck réinitialisé : toutes les cartes sont revenues dans le deck et ${n} carte(s) ont été piochées.`);
  return true;
});

/**
 * Spells of the Cartomancien on the sheet: bound to a deck card, added by its automation (cantrips, Mage Hand, Jackpot,
 * former bindings) or granted by the class, except the ones belonging to another class of the character.
 */
function getCartomancienSpells(actor, deck) {
  const bound = new Set([...(deck?.cards ?? [])].map(card => card.getFlag(MODULE_ID, "cartomancien.spellUuid")).filter(Boolean));
  const own = new Set(["class:cartomancien", "subclass:deck-du-parieur"]);
  const others = new Set(actor.items.filter(item => ["class", "subclass"].includes(item.type))
    .map(item => `${item.type}:${item.system?.identifier}`).filter(source => !own.has(source)));
  return actor.items.filter(item => {
    if (item.type !== "spell") return false;
    const source = item.system?.sourceItem ?? "";
    if (others.has(source)) return false;
    return bound.has(item.uuid) || own.has(source)
      || Boolean(item.getFlag(MODULE_ID, "cartomancien.importedForCartomancien") || item.getFlag(MODULE_ID, "cartomancien.cantrip"));
  });
}

/**
 * After the Cartomancien class is removed from a character: delete its deck, hand and discard pile, the effects left by
 * its features and its flags, then offer to delete its spells. The piles are deleted by the user who removed the class
 * when they own them, otherwise by the active GM; the rest by the user who removed the class.
 */
async function removeCartomancien(actor, userId, { deck, hand, discard }, spells) {
  const piles = [hand, discard, deck].filter(Boolean);
  const remover = game.users.get(userId);
  const authority = piles.every(pile => pile.testUserPermission(remover, "OWNER")) ? remover : game.users.activeGM;
  if (piles.length && authority?.id === game.user.id) {
    for (const pile of piles) await pile.delete();
  }
  if (userId !== game.user.id) return;
  if (piles.length && !authority) ui.notifications.warn("Le deck du Cartomancien n'a pas pu être supprimé : un MJ doit supprimer ses trois piles dans l'onglet Cartes.");

  const markers = ["suiteFavorable", "range60", "mageHand"];
  const effects = actor.effects.filter(effect => markers.some(marker => effect.getFlag(MODULE_ID, `cartomancien.${marker}`)));
  if (effects.length) await actor.deleteEmbeddedDocuments("ActiveEffect", effects.map(effect => effect.id));
  if (actor.getFlag(MODULE_ID, "cartomancien") !== undefined) await actor.unsetFlag(MODULE_ID, "cartomancien");
  if (piles.length) ui.notifications.info("Classe Cartomancien retirée : son deck, sa main et sa défausse sont supprimés.");

  const remaining = spells.filter(spell => actor.items.has(spell.id));
  if (!remaining.length) return;
  const confirmed = await foundry.applications.api.DialogV2.confirm({
    classes: ["cartomancien-dialog"], window: { title: "Sorts du Cartomancien" },
    content: `<p>Supprimer aussi de la fiche les ${remaining.length} sort(s) du Cartomancien ?</p><ul>${remaining.map(spell => `<li>${foundry.utils.escapeHTML(spell.name)}</li>`).join("")}</ul><p>Les sorts d'une autre classe du personnage ne sont pas concernés.</p>`,
    rejectClose: false,
    modal: true
  });
  if (confirmed === true) await actor.deleteEmbeddedDocuments("Item", remaining.map(spell => spell.id));
}

const drawOne = withActorLock(async function (actor) {
  if (!actor.isOwner) return false;
  if (actor.getFlag(MODULE_ID, "cartomancien.redrawPending")) return ui.notifications.warn("Remettez d'abord les trois cartes de Recomposer la main.");
  const { deck, hand } = await getStacks(actor);
  if (!deck || !hand) return ui.notifications.warn("Initialisez d'abord le deck du Cartomancien.");
  const pb = getPB(actor);
  if (getHandCount(actor, hand) >= pb) return ui.notifications.warn(`Votre main contient déjà ${getHandCount(actor, hand)} carte(s), soit au moins votre bonus de maîtrise (${pb}).`);
  if (!deck.availableCards.length) return ui.notifications.warn("Aucune carte disponible dans le deck.");

  if (game.combat?.started) {
    if (game.combat.combatant?.actor?.id !== actor.id) {
      ui.notifications.warn("La pioche gratuite n'est possible que pendant votre tour.");
      return false;
    }
    const turnKey = `${game.combat.id}:${game.combat.round}:${game.combat.turn}`;
    const last = actor.getFlag(MODULE_ID, "cartomancien.lastCombatDraw");
    if (last === turnKey) return ui.notifications.warn("Vous avez déjà utilisé votre pioche gratuite pendant ce tour.");
  }

  await deck.deal([hand], 1, { chatNotification: false });
  if (game.combat?.started) await actor.setFlag(MODULE_ID, "cartomancien.lastCombatDraw", `${game.combat.id}:${game.combat.round}:${game.combat.turn}`);
  ui.notifications.info("1 carte piochée.");
  return true;
});

const castFromCard = withActorLock(async function (actor, handCardId, { spellLevel: forcedLevel } = {}) {
  if (!actor.isOwner) return null;
  if (actor.getFlag(MODULE_ID, "cartomancien.redrawPending")) return ui.notifications.warn("Remettez d'abord les trois cartes de Recomposer la main.");
  const { deck, hand, discard } = await getStacks(actor);
  if (!deck || !hand || !discard) return ui.notifications.warn("Deck du Cartomancien incomplet.");
  const handCard = hand.cards.get(handCardId);
  if (!handCard) return ui.notifications.warn("Carte introuvable dans la main.");
  const index = getArcanaIndex(handCard);
  const def = getCardDef(index);
  const sourceCard = getSourceCard(deck, index);
  if (!def) return null;
  const divine = def.index === 21 && getCartomancerLevel(actor) >= 20;
  const prepared = await getPreparedSpells(actor, deck);
  const choices = prepared.filter(spell => divine || Number(spell.system.level) === def.spellLevel);
  if (!choices.length) return ui.notifications.warn("Prépare d'abord un sort de ce niveau dans le gestionnaire.");
  let spell = choices.find(s => s.uuid === sourceCard?.getFlag(MODULE_ID, "cartomancien.spellUuid")) ?? choices[0];
  if (choices.length > 1) {
    const result = await foundry.applications.api.DialogV2.input({
      classes: ["cartomancien-dialog"], window: { title: `${cardLabel(def)} — sort préparé` },
      content: `<div class="form-group"><label>Sort</label><select name="spellUuid">${choices.map(s => `<option value="${s.uuid}" ${s.uuid === spell.uuid ? "selected" : ""}>${foundry.utils.escapeHTML(s.name)}</option>`).join("")}</select></div>`,
      ok: { label: "Choisir" }, rejectClose: false, modal: true
    });
    spell = choices.find(s => s.uuid === result?.spellUuid);
    if (!spell) return null;
  }
  const baseLevel = Number(spell.system.level);
  let castLevel = forcedLevel ?? ((divine || handCard.getFlag(MODULE_ID, "cartomancien.coupEclat")) ? 9 : baseLevel);
  if (!forcedLevel && castLevel !== 9 && influxLevel(getCartomancerLevel(actor), baseLevel) > baseLevel) {
    const choice = await foundry.applications.api.DialogV2.wait({
      classes: ["cartomancien-dialog"], window: { title: "Pouvoir d'influx" },
      content: `<p>Lancer ${foundry.utils.escapeHTML(spell.name)} au niveau ${influxLevel(getCartomancerLevel(actor), baseLevel)} ?</p>`,
      buttons: [
        { action: "influx", label: "Avec influx", default: true, callback: () => influxLevel(getCartomancerLevel(actor), baseLevel) },
        { action: "normal", label: "Niveau normal", callback: () => baseLevel },
        { action: "cancel", label: "Annuler", callback: () => null }
      ], rejectClose: false, modal: true
    });
    if (!Number.isInteger(choice)) return null;
    castLevel = choice;
  }
  // Fixed scaling avoids a multiclass slot overriding the card's level.
  const castItem = spell.clone({ "flags.dnd5e.spellLevel": { value: castLevel, base: baseLevel }, "system.ability": "int" }, { keepId: true });
  const activities = [...castItem.system.activities.values()].filter(a => typeof a.use === "function" && !a.isRider);
  let activity = activities[0];
  if (activities.length > 1) {
    const choice = await foundry.applications.api.DialogV2.input({
      classes: ["cartomancien-dialog"], window: { title: "Choisir l'activité du sort" },
      content: `<select name="activityId">${activities.map(a => `<option value="${a.id}">${foundry.utils.escapeHTML(a.name)}</option>`).join("")}</select>`,
      ok: { label: "Lancer" }, rejectClose: false, modal: true
    });
    activity = activities.find(a => a.id === choice?.activityId);
  }
  if (!activity) return null;

  let result;
  try {
    result = await activity.use({ consume: { spellSlot: false }, spell: { slot: castLevel }, scaling: castLevel - baseLevel }, {}, {});
  } catch (err) {
    console.error(`${MODULE_ID} | erreur de lancement`, err);
    ui.notifications.error(`Impossible de lancer ${spell.name}. Voir la console F12.`);
    return;
  }

  if (!result) return null;
  if (handCard.getFlag(MODULE_ID, "cartomancien.coupEclat")) await handCard.unsetFlag(MODULE_ID, "cartomancien.coupEclat");
  await handCard.pass(discard, { updateData: { face: 0 } });
  ui.notifications.info(`${cardLabel(def)} a été défaussée après avoir lancé ${spell.name}.`);
  return result;
});

async function getPreparedSpells(actor, deck) {
  const uuids = new Set([...deck.cards].map(c => c.getFlag(MODULE_ID, "cartomancien.spellUuid")).filter(Boolean));
  const spells = [];
  for (const uuid of uuids) {
    const spell = await fromUuid(uuid);
    if (spell?.type === "spell" && spell.parent?.id === actor.id) spells.push(spell);
  }
  return spells;
}

async function learnCantrips(actor) {
  if (!actor.isOwner) return;
  const limit = cantripCount(getCartomancerLevel(actor));
  const known = actor.items.filter(item => item.type === "spell" && Number(item.system.level) === 0
    && (item.getFlag(MODULE_ID, "cartomancien.cantrip") || item.system.classIdentifier === "cartomancien"));
  const remaining = Math.max(0, limit - known.length);
  if (!remaining) return ui.notifications.info(`Les ${limit} sorts mineurs de la classe sont déjà choisis.`);
  const { available } = await getAvailableCartomancienSpellSources(0, { actor });
  const choices = available.filter(entry => !known.some(item => normalize(item.name) === normalize(entry.name)));
  if (!choices.length) return ui.notifications.warn("Aucun sort mineur de la liste n'est disponible. Active son compendium ou ajoute son Spell Item.");
  const result = await foundry.applications.api.DialogV2.wait({
    classes: ["cartomancien-dialog"], window: { title: "Sorts mineurs du Cartomancien" },
    content: `<p>Choisissez jusqu'à ${remaining} sort(s) mineur(s). Mage Hand offert par le Parieur est appris séparément.</p><div class="cartomancien-picks">${choices.map(entry => `<label class="cartomancien-pick"><input type="checkbox" name="cantrip" value="${entry.uuid}"><i class="fa-solid fa-wand-sparkles"></i><span>${foundry.utils.escapeHTML(entry.name)}</span></label>`).join("")}</div>`,
    buttons: [{ action: "learn", label: "Apprendre", default: true,
      callback: (event, button) => [...button.form.querySelectorAll('input[name="cantrip"]:checked')].map(el => el.value) }],
    rejectClose: false, modal: true
  });
  if (!Array.isArray(result) || !result.length) return;
  if (result.length > remaining) return ui.notifications.warn(`Vous pouvez encore apprendre ${remaining} sort(s) mineur(s).`);
  for (const uuid of new Set(result)) {
    if (!choices.some(entry => entry.uuid === uuid)) continue;
    const spell = await importSpellToActor(actor, uuid);
    if (spell) await spell.update({ [`flags.${MODULE_ID}.cartomancien.cantrip`]: true, "system.ability": "int", "system.prepared": 2 });
  }
  ui.notifications.info("Sorts mineurs ajoutés à la fiche.");
}

const longRest = withActorLock(async function (actor) {
  if (!actor.isOwner) return null;
  const { deck, hand, discard } = await getStacks(actor);
  if (!deck || !hand || !discard) return ui.notifications.warn("Initialisez d'abord le deck du Cartomancien.");
  await actor.update({ [`flags.${MODULE_ID}.cartomancien.jackpotMystery`]: false, [`flags.${MODULE_ID}.cartomancien.restPending`]: true });
  await actor.unsetFlag(MODULE_ID, "cartomancien.redrawPending");
  for (const stack of [deck, hand, discard]) {
    for (const card of stack.cards) {
      if (card.getFlag(MODULE_ID, "cartomancien.coupEclat")) await card.unsetFlag(MODULE_ID, "cartomancien.coupEclat");
    }
  }

  const handCards = [...hand.cards];
  let discardIds = [];
  if (handCards.length) {
    const content = `<p>Choisissez les cartes de votre main à défausser avant le mélange.</p>` + handCards.map(c => {
      const def = getCardDef(getArcanaIndex(c));
      return `<label class="cartomancien-pick"><input type="checkbox" name="discard" value="${c.id}"><i class="fa-solid fa-${def.icon}"></i><span>${foundry.utils.escapeHTML(cardLabel(def))}</span></label>`;
    }).join("");
    const choice = await foundry.applications.api.DialogV2.wait({
      classes: ["cartomancien-dialog"], window: { title: "Long Rest — Main magique" },
      content,
      buttons: [
        {
          action: "continue",
          label: "Continuer",
          default: true,
          callback: (event, button) => [...button.form.querySelectorAll('input[name="discard"]:checked')].map(el => el.value)
        },
        { action: "cancel", label: "Annuler", callback: () => null }
      ],
      rejectClose: false,
      modal: true
    });
    if (!Array.isArray(choice)) return null;
    discardIds = Array.isArray(choice) ? choice : [];
  }

  for (const id of discardIds) {
    const card = hand.cards.get(id);
    if (card) await card.pass(discard, { updateData: { face: 0 } });
  }

  for (const card of [...discard.cards]) await card.recall();
  await deck.shuffle();

  const n = Math.min(getPB(actor), deck.availableCards.length);
  const previousHand = new Set(hand.cards.map(c => c.id));
  if (n > 0) await deck.deal([hand], n, { chatNotification: false });
  const drawn = [...hand.cards].filter(c => !previousHand.has(c.id));
  const world = getSourceCard(deck, 21);
  if (getCartomancerLevel(actor) >= 20 && world && !world.drawn && drawn.length) {
    const choice = await foundry.applications.api.DialogV2.input({
      classes: ["cartomancien-dialog"], window: { title: "Carte divine" },
      content: `<p>Remplacer une carte que vous venez de piocher par XXI — Le Monde ?</p><select name="cardId"><option value="">Garder le tirage</option>${drawn.map(c => `<option value="${c.id}">${foundry.utils.escapeHTML(c.name)}</option>`).join("")}</select>`,
      ok: { label: "Valider" }, rejectClose: false, modal: true
    });
    const replaced = drawn.find(c => c.id === choice?.cardId);
    if (replaced) {
      await replaced.recall();
      await world.pass(hand, { updateData: { face: 0 } });
    }
  }
  await updateSuite(actor, hand);
  const jackpot = actor.items.find(i => i.system?.identifier === "hit-the-jackpot");
  if (jackpot) {
    const mystery = await foundry.applications.api.DialogV2.confirm({
      classes: ["cartomancien-dialog"], window: { title: "HIT THE JACKPOT — Carte Mystère" },
      content: "<p>Faire apparaître la Carte Mystère de ce repos long dans votre main ? Elle disparaît au prochain repos long.</p>",
      rejectClose: false, modal: true
    });
    await actor.setFlag(MODULE_ID, "cartomancien.jackpotMystery", mystery === true);
  }
  await actor.unsetFlag(MODULE_ID, "cartomancien.lastCombatDraw");
  await actor.unsetFlag(MODULE_ID, "cartomancien.restPending");
  ui.notifications.info(`Long Rest : défausse récupérée, deck mélangé, ${n} carte(s) piochée(s).`);
  return true;
});

async function updateSuite(actor, hand) {
  const feature = actor.items.find(i => i.system?.identifier === "la-ou-tombent-les-cartes");
  if (!feature) return;
  const previous = [...actor.effects].filter(e => e.getFlag(MODULE_ID, "cartomancien.suiteFavorable") ||
    (e.origin === feature.uuid && e.name === "Suite favorable"));
  if (previous.length) await actor.deleteEmbeddedDocuments("ActiveEffect", previous.map(e => e.id));
  if (!isConsecutiveDraw([...hand.cards].map(getArcanaIndex))) return;
  const source = [...feature.effects].find(e => e.name === "Suite favorable");
  if (!source) return;
  const effect = source.toObject();
  delete effect._id;
  effect.origin = feature.uuid;
  effect.transfer = false;
  effect.start = ActiveEffect.implementation.getEffectStart();
  effect.flags ??= {};
  effect.flags[MODULE_ID] = { ...effect.flags[MODULE_ID], cartomancien: { ...effect.flags[MODULE_ID]?.cartomancien, suiteFavorable: true } };
  await actor.createEmbeddedDocuments("ActiveEffect", [effect]);
  ui.notifications.info("Suite favorable : bonus de 1d4 et avantages conditionnels actifs pendant 24 heures.");
}

function buildCardVM(deck, card) {
  const index = getArcanaIndex(card);
  const def = getCardDef(index);
  const source = getSourceCard(deck, index) ?? card;
  const spellUuid = source?.getFlag(MODULE_ID, "cartomancien.spellUuid") ?? "";
  return {
    id: card.id,
    index,
    name: def ? cardLabel(def) : card.name,
    roman: def?.roman ?? "?",
    title: def?.name ?? card.name,
    icon: def?.icon ?? "star",
    spellLevel: def?.spellLevel ?? "?",
    spellName: spellNameFromUuid(spellUuid),
    hasSpell: Boolean(spellUuid) || [...deck.cards].some(c => getCardDef(getArcanaIndex(c))?.spellLevel === def?.spellLevel && c.getFlag(MODULE_ID, "cartomancien.spellUuid")),
    coupEclat: card.getFlag(MODULE_ID, "cartomancien.coupEclat") === true,
    drawn: Boolean(source?.drawn)
  };
}

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

class CartomancienManager extends HandlebarsApplicationMixin(ApplicationV2) {
  constructor(actor, options = {}) {
    super(options);
    this.actor = actor;
    managers.add(this);
  }

  async close(options) {
    managers.delete(this);
    return super.close(options);
  }

  static DEFAULT_OPTIONS = {
    id: "cartomancien-manager",
    classes: ["cartomancien-manager"],
    tag: "div",
    window: {
      frame: true,
      positioned: true,
      title: "Cartomancien — Deck de Tarot",
      icon: "fa-solid fa-clone"
    },
    position: { width: 980, height: "auto" },
    actions: {
      sync: CartomancienManager.onSync,
      reset: CartomancienManager.onReset,
      draw: CartomancienManager.onDraw,
      longRest: CartomancienManager.onLongRest,
      assign: CartomancienManager.onAssign,
      cast: CartomancienManager.onCast,
      cantrips: CartomancienManager.onCantrips,
      jackpot: CartomancienManager.onJackpot,
      resumeJackpot: CartomancienManager.onResumeJackpot,
      resumeRedraw: CartomancienManager.onResumeRedraw,
      resumeRest: CartomancienManager.onResumeRest
    }
  };

  static PARTS = {
    main: { template: `modules/${MODULE_ID}/templates/cartomancien/manager.hbs` }
  };

  async _prepareContext(options = {}) {
    const context = await super._prepareContext(options);
    const level = getCartomancerLevel(this.actor);
    const pb = getPB(this.actor);
    const initialized = Boolean(this.actor.getFlag(MODULE_ID, "cartomancien.initialized"));
    const { deck, hand, discard } = await getStacks(this.actor);
    const deckCards = deck ? [...deck.cards].sort((a,b) => getArcanaIndex(a) - getArcanaIndex(b)).map(c => buildCardVM(deck, c)) : [];
    const handCards = hand ? [...hand.cards].map(c => buildCardVM(deck, c)) : [];
    const discardCards = discard ? [...discard.cards].map(c => buildCardVM(deck, c)) : [];
    return foundry.utils.mergeObject(context, {
      actorName: this.actor.name,
      level,
      pb,
      initialized,
      replacementCredits: Number(this.actor.getFlag(MODULE_ID, "cartomancien.replacementCredits") ?? 0),
      deckCards,
      handCards,
      discardCards,
      deckTotal: deckCards.length,
      deckAvailable: deck?.availableCards?.length ?? 0,
      handCount: getHandCount(this.actor, hand),
      mysteryCard: this.actor.getFlag(MODULE_ID, "cartomancien.jackpotMystery") === true,
      jackpotStreak: Number(this.actor.getFlag(MODULE_ID, "cartomancien.jackpotStreak") ?? 0),
      jackpotPending: this.actor.getFlag(MODULE_ID, "cartomancien.jackpotPending")?.length ?? 0,
      redrawPending: Boolean(this.actor.getFlag(MODULE_ID, "cartomancien.redrawPending")),
      restPending: Boolean(this.actor.getFlag(MODULE_ID, "cartomancien.restPending")),
      discardCount: discardCards.length,
      // Empty places of the hand, and a pile of card backs for the discard (at most three are drawn).
      emptySlots: Array.from({ length: Math.max(0, pb - getHandCount(this.actor, hand)) }),
      discardPile: Array.from({ length: Math.min(3, discardCards.length) }),
      canDraw: initialized && getHandCount(this.actor, hand) < pb && (deck?.availableCards?.length ?? 0) > 0
    });
  }

  static async onSync(event, target) {
    await syncActor(this.actor, { promptAssignments: true });
    await this.render({ force: true });
  }

  static async onReset(event, target) {
    await resetDeck(this.actor);
    await this.render({ force: true });
  }

  static async onDraw(event, target) {
    await drawOne(this.actor);
    await this.render({ force: true });
  }

  static async onLongRest(event, target) {
    await this.actor.longRest();
    await this.render({ force: true });
  }

  static async onAssign(event, target) {
    const index = Number(target.dataset.arcana);
    const { deck } = await getStacks(this.actor);
    if (!deck) return;
    const uuid = getSourceCard(deck, index)?.getFlag(MODULE_ID, "cartomancien.spellUuid");
    // A card whose spell has left the sheet is bound again without spending a change of spell
    const hasSpell = Boolean(uuid) && fromUuidSync(uuid)?.parent?.id === this.actor.id;
    await chooseSpellForCard(this.actor, deck, index, { consumeCredit: hasSpell });
    await this.render({ force: true });
  }

  static async onCast(event, target) {
    await castFromCard(this.actor, target.dataset.cardId);
    await this.render({ force: true });
  }

  static async onCantrips() { await learnCantrips(this.actor); }
  static async onResumeJackpot() { await featureAutomation.resolveJackpot(this.actor); await this.render({ force: true }); }
  static async onResumeRedraw() { await featureAutomation.finishRedraw(this.actor); await this.render({ force: true }); }
  static async onResumeRest() { await longRest(this.actor); }
  static async onJackpot() {
    const item = this.actor.items.find(i => i.system?.identifier === "hit-the-jackpot");
    await item?.system.activities.find(a => a.id.startsWith("PariActJackpot01"))?.use();
  }
}

function openManager(actor) {
  if (!actor) return ui.notifications.warn("Aucun personnage sélectionné.");
  if (!getCartomancerLevel(actor)) return ui.notifications.warn("Ce personnage n'a pas la classe Cartomancien.");
  new CartomancienManager(actor).render({ force: true });
  refreshTarots(actor).catch(error => console.error(`${MODULE_ID} | Tarots`, error));
}

const featureAutomation = registerFeatureAutomation({
  getStacks, getCardDef, getArcanaIndex, getSourceCard, getPB, getHandCount,
  getCartomancerLevel, drawOne, castFromCard, longRest,
  importSpellToActor, getAvailableCartomancienSpellSources, refreshManagers
});

Hooks.on("dnd5e.preUseActivity", activity => {
  if (!activity.item?.getFlag(MODULE_ID, "cartomancien.contentKey")) return;
  if (["CrtmActTarots001", "CrtmActTouch0001", "CrtmActInflux001", "CrtmActDivine001"].some(id => activity.id === id || activity.id === id.padEnd(16, "0"))) {
    openManager(activity.actor ?? activity.item.parent);
    return false;
  }
});

// The rest hook runs on the client performing the native D&D5e rest.
Hooks.on("dnd5e.restCompleted", (actor, result, config) => {
  if (config?.type !== "long" || !actor.isOwner || !getCartomancerLevel(actor)
      || !actor.getFlag(MODULE_ID, "cartomancien.initialized")) return;
  longRest(actor).catch(error => {
    console.error(`${MODULE_ID} | repos long`, error);
    ui.notifications.error("Le repos est terminé, mais la main n'a pas pu être renouvelée. Ouvrez le gestionnaire.");
  });
});

Hooks.on("dnd5e.preUseActivity", (activity, usage) => {
  const actor = activity.actor ?? activity.item?.parent;
  if (activity.item?.type !== "spell" || !actor?.isOwner || !getCartomancerLevel(actor)
      || activity.range?.units !== "touch") return;
  const rangeEffect = [...actor.effects].find(effect => {
    if (effect.disabled || !effect.getFlag(MODULE_ID, "cartomancien.range60")) return false;
    const turn = effect.getFlag(MODULE_ID, "cartomancien.turnKey");
    if (turn) return game.combat?.started && turn === `${game.combat.id}:${game.combat.round}:${game.combat.turn}`;
    return Number(effect.getFlag(MODULE_ID, "cartomancien.expiresAt") ?? 0) > game.time.worldTime;
  });
  const range = rangeEffect ? 60 : getCartomancerLevel(actor) >= 2 ? 30 : 0;
  if (!range) return;
  activity.updateSource({ range: { value: String(range), units: "ft", override: true } });
  if (rangeEffect) usage.cartomancienRangeEffect = rangeEffect.id;
});

Hooks.on("dnd5e.postUseActivity", (activity, usage) => {
  const actor = activity.actor ?? activity.item?.parent;
  if (usage?.cartomancienRangeEffect && actor?.isOwner && actor.effects.has(usage.cartomancienRangeEffect)) {
    actor.deleteEmbeddedDocuments("ActiveEffect", [usage.cartomancienRangeEffect]).catch(console.error);
  }
});

Hooks.once("ready", async () => {
  const module = game.modules.get(MODULE_ID);
  module.api = { ...module.api, cartomancien: {
    ARCANA,
    CARTOMANCIEN_SPELLS,
    openManager,
    syncActor,
    resetDeck,
    drawOne,
    longRest,
    castFromCard,
    chooseSpellForCard,
    syncActorContent,
    learnCantrips,
    ...featureAutomation,
    rebuildCompendiums: () => ensureContent({ force: true, notify: true })
  } };

  if (game.user.isGM && (!game.users.activeGM || game.users.activeGM.id === game.user.id)) {
    try {
      await migrated;
      await ensureContent({ notify: true });
      // The Cartomanciens made before the Tarots feature (content 0.4.0) get it, with the state of their deck
      // and, from content 0.4.1, lose the duplicate ASIs of the old 15-character ids
      for (const actor of game.actors.filter(a => getCartomancerLevel(a))) {
        await repairClassAdvancements(actor);
        await ensureTarots(actor);
        await refreshTarots(actor);
      }
      await fileAllStacks();
    } catch (err) {
      console.error(`${MODULE_ID} | erreur d'installation des compendiums`, err);
      ui.notifications.error("Cartomancien : impossible de créer les compendiums. Voir la console F12.");
    }
  }
  console.log(`${MODULE_ID} | prêt`);
});

Hooks.on("getHeaderControlsApplicationV2", (app, controls) => {
  const actor = app.actor ?? (app.document?.documentName === "Actor" ? app.document : null);
  if (!actor || !getCartomancerLevel(actor)) return;
  controls.unshift({
    icon: "fa-solid fa-clone",
    label: "Cartomancien",
    action: "cartomancien-deck-open",
    onClick: () => openManager(actor)
  });
});

Hooks.on("getApplicationV1HeaderButtons", (app, buttons) => {
  const actor = app.actor ?? app.object;
  if (!actor || actor.documentName !== "Actor" || !getCartomancerLevel(actor)) return;
  buttons.unshift({
    label: "Cartomancien",
    class: "cartomancien-deck-open",
    icon: "fas fa-cards",
    onclick: () => openManager(actor)
  });
});

// The stacks go to the character's folder as soon as they are made, whoever makes them
Hooks.on("createCards", cards => {
  const actorId = cards.getFlag(MODULE_ID, "cartomancien.actorId");
  if (actorId) fileStacks(game.actors.get(actorId), [cards]);
});

// The character's folder follows its name, and goes when its last stack goes
Hooks.on("updateActor", (actor, changes) => {
  if (!("name" in changes) || !isActiveGM()) return;
  const folder = actorFolderOf(actor.id);
  if (folder && (folder.name !== actor.name)) folder.update({ name: actor.name });
});
const emptied = new Set();
Hooks.on("deleteCards", cards => {
  const folder = cards.folder;
  if (!isActiveGM() || !folder || !folderFlag(folder).actorId || emptied.has(folder.id)) return;
  const empty = !game.cards.some(stack => stack.folder?.id === folder.id) && !game.folders.some(f => f.folder?.id === folder.id);
  if (!empty) return;
  // The three stacks may go in one batch: the folder is deleted once
  emptied.add(folder.id);
  folder.delete().catch(() => null).finally(() => emptied.delete(folder.id));
});

// Removing the class removes its deck. The piles and spells are read now, before the cleanup updates reach this client.
Hooks.on("deleteItem", (item, options, userId) => {
  const actor = item.parent;
  if (actor?.documentName !== "Actor" || !isCartomancerClass(item) || getCartomancerClass(actor)) return;
  const stacks = stacksOf(actor);
  const spells = userId === game.user.id ? getCartomancienSpells(actor, stacks.deck) : [];
  for (const app of [...managers]) if (app.actor === actor) app.close();
  removeCartomancien(actor, userId, stacks, spells).catch(error => {
    console.error(`${MODULE_ID} | retrait du Cartomancien`, error);
    if (userId === game.user.id) ui.notifications.error("Cartomancien : le deck n'a pas pu être supprimé. Voir la console F12.");
  });
});

Hooks.on("updateItem", async (item, changes, options, userId) => {
  if (item.type !== "class" || !item.parent || !getCartomancerClass(item.parent)) return;
  if (userId !== game.user.id) return;
  if (!foundry.utils.hasProperty(changes, "system.levels")) return;
  const actor = item.parent;
  if (!actor.getFlag(MODULE_ID, "cartomancien.initialized")) return;
  ui.notifications.info("Niveau de Cartomancien modifié : ouvrez le gestionnaire et cliquez sur Synchroniser pour ajouter les nouvelles cartes et obtenir votre changement de sort.");
});
