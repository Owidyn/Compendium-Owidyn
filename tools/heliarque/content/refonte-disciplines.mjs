/** Disciplines stellaires of the Héliarque (refonte): Soothing Star and Cruel Sun (reference/heliarque/heliarque-v3-revision.md). */
import { activity, baseItem, change, damagePart, effect, feature, grant, icon, itemUuid } from './helpers.mjs';
import { REFONTE_CLASS, REFONTE_FOLDERS } from './refonte.mjs';

const K = key => `refonte-${key}`;
const S = `@scale.${REFONTE_CLASS}`;
const DF = (n = 1) => `${n}d${S}.fusion.faces`;
const CHA = '@abilities.cha.mod';
const PB = '@prof';
const ORBITALS = `feat:${K('orbitals')}`;
const act = (key, type, name, o = {}) => activity(K(key), type, name, { identifier: REFONTE_CLASS, ...o });

const subFeature = (discipline, folder) => (key, name, level, o = {}) => feature(K(key), name, {
  level, requirements: `Héliarque (refonte) ${level} (${discipline})`, folder, sort: level * 1000 + (o.order ?? 0),
  img: icon(o.icon ?? `refonte-${key}`), ...o
});

/* -------------------------------------------- */
/*  Soothing Star                               */
/* -------------------------------------------- */

const soothing = subFeature('Soothing Star', REFONTE_FOLDERS.soothingFeatures);

const sillage = soothing('sillage-apaisant', 'Sillage apaisant', 3, {
  activities: [
    act('sillage:reconfort', 'heal', 'Réconfort', {
      activation: 'special', condition: 'Une fois par tour, lorsque vous dépensez au moins 1 Orbital pour une aptitude d\'Héliarque',
      range: { value: 15 }, affects: { count: 1, type: 'ally' },
      healing: { formula: `${DF(1)} + ${CHA}`, types: ['temphp'] }
    }),
    act('sillage:elan', 'utility', 'Élan', {
      activation: 'special', condition: 'Une fois par tour, lorsque vous dépensez au moins 1 Orbital pour une aptitude d\'Héliarque',
      range: { value: 15 }, affects: { count: 1, type: 'ally' }
    })
  ],
  description: `
Toutes les étoiles ne brûlent pas pour détruire. Certaines éclairent, guident et maintiennent les autres en vie au milieu de l'obscurité.

Une fois pendant chacun de vos tours, lorsque vous dépensez au moins 1 Orbital pour une aptitude d'Héliarque, choisissez une créature alliée que vous voyez à **15 ft** ou moins de vous. Choisissez un effet.

**Réconfort.** La créature gagne des Temporary Hit Points égaux à **1 Dé de Fusion + votre modificateur de Charisma**.

**Élan.** La créature peut immédiatement se déplacer jusqu'à **10 ft** sans provoquer d'Opportunity Attacks.

À partir du niveau 9, la créature peut aussi se trouver à 15 ft ou moins de l'un de vos Orbitals libres.`
});

const egidePartagee = soothing('egide-partagee', 'Égide partagée', 3, {
  order: 1,
  activities: [act('egide-partagee:use', 'utility', 'Égide partagée', {
    activation: 'reaction', condition: 'Une créature que vous voyez à 30 ft ou moins subit des dégâts',
    consume: [{ target: ORBITALS, value: 1, scale: true }], scaling: { max: `${S}.surcharge` },
    range: { value: 30 }, affects: { count: 1, type: 'creature' },
    roll: { formula: `(@scaling)d${S}.fusion.faces + ${CHA} + ${PB}`, name: 'Réduction des dégâts' }
  })],
  description: 'Lorsqu\'une créature que vous voyez à **30 ft** ou moins de vous subit des dégâts, vous pouvez utiliser Égide orbitale pour réduire ces dégâts à sa place.'
});

