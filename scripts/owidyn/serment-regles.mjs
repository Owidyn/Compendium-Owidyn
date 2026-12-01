/**
 * Serment vivant (general feat, paladins) — the rules, without Foundry (tested by tests/owidyn/serment.test.mjs).
 * - Vows: at each Long Rest, 4 vows are drawn at random from the oath's list; the paladin pronounces 1 of them
 *   (2 from paladin level 5, 3 from level 11). The player marks a vow kept or broken, the GM can cancel it.
 *   A kept vow gives 1 Ferveur (minor) or 2 (major); a broken one tarnishes the light (no Ferveur spent) until the
 *   next Long Rest.
 * - Ferveur: the feat's uses, kept from day to day (no recovery), 2 × Proficiency Bonus at most (+2 with Parole donnée).
 * - Deeds: counters (vows kept, Lay on Hands healing, allies raised from 0 Hit Points, Undead and Fiends slain,
 *   creatures restrained by Nature's Wrath, deeds granted by the GM) unlock titles; 1 title worn (2 from paladin
 *   level 11), changed after a Long Rest until the day's vows are pronounced.
 * - The Oath of the Ancients has its own vows, spends and titles; the other oaths use the common vows (Code du paladin).
 */
export const FEAT = 'serment-vivant';
export const FLAG = 'serment';
export const CARD = 'sermentVoeu';
export const TERNIE = 'sermentTernie';
export const ANCIENTS = 'oath-of-the-ancients';
export const TIRAGE = 4;

export const PRINCIPES = {
  raviver: { nom: 'Raviver la lumière', icone: 'fa-solid fa-hand-holding-heart' },
  abriter: { nom: 'Abriter la lumière', icone: 'fa-solid fa-tree' },
  preserver: { nom: 'Préserver sa lumière', icone: 'fa-solid fa-music' },
  etre: { nom: 'Être la lumière', icone: 'fa-solid fa-sun' },
  code: { nom: 'Code du paladin', icone: 'fa-solid fa-shield-halved' }
};

const voeu = (id, serment, principe, majeur, texte) => ({ id, serment, principe, majeur, texte });
export const VOEUX = [
  voeu('bonte', 'ancients', 'raviver', false, 'Accomplir un acte de bonté désintéressé envers un inconnu.'),
  voeu('clemence', 'ancients', 'raviver', true, 'Épargner un ennemi qui se rend ou implore votre pitié.'),
  voeu('soin-etranger', 'ancients', 'raviver', false, 'Soigner ou réconforter une créature blessée qui n\'est pas de votre groupe.'),
  voeu('sanctuaire', 'ancients', 'abriter', true, 'Désigner un innocent ou un lieu naturel et le protéger de tout mal jusqu\'à votre prochain Long Rest.'),
  voeu('sans-gachis', 'ancients', 'abriter', false, 'Ne tuer aucune plante ni aucune bête sans nécessité.'),
  voeu('renouveau', 'ancients', 'abriter', false, 'Faire repousser, soigner ou restaurer quelque chose de vivant : un arbre, un champ, un animal.'),
  voeu('joie', 'ancients', 'preserver', false, 'Partager un moment de joie avec d\'autres : un chant, un conte, un repas en commun.'),
  voeu('beaute', 'ancients', 'preserver', false, 'Créer ou offrir quelque chose de beau : une fleur, une mélodie, un ouvrage.'),
  voeu('compagnon', 'ancients', 'preserver', true, 'Ne laisser aucun compagnon sombrer dans le désespoir ou la colère.'),
  voeu('premier', 'ancients', 'etre', true, 'Affronter le premier la menace la plus grande.'),
  voeu('espoir', 'ancients', 'etre', false, 'Redonner espoir à quelqu\'un qui l\'a perdu.'),
  voeu('jamais-seul', 'ancients', 'etre', true, 'Ne jamais abandonner un allié tombé à 0 Hit Points.'),
  voeu('promesse', 'commun', 'code', false, 'Tenir une promesse faite aujourd\'hui, même à vos dépens.'),
  voeu('verite', 'commun', 'code', false, 'Ne prononcer aucun mensonge jusqu\'à votre prochain Long Rest.'),
  voeu('protecteur', 'commun', 'code', true, 'Protéger un innocent menacé, quel qu\'en soit le prix.'),
  voeu('secours', 'commun', 'code', false, 'Soigner un blessé qui vous demande de l\'aide.'),
  voeu('desinteresse', 'commun', 'code', false, 'Refuser toute récompense pour un service rendu.'),
  voeu('bouclier', 'commun', 'code', true, 'Recevoir à la place d\'un allié un coup qui lui était destiné.'),
  voeu('premier-rang', 'commun', 'code', true, 'Affronter le premier la menace la plus grande.'),
  voeu('fidele', 'commun', 'code', true, 'Ne jamais abandonner un allié tombé à 0 Hit Points.')
];
const VOEU = new Map(VOEUX.map(v => [v.id, v]));
export const voeuDe = id => VOEU.get(id) ?? null;