const presences = soothing('presences-apaisantes', 'Présences apaisantes', 6, {
  activities: [act('presences:refection', 'heal', 'Réfection stellaire (Main tendue)', {
    img: icon('refonte-refection'), activation: 'bonus', consume: [{ target: ORBITALS, value: 1, scale: true }],
    scaling: { max: `${S}.surcharge` }, range: { value: 60 }, affects: { count: 1, type: 'creature' },
    healing: { formula: `${DF(1)} + ${CHA}`, scale: true }
  })],
  effects: [effect(K('presences:refuge'), 'Refuge', {
    img: icon('refonte-presences-apaisantes'), changes: [change('system.attributes.ac.bonus', '+1')],
    description: 'Créature alliée à 5 ft ou moins d\'un Module stellaire ou d\'un Orbital libre de l\'Héliarque : +1 AC. Ce bonus ne se cumule pas avec lui-même.'
  })],
  description: `
Votre matière stellaire protège ceux qui s'en approchent.

**Refuge.** Une créature alliée située à **5 ft** ou moins de l'un de vos Modules stellaires ou de l'un de vos Orbitals libres gagne **+1 AC**. Ce bonus ne se cumule pas avec lui-même.

**Main tendue.** La portée de Réfection stellaire passe à **60 ft**.`,
  note: 'Utilisez l\'activité de cette aptitude pour Réfection stellaire à 60 ft. L\'effet Refuge (+1 AC) se glisse sur l\'allié protégé et se retire quand il s\'éloigne.'
});

const notYet = soothing('not-yet', 'NOT YET', 10, {
  uses: { max: '1', recovery: [{ period: 'sr', type: 'recoverAll' }] },
  activities: [
    act('not-yet:chute', 'heal', 'Refuser la chute', {
      activation: 'reaction', uses: true, consume: [{ target: ORBITALS, value: 2 }],
      condition: 'Un allié à 30 ft ou moins de vous ou d\'un Orbital libre devrait tomber à 0 Hit Points',
      range: { value: 30 }, affects: { count: 1, type: 'ally' }, healing: { formula: `${DF(2)} + ${CHA}` }
    }),
    act('not-yet:echec', 'utility', 'Refuser l\'échec', {
      activation: 'reaction', uses: true, consume: [{ target: ORBITALS, value: 2 }],
      condition: 'Un allié à 30 ft ou moins de vous ou d\'un Orbital libre échoue à un Saving Throw',
      range: { value: 30 }, affects: { count: 1, type: 'ally' }, roll: { formula: DF(1), name: 'Bonus au nouveau Saving Throw' }
    })
  ],
  description: `
Lorsqu'une créature alliée que vous voyez à **30 ft** ou moins de vous ou de l'un de vos Orbitals libres devrait tomber à 0 Hit Points, ou échoue à un Saving Throw, vous pouvez utiliser votre Reaction et dépenser **2 Orbitals**. Choisissez l'effet approprié.

**Refuser la chute.** La créature tombe à **1 Hit Point** à la place, puis récupère **2 Dés de Fusion + votre modificateur de Charisma Hit Points**.

**Refuser l'échec.** La créature relance immédiatement le Saving Throw et ajoute **1 Dé de Fusion** au nouveau résultat. Elle doit utiliser ce nouveau résultat.

Une fois NOT YET utilisé, vous devez terminer un Short ou Long Rest avant de pouvoir l'utiliser de nouveau.`,
  note: 'Refuser la chute : remettez d\'abord l\'allié à 1 Hit Point, puis appliquez les soins de la carte.'
});