/** Spends of Ferveur: each one is an activity of the feat that consumes its cost in uses. */
const depense = (id, nom, cout, serment, texte) => ({ id, nom, cout, serment, texte });
export const DEPENSES = [
  depense('chatiment', 'Châtiment fervent', 2, null, 'Quand vous touchez une créature avec Divine Smite, elle subit 1d8 dégâts radiants supplémentaires.'),
  depense('mains', 'Mains bénies', 2, null, 'Quand vous rendez des Hit Points avec Lay on Hands, la créature en récupère 1d8 de plus.'),
  depense('aura', 'Aura rayonnante', 3, null, 'Par une Bonus Action, le rayon de votre Aura of Protection augmente de 10 ft jusqu\'à la fin de votre prochain tour.'),
  depense('foi', 'Foi renouvelée', 5, null, 'Par une Bonus Action, vous récupérez une utilisation dépensée de votre Channel Divinity.'),
  depense('ronces', 'Ronces de l\'aube', 2, 'ancients', 'Quand vous touchez une créature avec Divine Smite, des ronces spectrales l\'enserrent : elle doit réussir un Strength saving throw contre votre spell save DC, sinon sa Speed tombe à 0 jusqu\'au début de votre prochain tour.'),
  depense('joie', 'Joie tenace', 2, 'ancients', 'Par une Reaction, quand une créature de votre choix dans votre Aura of Protection rate un saving throw contre l\'état Charmed ou Frightened, elle relance le dé et doit utiliser le nouveau résultat.'),
  depense('abri', 'Abri de lumière', 4, 'ancients', 'Par une Reaction, quand une créature de votre choix dans votre Aura of Protection subit des dégâts, elle a Resistance à tous les dégâts jusqu\'à la fin du tour.')
];
export const depenseDe = id => DEPENSES.find(d => d.id === id) ?? null;