const secondDawn = soothing('second-dawn', 'SECOND DAWN', 14, {
  uses: { max: '1', recovery: [{ period: 'lr', type: 'recoverAll' }] },
  effects: [effect(K('second-dawn:etat'), 'SECOND DAWN', {
    img: icon('refonte-second-dawn'), rounds: 10, expiry: 'turnEnd',
    description: 'Sillage apaisant deux fois pendant chacun de vos tours (une même créature une seule fois par tour).'
  })],
  activities: [
    act('second-dawn:vague', 'heal', 'SECOND DAWN', {
      activation: 'bonus', uses: true, range: { value: 30, special: 'De vous ou de l\'un de vos Orbitals libres' },
      affects: { type: 'ally', choice: true }, healing: { formula: `${DF(4)} + ${CHA}` }
    }),
    act('second-dawn:etat', 'utility', 'SECOND DAWN — Sillage redoublé', {
      activation: 'special', condition: 'Après SECOND DAWN', duration: { value: '1', units: 'minute' },
      affects: { type: 'self' }, effects: [K('second-dawn:etat')]
    })
  ],
  description: `
Par une Bonus Action, votre noyau libère une vague d'énergie apaisante. Choisissez n'importe quel nombre de créatures alliées situées à **30 ft** ou moins de vous ou de l'un de vos Orbitals libres. Chaque cible :
- récupère **4 Dés de Fusion + votre modificateur de Charisma Hit Points** ;
- peut mettre fin à l'une des conditions Charmed, Frightened, Poisoned ou Prone qui l'affectent ;
- peut immédiatement se déplacer jusqu'à la moitié de sa Speed sans provoquer d'Opportunity Attacks.

Pendant 1 minute après l'activation de SECOND DAWN, vous pouvez utiliser **Sillage apaisant deux fois pendant chacun de vos tours**, mais une même créature ne peut en bénéficier qu'une seule fois par tour.

Une fois cette aptitude utilisée, vous devez terminer un Long Rest avant de pouvoir l'utiliser de nouveau.`
});

/* -------------------------------------------- */
/*  Cruel Sun                                   */
/* -------------------------------------------- */

const cruel = subFeature('Cruel Sun', REFONTE_FOLDERS.cruelFeatures);

const radiance = cruel('cruel-radiance', 'Cruel Radiance', 3, {
  activities: [
    act('cruel-radiance:degats', 'damage', 'Cruel Radiance', {
      activation: 'special', condition: 'Une fois par tour, dégâts d\'une aptitude d\'Héliarque payée avec au moins 1 Orbital',
      affects: { count: 1, type: 'creature' }, damage: [damagePart(PB, ['fire', 'force'])]
    }),
    act('cruel-radiance:zenith', 'damage', 'Cruel Radiance (ZENITH)', {
      activation: 'special', condition: 'Pendant ZENITH', level: 14,
      affects: { count: 1, type: 'creature' }, damage: [damagePart(`${DF(1)} + ${PB}`, ['fire', 'force'])]
    })
  ],
  description: `
Une étoile n'a pas besoin de haine pour être cruelle. Elle brûle parce que brûler est sa nature. Elle écrase ce qui s'approche trop près et poursuit sa fusion sans se soucier de ce qui disparaît dans son éclat.

Une fois pendant chacun de vos tours, lorsque vous infligez des dégâts avec une aptitude d'Héliarque pour laquelle vous avez dépensé au moins 1 Orbital, la cible subit des dégâts supplémentaires égaux à votre **Proficiency Bonus**. Ces dégâts sont Fire ou Force, à votre choix.`
});

const cruelSun = cruel('cruel-sun', 'CRUEL SUN', 3, {
  order: 1, icon: 'refonte-cruel-sun-burst',
  uses: { max: '1', recovery: [{ period: 'sr', type: 'recoverAll' }] },
  activities: [act('cruel-sun:use', 'save', 'CRUEL SUN', {
    activation: 'bonus', uses: true, consume: [{ target: ORBITALS, value: 1, scale: true }], scaling: { max: PB },
    save: { ability: ['dex'] }, onSave: 'half', template: { type: 'radius', size: 10, stationary: true },
    affects: { type: 'enemy', choice: true }, damage: [damagePart(DF(1), ['fire', 'force'], true)]
  })],
  description: `
Par une Bonus Action, dépensez jusqu'à un nombre d'Orbitals égal à votre Proficiency Bonus. Ils jaillissent de votre noyau et frappent tout autour de vous.

Chaque créature de votre choix située à **10 ft** ou moins de vous effectue un Dexterity Saving Throw contre votre DD de Fusion. En cas d'échec, elle subit **1 Dé de Fusion de Fire ou Force damage par Orbital dépensé**. En cas de réussite, elle subit la moitié de ces dégâts.

À partir du niveau 5, la zone s'étend aussi à 10 ft autour de chacun de vos Orbitals libres. Une créature n'est affectée qu'une seule fois.

Une fois CRUEL SUN utilisé, vous devez terminer un Short ou Long Rest avant de pouvoir l'utiliser de nouveau.`,
  note: 'Le nombre d\'Orbitals se choisit dans la fenêtre d\'utilisation : un Dé de Fusion par Orbital.'
});

const geometry = cruel('merciless-geometry', 'Merciless Geometry', 6, {
  effects: [effect(K('merciless-geometry:collision'), 'Collision solaire', {
    img: icon('refonte-merciless-geometry'), rounds: 1, expiry: 'turnStart',
    description: 'Ne peut pas effectuer de Reactions jusqu\'au début du prochain tour de l\'Héliarque.'
  })],
  activities: [act('merciless-geometry:collision', 'damage', 'Collision solaire', {
    activation: 'special', condition: 'Une fois par tour : aptitude d\'Héliarque et attaque d\'arme sur la même créature',
    affects: { count: 1, type: 'creature' }, damage: [damagePart(DF(2), ['fire', 'force'])],
    effects: [K('merciless-geometry:collision')]
  })],
  description: `
Une fois pendant chacun de vos tours, lorsqu'une créature subit des dégâts d'une aptitude d'Héliarque alors que vous l'avez déjà touchée avec une arme pendant ce tour, ou l'inverse, provoquez une **Collision solaire**.

La créature subit **2 Dés de Fusion de Fire ou Force damage**, à votre choix, et ne peut pas effectuer de Reactions jusqu'au début de votre prochain tour.`
});

const sunscar = cruel('sunscar', 'Sunscar', 10, {
  activities: [
    act('sunscar:creer', 'utility', 'Sunscar', {
      activation: 'special', condition: 'Lorsque vous dépensez un Orbital pour Lancer orbital',
      template: { type: 'radius', size: 10, stationary: true }, duration: { value: '1', units: 'minute' },
      affects: { type: 'space' }
    }),
    act('sunscar:radiation', 'damage', 'Radiation', {
      activation: 'special', condition: 'Première fois par tour qu\'une créature hostile entre dans la Sunscar ou y commence son tour',
      affects: { count: 1, type: 'enemy' }, damage: [damagePart(DF(2), ['fire', 'force'])]
    })
  ],
  description: `
Lorsque vous dépensez un Orbital pour Lancer orbital, vous pouvez laisser une **Sunscar** centrée sur la cible pendant 1 minute. Une Sunscar est une sphère de **10 ft de rayon**. Vous ne pouvez en posséder qu'une seule à la fois : en créer une nouvelle fait disparaître la précédente.

**Radiation.** La première fois pendant un tour qu'une créature hostile entre dans la Sunscar ou y commence son tour, elle subit **2 Dés de Fusion de Fire ou Force damage**, à votre choix.

**Cendre gravitationnelle.** La Sunscar est Difficult Terrain pour les créatures hostiles.

**Point de combustion.** La Sunscar peut servir de point d'origine à vos aptitudes d'Héliarque, comme l'un de vos Orbitals libres.`,
  note: 'L\'activité Sunscar place le gabarit de 10 ft ; Radiation lance les dégâts quand une créature y entre ou y commence son tour.'
});