/** Titles: a counter reaching its threshold unlocks the title; `activite` is the feat's activity the title enables. */
const titre = (id, nom, compteur, seuil, serment, condition, bonus, activite = null) => ({ id, nom, compteur, seuil, serment, condition, bonus, activite });
export const TITRES = [
  titre('parole', 'Parole donnée', 'voeux', 20, null, 'vœux tenus', 'Votre Ferveur maximum augmente de 2.'),
  titre('secourable', 'Main secourable', 'soins', 200, null, 'Hit Points rendus avec Lay on Hands', 'Chaque fois que vous rendez des Hit Points avec Lay on Hands, la créature en récupère un nombre supplémentaire égal à votre Proficiency Bonus.'),
  titre('rempart', 'Rempart des vivants', 'releves', 10, null, 'alliés relevés de 0 Hit Points', 'Une fois par Long Rest, quand un allié dans votre Aura of Protection tombe à 0 Hit Points, vous pouvez le ramener à 1 Hit Point (aucune action requise).', 'rempart'),
  titre('fleau', 'Fléau du crépuscule', 'fleau', 25, 'ancients', 'Undead ou Fiends abattus', 'Vos jets de dégâts contre des Undead ou des Fiends infligent 2 dégâts radiants supplémentaires.'),
  titre('ronce', 'Cœur de ronce', 'ronce', 20, 'ancients', 'créatures Restrained par votre Nature\'s Wrath', 'Une créature Restrained par votre Nature\'s Wrath subit 1d6 dégâts perforants au début de chacun de ses tours.'),
  titre('anciens', 'Lumière des Anciens', 'faits', 5, 'ancients', 'hauts faits accordés par le MJ', 'Une fois par Long Rest, vous pouvez utiliser Nature\'s Wrath sans dépenser de Channel Divinity.', 'anciens')
];
export const titreDe = id => TITRES.find(t => t.id === id) ?? null;
export const COMPTEURS = ['voeux', 'soins', 'releves', 'fleau', 'ronce', 'faits'];

/** Which list of vows, spends and titles an oath uses. */
export const sermentDe = identifier => (identifier === ANCIENTS ? 'ancients' : 'commun');
/** Whether something tied to an oath (`null` = every oath) is open to this paladin. */
export const ouvert = (element, serment) => !element?.serment || (element.serment === serment);

export const nombreVoeux = niveau => ((niveau >= 11) ? 3 : (niveau >= 5) ? 2 : 1);
export const titresPortables = niveau => ((niveau >= 11) ? 2 : 1);
export const ferveurMax = (prof, titres = []) => (2 * (Number(prof) || 0)) + (titres.includes('parole') ? 2 : 0);
export const formuleMax = (titres = []) => (titres.includes('parole') ? '@prof * 2 + 2' : '@prof * 2');
export const gain = id => (voeuDe(id)?.majeur ? 2 : 1);

/** `n` distinct vows of the oath's list, at random. */
export function tirer(serment, n = TIRAGE, rng = Math.random) {
  const pool = VOEUX.filter(v => v.serment === serment).map(v => v.id);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, n);
}

/** A new day: 4 vows drawn, none pronounced yet, titles free to change. */
export const nouveauJour = (serment, { rng = Math.random, id = null } = {}) => ({
  id: id ?? Math.floor(rng() * 1e9).toString(36), tirage: tirer(serment, TIRAGE, rng), voeux: null
});

/** The state of a new feat (no Ferveur, the first draw made). */
export function etatInitial(serment, { max = 0, rng = Math.random } = {}) {
  return {
    jour: nouveauJour(serment, { rng }),
    compteurs: Object.fromEntries(COMPTEURS.map(k => [k, 0])),
    titres: [],
    annonces: [],
    libre: true,
    max
  };
}

/** Whether the light is tarnished: a vow of the day was broken. */
export const ternie = etat => !!etat?.jour?.voeux?.some(v => v.etat === 'rompu');

/** Pronounce the day's vows: `{ ok, reason, etat }`. */
export function prononcer(etat, ids, niveau) {
  const jour = etat?.jour;
  if (!jour) return { ok: false, reason: 'Aucun tirage pour aujourd\'hui : il faut un Long Rest.' };
  if (jour.voeux) return { ok: false, reason: 'Vos vœux du jour sont déjà prononcés.' };
  const choix = [...new Set(ids)];
  const max = nombreVoeux(niveau);
  if (!choix.length) return { ok: false, reason: 'Choisissez au moins un vœu.' };
  if (choix.length > max) return { ok: false, reason: `Vous ne pouvez prononcer que ${max} vœu${max > 1 ? 'x' : ''} aujourd'hui.` };
  if (choix.some(id => !jour.tirage.includes(id))) return { ok: false, reason: 'Ce vœu ne fait pas partie du tirage du jour.' };
  return { ok: true, reason: '', etat: { ...etat, libre: false, jour: { ...jour, voeux: choix.map(id => ({ id, etat: 'attente', gain: 0 })) } } };
}

/**
 * Mark a pronounced vow kept or broken. `room` is the Ferveur the paladin can still gain (max − current).
 * Returns `{ ok, reason, etat, ferveur }`, `ferveur` the Ferveur gained.
 */
export function marquer(etat, index, statut, room = Infinity) {
  const v = etat?.jour?.voeux?.[index];
  if (!v) return { ok: false, reason: 'Vœu introuvable.' };
  if (v.etat !== 'attente') return { ok: false, reason: 'Ce vœu est déjà résolu.' };
  if (!['tenu', 'rompu'].includes(statut)) return { ok: false, reason: 'État inconnu.' };
  const ferveur = (statut === 'tenu') ? Math.max(0, Math.min(gain(v.id), room)) : 0;
  const voeux = etat.jour.voeux.map((w, i) => (i === index ? { ...w, etat: statut, gain: ferveur } : w));
  const compteurs = { ...etat.compteurs, voeux: (etat.compteurs?.voeux ?? 0) + (statut === 'tenu' ? 1 : 0) };
  return { ok: true, reason: '', ferveur, etat: { ...etat, compteurs, jour: { ...etat.jour, voeux } } };
}

/** The GM cancels a resolved vow: it is pending again. Returns `{ ok, reason, etat, ferveur }`, `ferveur` to take back. */
export function annuler(etat, index) {
  const v = etat?.jour?.voeux?.[index];
  if (!v || (v.etat === 'attente')) return { ok: false, reason: 'Ce vœu n\'est pas résolu.' };
  const ferveur = (v.etat === 'tenu') ? v.gain : 0;
  const voeux = etat.jour.voeux.map((w, i) => (i === index ? { ...w, etat: 'attente', gain: 0 } : w));
  const compteurs = { ...etat.compteurs, voeux: Math.max(0, (etat.compteurs?.voeux ?? 0) - (v.etat === 'tenu' ? 1 : 0)) };
  return { ok: true, reason: '', ferveur, etat: { ...etat, compteurs, jour: { ...etat.jour, voeux } } };
}

/** Titles of the paladin with their progress. */
export function titresDe(etat, serment) {
  return TITRES.filter(t => ouvert(t, serment)).map(t => {
    const valeur = etat?.compteurs?.[t.compteur] ?? 0;
    return { ...t, valeur, debloque: valeur >= t.seuil, porte: !!etat?.titres?.includes(t.id) };
  });
}

/** Wear or take off a title: `{ ok, reason, etat }`. */
export function porter(etat, id, porte, { serment, niveau }) {
  const t = titreDe(id);
  if (!t || !ouvert(t, serment)) return { ok: false, reason: 'Ce titre n\'est pas ouvert à votre serment.' };
  if (!etat.libre) return { ok: false, reason: 'Vous changerez de titre après votre prochain Long Rest, avant de prononcer vos vœux.' };
  const titres = (etat.titres ?? []).filter(x => x !== id);
  if (porte) {
    if ((etat.compteurs?.[t.compteur] ?? 0) < t.seuil) return { ok: false, reason: `${t.nom} n'est pas encore débloqué.` };
    const max = titresPortables(niveau);
    if (titres.length >= max) return { ok: false, reason: `Vous ne pouvez porter que ${max} titre${max > 1 ? 's' : ''}.` };
    titres.push(id);
  }
  return { ok: true, reason: '', etat: { ...etat, titres } };
}

/** The titles worn that the paladin can still use (a lost oath or level keeps them in the list, unused). */
export const titresActifs = (etat, serment) => (etat?.titres ?? []).filter(id => ouvert(titreDe(id), serment));