const zenith = cruel('zenith', 'ZENITH', 14, {
  uses: { max: '1', recovery: [{ period: 'lr', type: 'recoverAll' }] },
  effects: [effect(K('zenith:etat'), 'ZENITH', {
    img: icon('refonte-zenith'), rounds: 10, expiry: 'turnEnd',
    description: 'Relentless Fusion, Cruel Radiance renforcée (1 Dé de Fusion + Proficiency Bonus) et No Shelter.'
  })],
  activities: [act('zenith:use', 'utility', 'ZENITH', {
    activation: 'special', condition: 'Lorsque vous utilisez CRUEL SUN', uses: true,
    duration: { value: '1', units: 'minute' }, affects: { type: 'self' }, effects: [K('zenith:etat')]
  })],
  description: `
Lorsque vous utilisez CRUEL SUN, vous pouvez déclarer **ZENITH**. CRUEL SUN se résout normalement, puis ZENITH persiste pendant **1 minute**.

**Relentless Fusion.** Une fois pendant chacun de vos tours, après avoir utilisé Impact orbital ou Lancer orbital, vous pouvez effectuer un Lancer orbital sans utiliser votre Action. Vous devez toujours dépenser les Orbitals normalement.

**Cruel Radiance.** Les dégâts supplémentaires de Cruel Radiance deviennent **1 Dé de Fusion + votre Proficiency Bonus**.

**No Shelter.** Les Fire et Force damage de vos aptitudes d'Héliarque ignorent Resistance.

Après avoir utilisé ZENITH, vous devez terminer un **Long Rest** avant de pouvoir le déclarer de nouveau. Vous pouvez toujours utiliser CRUEL SUN normalement après un Short ou Long Rest.`,
  note: 'Pendant ZENITH, utilisez l\'activité Cruel Radiance (ZENITH). No Shelter n\'est pas automatisé : appliquez les dégâts sans Resistance.'
});

/* -------------------------------------------- */
/*  Subclass items                              */
/* -------------------------------------------- */

const subclass = (key, name, folder, features, intro) => baseItem(K(`discipline-${key}`), 'subclass', name, {
  img: icon(`refonte-${key}`), folder, sort: 0,
  description: `${intro}

| Niveau | Aptitudes |
|:---:|:---|
${[3, 6, 10, 14].map(level => `| ${level} | ${features.filter(f => f.system.prerequisites.level === level).map(f => f.name).join(', ')} |`).join('\n')}`,
  system: {
    classIdentifier: REFONTE_CLASS,
    spellcasting: { progression: 'none', ability: '', preparation: { formula: '' } },
    advancement: [3, 6, 10, 14].map(level => grant(`refonte-discipline-${key}:${level}`, level,
      features.filter(f => f.system.prerequisites.level === level).map(f => itemUuid(f.flags['compendium-owidyn'].heliarque.key)),
      'Aptitudes de Discipline'))
  }
});

const SOOTHING = [sillage, egidePartagee, presences, notYet, secondDawn];
const CRUEL = [radiance, cruelSun, geometry, sunscar, zenith];

export const REFONTE_SUBCLASS_FEATURES = [...SOOTHING, ...CRUEL];
export const REFONTE_SUBCLASSES = [
  subclass('soothing-star', 'Soothing Star', REFONTE_FOLDERS.soothing, SOOTHING,
    'Toutes les étoiles ne brûlent pas pour détruire. Certaines éclairent, guident et maintiennent les autres en vie au milieu de l\'obscurité. Les Héliarques de la **Soothing Star** font de leur matière stellaire un refuge pour leurs alliés.'),
  subclass('cruel-sun', 'Cruel Sun', REFONTE_FOLDERS.cruel, CRUEL,
    'Une étoile n\'a pas besoin de haine pour être cruelle. Les Héliarques du **Cruel Sun** laissent leur noyau brûler sans retenue et écrasent ce qui s\'approche trop près.')
];
