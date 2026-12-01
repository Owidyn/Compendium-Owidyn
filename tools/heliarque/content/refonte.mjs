/**
 * Héliarque (refonte): the class of the Homebrewery brew Fyjwh5_kMeJ5 (reference/heliarque/heliarque-v3-revision.md),
 * kept beside the Forms version. Native dnd5e only: uses, activities, scaling, summons, enchantments and effects.
 * Keys are prefixed with "refonte-" so that nothing collides with the Forms version, whose runtime scripts look items
 * up by identifier.
 */
import {
  MODULE_ID, activity, actorUuid, asi, baseItem, change, damagePart, effect, feature, grant, html, icon, id, itemUuid,
  scale, trait
} from './helpers.mjs';

export const REFONTE_CLASS = 'heliarque-refonte';
const NAME = 'Héliarque (refonte)';
const K = key => `refonte-${key}`;
const S = `@scale.${REFONTE_CLASS}`;
/** n Dés de Fusion, written "nd…" so that Surcharge can add one die per extra Orbital. */
const DF = (n = 1) => `${n}d${S}.fusion.faces`;
const CHA = '@abilities.cha.mod';
const PB = '@prof';
const ORBITALS = `feat:${K('orbitals')}`;

export const REFONTE_FOLDERS = {
  class: id('folder:refonte'), features: id('folder:refonte-features'), impregnations: id('folder:refonte-impregnations'),
  soothing: id('folder:refonte-soothing'), soothingFeatures: id('folder:refonte-soothing-features'),
  cruel: id('folder:refonte-cruel'), cruelFeatures: id('folder:refonte-cruel-features')
};

/** Common options of the activities of this class. */
const act = (key, type, name, o = {}) => activity(K(key), type, name, { identifier: REFONTE_CLASS, ...o });
/** Spend Orbitals: `scale` adds one per Surcharge (or Assemblage) step. */
const orbitals = (value = 1, scaleUp = false) => [{ target: ORBITALS, value, scale: scaleUp }];
/** Surcharge: up to 1 + PB Orbitals from level 2 (the scale value is 1 at level 1, so no scaling is offered). */
const SURCHARGE = { max: `${S}.surcharge` };

const classFeature = (key, name, level, o = {}) => feature(K(key), name, {
  level, requirements: `${NAME} ${level}`, folder: REFONTE_FOLDERS.features, sort: level * 1000 + (o.order ?? 0),
  img: icon(o.icon ?? key), ...o
});

/* -------------------------------------------- */
/*  Level 1                                     */
/* -------------------------------------------- */

const weaponMastery = classFeature('weapon-mastery', 'Weapon Mastery', 1, {
  icon: 'refonte-weapon-mastery',
  description: `
Vous pouvez utiliser la Mastery Property de **deux types d'armes** de votre choix avec lesquels vous avez Proficiency.

Lorsque vous terminez un Long Rest, vous pouvez remplacer l'un de ces choix par un autre type d'arme avec lequel vous avez Proficiency.`,
  note: 'Les deux types d\'armes se choisissent avec l\'avancement de la classe. Pour en changer après un Long Rest, modifiez les maîtrises dans l\'onglet des traits de la fiche.'
});

const orbitalFeature = classFeature('orbitals', 'Orbitals', 1, {
  icon: 'refonte-orbitals',
  uses: {
    max: `max(1, @classes.${REFONTE_CLASS}.levels + ${CHA})`,
    recovery: [
      { period: 'lr', type: 'recoverAll' },
      { period: 'sr', type: 'formula', formula: PB },
      // Masse critique (17) and Fusion parfaite (20): the scale values are 0 before those levels.
      { period: 'turnStart', type: 'formula', formula: `${S}.masse` },
      { period: 'initiative', type: 'formula', formula: `${S}.parfaite` }
    ]
  },
  activities: [
    act('orbitals:refection', 'heal', 'Réfection stellaire', {
      img: icon('refonte-refection'), activation: 'bonus', consume: orbitals(1, true), scaling: SURCHARGE,
      range: { value: 30 }, affects: { count: 1, type: 'creature' },
      healing: { formula: `${DF(1)} + ${CHA}`, scale: true }
    }),
    act('orbitals:impact', 'damage', 'Impact orbital', {
      img: icon('refonte-impact'), activation: 'special', consume: orbitals(1, true), scaling: SURCHARGE,
      condition: 'Une fois par tour, lorsque vous touchez une créature avec un Melee Attack Roll',
      affects: { count: 1, type: 'creature' }, damage: [damagePart(DF(1), ['force'], true)]
    }),
    act('orbitals:liberer', 'utility', 'Libérer un Orbital engagé', {
      img: icon('refonte-liberer'), activation: 'special', condition: 'Sans Action, pendant votre tour',
      consume: [{ target: ORBITALS, value: -1 }], affects: { type: 'self' }
    }),
    act('orbitals:maintenir', 'utility', 'Maintenir les engagements', {
      img: icon('refonte-engager'), activation: 'special', condition: 'Après un repos, pour chaque Orbital encore engagé',
      consume: orbitals(1, true), scaling: { max: `@classes.${REFONTE_CLASS}.levels + 5` }, affects: { type: 'self' }
    })
  ],
  description: `
Vous apprenez à condenser la matière produite par votre noyau sous la forme de minuscules corps célestes appelés **Orbitals**.

Votre nombre maximum d'Orbitals est égal à **votre niveau d'Héliarque + votre modificateur de Charisma**, avec un minimum de 1. Lorsque vous gagnez cette aptitude, vous manifestez immédiatement votre nombre maximum d'Orbitals.

Lorsque vous terminez un **Short Rest**, vous récupérez un nombre d'Orbitals dépensés égal à votre Proficiency Bonus. Lorsque vous terminez un **Long Rest**, vous récupérez tous vos Orbitals dépensés. Vous ne pouvez jamais dépasser votre maximum.

Vos Orbitals libres gravitent dans votre espace, votre **espace orbital**, tant qu'une aptitude ne les en éloigne pas.

#### États d'un Orbital
- **Libre.** L'Orbital peut être déplacé, engagé ou dépensé.
- **Engagé.** L'Orbital maintient une création, une Imprégnation ou une autre manifestation persistante. Il compte toujours dans votre maximum, mais ne peut pas être dépensé par une autre aptitude.
- **Dépensé.** L'Orbital a été dissipé et doit être récupéré avant de pouvoir être utilisé de nouveau.

Vous pouvez mettre volontairement fin à un effet maintenu par un Orbital engagé **sans Action pendant votre tour**. L'Orbital redevient alors libre. Si une création entretenue par un Orbital est détruite, l'Orbital correspondant devient dépensé.

#### Fusion
**DD de Fusion** = 8 + votre modificateur de Charisma + votre Proficiency Bonus.
**Modificateur d'attaque de Fusion** = votre modificateur de Charisma + votre Proficiency Bonus.
Votre **Dé de Fusion** est indiqué dans la table de l'Héliarque.

#### Réfection stellaire
Par une Bonus Action, choisissez vous-même ou une créature que vous voyez à **30 ft** ou moins et dépensez **1 Orbital**. Vous forcez la matière constituant le corps de la cible à se recomposer. La cible récupère **1 Dé de Fusion + votre modificateur de Charisma Hit Points**.

**Surcharge.** Pour chaque Orbital supplémentaire dépensé, ajoutez **1 Dé de Fusion** aux Hit Points récupérés.

#### Impact orbital
Une fois pendant chacun de vos tours, lorsque vous touchez une créature avec un **Melee Attack Roll**, vous pouvez immédiatement dépenser **1 Orbital**. La cible subit **1 Dé de Fusion de Force damage** supplémentaire. Aucune Action n'est requise.

**Surcharge.** Pour chaque Orbital supplémentaire dépensé, ajoutez **1 Dé de Fusion** aux dégâts.`,
  note: `Le compteur de cette aptitude affiche vos Orbitals **libres**. Engager un Orbital (Façonnage stellaire, Imprégnation, Modelage) le retire du compteur ; l'activité **Libérer un Orbital engagé** l'y remet.

Un repos ne sait pas quels Orbitals sont engagés : il les récupère tous. Après un repos, utilisez **Maintenir les engagements** pour retirer du compteur les Orbitals qui maintiennent encore une création.

La Surcharge se règle dans la fenêtre d'utilisation, à partir du niveau 2 : chaque Orbital supplémentaire ajoute un Dé de Fusion. Masse critique (niveau 17) et Fusion parfaite (niveau 20) sont réglées sur ce compteur et s'appliquent seules en combat.`
});

const faconnage = classFeature('faconnage-stellaire', 'Façonnage stellaire', 1, {
  icon: 'refonte-faconnage', order: 2,
  activities: [act('faconnage:module', 'summon', 'Créer un Module', {
    img: icon('refonte-module'), activation: 'action', consume: orbitals(1, true), scaling: { max: `${S}.assemblage` },
    range: { value: 5 }, duration: { units: 'spec', special: 'Tant que l\'Orbital reste engagé' },
    affects: { count: 1, type: 'space' }, bonuses: { hp: `5 * ${PB}` },
    profiles: [{
      _id: id('profile:refonte-module'), name: 'Module stellaire', uuid: actorUuid(K('module')), count: '@scaling', cr: '',
      types: [], level: { min: null, max: null }
    }]
  })],
  description: `
Vous pouvez transformer un Orbital en matière stellaire stable. Par une **Action**, engagez 1 Orbital libre. Vous créez un **Module stellaire** dans un espace que vous voyez à 5 ft ou moins de vous. Choisissez sa forme.

**Objet.** Vous créez un objet non magique de taille Medium ou inférieure. Il peut notamment reproduire une arme, un Shield, un outil, un récipient, un objet d'Adventuring Gear ou une pièce mécanique simple. Si vous reproduisez un équipement existant, il utilise les statistiques normales de cet équipement. Créer un outil ne vous accorde pas Proficiency avec cet outil.

**Surface.** Vous créez une surface rigide mesurant jusqu'à **5 ft × 5 ft** et jusqu'à **1 inch d'épaisseur** : une plaque, un panneau, une marche ou une structure similaire.

**Filament.** Vous créez jusqu'à **20 ft** de corde, câble, chaîne ou filament similaire.

**Mécanisme.** Vous créez un assemblage mécanique simple tenant entièrement dans un cube de 5 ft. Il peut contenir plusieurs composants seulement si ceux-ci forment ensemble un **objet fonctionnel unique** : charnières, axes, poulies, ressorts simples, engrenages ou attaches.

#### Limites du Façonnage
Un Module ne peut pas être un bloc massif remplissant un cube de 5 ft. La matière stellaire produite ne peut pas infliger de dégâts simplement grâce à son poids, sa chute ou son apparition. Une création ne peut apparaître dans l'espace occupé par une créature ou un objet.

Façonnage stellaire ne peut pas créer :
- une créature ;
- un Magic Item ;
- une armure (un Shield reste possible) ;
- de la nourriture ou une boisson ;
- une substance consommable ;
- une monnaie, une gemme ou un matériau précieux ;
- un composant matériel possédant un coût indiqué.

Une création possède **0 GP de valeur marchande**.

#### Solidité d'un Module
Un Module possède **AC 18** et des Hit Points égaux à **5 + cinq fois votre Proficiency Bonus**. Il est immunisé aux Poison et Psychic damage. Un Module utilisé comme structure peut supporter jusqu'à **500 × votre Proficiency Bonus lb**.`,
  note: `L'activité place un pion **Module stellaire** (AC 18, Hit Points calculés selon votre Proficiency Bonus) et retire l'Orbital engagé du compteur. Pour un objet tenu en main (arme, Shield, outil), supprimez le pion et ajoutez l'objet à la fiche.

À partir du niveau 5 (Assemblage stellaire), la fenêtre d'utilisation permet d'engager plusieurs Orbitals : un Module par Orbital. Lorsqu'un Module est détruit, son Orbital reste dépensé ; si vous le dissipez volontairement, utilisez **Libérer un Orbital engagé**.`
});

/* -------------------------------------------- */
/*  Level 2–7                                   */
/* -------------------------------------------- */

const maitrise = classFeature('maitrise-orbitale', 'Maîtrise orbitale', 2, {
  icon: 'refonte-maitrise',
  activities: [
    act('maitrise:egide', 'utility', 'Égide orbitale', {
      img: icon('refonte-egide'), activation: 'reaction', condition: 'Lorsque vous subissez des dégâts',
      consume: orbitals(1, true), scaling: SURCHARGE, affects: { type: 'self' },
      roll: { formula: `(@scaling)d${S}.fusion.faces + ${CHA} + ${PB}`, name: 'Réduction des dégâts' }
    }),
    act('maitrise:impulsion', 'utility', 'Impulsion stellaire', {
      img: icon('refonte-impulsion'), activation: 'bonus', consume: orbitals(1, true), scaling: SURCHARGE,
      affects: { type: 'self' }, roll: { formula: '10 * @scaling', name: 'Distance (ft)' }
    }),
    act('maitrise:recomposition', 'utility', 'Recomposition orbitale', {
      img: icon('refonte-recomposition'), activation: 'bonus', activityUses: { max: PB, recovery: [{ period: 'lr', type: 'recoverAll' }] },
      consume: [{ target: ORBITALS, value: '-1d4' }], affects: { type: 'self' }
    })
  ],
  description: `
Vous apprenez à condenser plusieurs Orbitals dans une même réaction. Vous pouvez désormais utiliser les options **Surcharge** de vos aptitudes d'Héliarque.

**Surcharge orbitale.** Lorsqu'une aptitude possède une option Surcharge, vous pouvez investir jusqu'à un nombre d'**Orbitals supplémentaires égal à votre Proficiency Bonus**. Tous les Orbitals sont dépensés simultanément.

#### Égide orbitale
Lorsque vous subissez des dégâts, vous pouvez utiliser votre Reaction et dépenser **1 Orbital**. Réduisez les dégâts de **1 Dé de Fusion + votre modificateur de Charisma + votre Proficiency Bonus**.

**Surcharge.** Pour chaque Orbital supplémentaire dépensé, ajoutez **1 Dé de Fusion** à la réduction.

#### Impulsion stellaire
Par une Bonus Action, dépensez **1 Orbital**. Vous vous propulsez jusqu'à **10 ft** dans une direction de votre choix. Ce déplacement ne provoque pas d'Opportunity Attacks.

**Surcharge.** Pour chaque Orbital supplémentaire dépensé, augmentez la distance de **10 ft**.

#### Recomposition orbitale
Par une Bonus Action, vous récupérez **1d4 Orbitals dépensés**. Vous pouvez utiliser Recomposition orbitale un nombre de fois égal à votre Proficiency Bonus. Vous récupérez toutes les utilisations dépensées lorsque vous terminez un Long Rest.`,
  note: 'Égide orbitale lance le montant de la réduction : retirez-le des dégâts avant de les appliquer. Recomposition orbitale rend les Orbitals directement au compteur.'
});

const impregnationsFeature = classFeature('impregnations-stellaires', 'Imprégnations stellaires', 2, {
  icon: 'refonte-impregnation', order: 2,
  description: `
Vous apprenez à superposer certaines propriétés de votre matière stellaire à des objets existants.

Vous connaissez **trois Imprégnations** de votre choix. Vous en apprenez une supplémentaire aux niveaux **5, 9, 13 et 17**. Lorsque vous terminez un Long Rest, vous pouvez remplacer une Imprégnation connue par une autre pour laquelle vous remplissez les éventuels prérequis.

#### Appliquer une Imprégnation
Par une Bonus Action, touchez un objet approprié et engagez **1 Orbital libre**. L'objet reçoit une Imprégnation que vous connaissez. Au niveau 2, un même objet ne peut recevoir qu'une seule Imprégnation. Une Imprégnation prend immédiatement fin si l'Orbital qui la maintient cesse d'être engagé.

#### Champ de cohésion
Une Imprégnation fonctionne uniquement tant que l'objet imprégné se trouve à **30 ft ou moins de vous ou de l'un de vos Orbitals libres**. Si l'objet quitte entièrement ce Champ de cohésion, l'Imprégnation devient inactive. L'Orbital reste engagé. L'effet reprend immédiatement lorsque l'objet entre de nouveau dans votre Champ de cohésion.`,
  note: `Chaque Imprégnation connue est une aptitude de la fiche. Son activité **Imprégner** enchante l'objet choisi (glissez-le dans la fenêtre de la carte du chat) et retire l'Orbital engagé du compteur. Pour y mettre fin, supprimez l'enchantement dans l'onglet des effets de l'objet et utilisez **Libérer un Orbital engagé**.

Pour remplacer une Imprégnation après un Long Rest, supprimez-la de la fiche et glissez la nouvelle depuis le dossier Imprégnations stellaires du compendium.`
});

const extraAttack = classFeature('extra-attack', 'Extra Attack', 5, {
  icon: 'refonte-extra-attack',
  description: 'Lorsque vous effectuez l\'Attack Action pendant votre tour, vous pouvez attaquer **deux fois au lieu d\'une**.'
});

const assemblage = classFeature('assemblage-stellaire', 'Assemblage stellaire', 5, {
  icon: 'refonte-assemblage', order: 2,
  description: `
Vous pouvez réunir plusieurs Modules en une construction unique. Lorsque vous utilisez Façonnage stellaire, vous pouvez engager jusqu'à un nombre d'Orbitals égal à votre Proficiency Bonus pendant la même Action. Chaque Orbital produit un Module distinct.

Les Modules peuvent être reliés entre eux pour former notamment un mur, une barricade, un escalier, une passerelle, une plateforme, une cage, une rampe, un abri, une structure d'escalade ou un mécanisme composé. Ils peuvent inclure des articulations, charnières, câbles, engrenages et autres mécanismes simples.

Chaque Module conserve séparément son AC et ses Hit Points. La destruction d'un Module ne détruit pas automatiquement les autres. Une construction ne peut pas apparaître de manière à enfermer entièrement une créature non consentante.

**Fusion améliorée.** Votre Dé de Fusion devient un **d8**.`,
  note: 'L\'activité Créer un Module de Façonnage stellaire propose désormais d\'engager plusieurs Orbitals : elle place un pion par Module.'
});

const controle = classFeature('controle-orbital', 'Contrôle orbital', 5, {
  icon: 'refonte-controle', order: 3,
  activities: [act('controle:deplacer', 'utility', 'Contrôle orbital', {
    activation: 'bonus', affects: { type: 'self' }, range: { value: 30, special: 'Orbitals à 30 ft ou moins de vous (120 ft au niveau 9)' }
  })],
  description: `
Vos Orbitals n'ont plus besoin de rester immédiatement autour de vous.

Par une Bonus Action, vous pouvez déplacer jusqu'à votre Proficiency Bonus d'Orbitals libres de **30 ft**. Un Orbital déplacé de cette manière doit rester à **30 ft ou moins de vous**. Si un Orbital termine votre tour au-delà de cette distance, il revient immédiatement dans votre espace orbital.

**Façonnage distant.** Vous pouvez utiliser Façonnage stellaire dans un espace situé à **5 ft ou moins de l'un de vos Orbitals libres**. L'espace doit toujours être visible par vous.`,
  note: 'Le module ne place pas les Orbitals sur la carte : utilisez des marqueurs ou des pions si vous voulez les représenter.'
});

const compression = effect(K('arsenal:compression'), 'Compression', {
  img: icon('refonte-lancer'), rounds: 1, expiry: 'turnStart',
  changes: [change('system.attributes.movement.walk', '-10')],
  description: 'La Speed de la cible est réduite de 10 ft (5 ft de plus par Orbital de Surcharge choisi pour cet effet), jusqu\'au début du prochain tour de l\'Héliarque.'
});

const arsenal = classFeature('arsenal-orbital', 'Arsenal orbital', 7, {
  icon: 'refonte-lancer', effects: [compression],
  activities: [act('arsenal:lancer', 'attack', 'Lancer orbital', {
    img: icon('refonte-lancer'), activation: 'action', consume: orbitals(1, true), scaling: SURCHARGE,
    range: { value: 60, special: 'Depuis l\'espace de l\'Orbital lancé' }, affects: { count: 1, type: 'creature' },
    attack: { ability: 'cha', type: 'ranged' }, damage: [damagePart(`${DF(3)} + ${CHA}`, ['force'], true)],
    effects: [K('arsenal:compression')]
  })],
  description: `
Vous êtes désormais capable d'accélérer brutalement un Orbital jusqu'à en faire un projectile de matière stellaire.

#### Lancer orbital
Par une **Action**, choisissez un Orbital libre et dépensez-le. Choisissez ensuite une créature située à **60 ft ou moins de l'espace qu'occupait cet Orbital**. Effectuez un Ranged Attack Roll en utilisant votre Modificateur d'attaque de Fusion.

En cas de réussite, la cible subit **3 Dés de Fusion + votre modificateur de Charisma en Force damage**. Choisissez ensuite l'un des effets suivants.

**Vecteur.** Déplacez la cible jusqu'à **10 ft directement vers l'espace d'origine de l'Orbital ou directement à l'opposé de celui-ci**.

**Compression.** La Speed de la cible est réduite de **10 ft** jusqu'au début de votre prochain tour.

**Surcharge.** Pour chaque Orbital supplémentaire dépensé, choisissez l'une des améliorations suivantes :
- ajoutez **1 Dé de Fusion** aux dégâts ;
- augmentez le déplacement de Vecteur de **5 ft** ;
- augmentez la réduction de Speed de Compression de **5 ft**.

Vous pouvez choisir une amélioration différente pour chaque Orbital supplémentaire. La Speed d'une créature ne peut pas être réduite en dessous de 0 ft par Compression.`,
  note: 'Chaque Orbital de Surcharge ajoute un Dé de Fusion aux dégâts du jet. Si vous choisissez plutôt d\'allonger Vecteur ou Compression, retirez ces dés du jet. L\'effet Compression se trouve sur la carte du chat ; Vecteur se joue en déplaçant le pion.'
});

/* -------------------------------------------- */
/*  Level 9–20                                  */
/* -------------------------------------------- */

const matrice = classFeature('matrice-orbitale', 'Matrice orbitale', 9, {
  icon: 'refonte-matrice',
  description: `
Vos Orbitals deviennent un réseau distribué capable d'étendre votre perception et votre contrôle au-delà de votre propre corps.

**Réseau orbital.** Vos Orbitals libres peuvent désormais rester jusqu'à **120 ft** de vous. Lorsque vous utilisez Contrôle orbital, vous pouvez déplacer **n'importe quel nombre** de vos Orbitals libres jusqu'à **60 ft**.

**Sens orbital.** Lorsque vous utilisez Contrôle orbital, choisissez un Orbital libre. Jusqu'au début de votre prochain tour, vous pouvez **voir et entendre depuis l'espace de cet Orbital** comme si vous vous y trouviez. Vous continuez également à percevoir normalement depuis votre propre corps.

**Main orbitale.** Lorsque vous utilisez Contrôle orbital, un Orbital libre peut également interagir avec un objet non porté situé à 5 ft ou moins de lui : ouvrir ou fermer une porte, actionner un levier, saisir ou déposer un petit objet, tourner une poignée ou utiliser un mécanisme simple. Cette manipulation ne peut pas effectuer une Attack, activer un Magic Item ou accomplir une tâche nécessitant une grande force physique.

**Relais de Fusion.** Lorsque vous utilisez une aptitude d'Héliarque possédant une portée et qui ne vous affecte pas uniquement vous-même, vous pouvez choisir l'un de vos Orbitals libres situé dans votre Réseau orbital comme **point d'origine**. La portée, les lignes d'effet et les directions de l'aptitude sont alors déterminées depuis l'Orbital. Cette capacité ne peut pas modifier le point d'origine d'une aptitude déclenchée directement par votre propre Melee Attack Roll.

**Réseau de cohésion.** Votre Champ de cohésion s'étend désormais à **30 ft autour de chacun de vos Orbitals libres**.

**Superposition.** Un même objet peut désormais recevoir jusqu'à **deux Imprégnations différentes**. Chaque Imprégnation nécessite son propre Orbital engagé.`
});

const domination = classFeature('domination-vectorielle', 'Domination vectorielle', 11, {
  icon: 'refonte-domination',
  activities: [act('domination:rupture', 'save', 'Rupture d\'équilibre', {
    activation: 'special', condition: 'Une aptitude d\'Héliarque déplace une créature hostile d\'au moins 10 ft contre sa volonté',
    save: { ability: ['str'] }, onSave: 'none', affects: { count: 1, type: 'enemy' }, effects: [K('domination:prone')]
  })],
  effects: [effect(K('domination:prone'), 'Prone', { img: 'icons/svg/falling.svg', statuses: ['prone'] })],
  description: `
Votre contrôle gravitationnel n'est plus limité aux relations d'attraction et de répulsion.

Lorsque l'une de vos aptitudes d'Héliarque devrait déplacer une créature ou un objet directement vers son point d'origine ou directement à l'opposé de celui-ci, vous pouvez choisir à la place **n'importe quelle direction en ligne droite**. De plus, la distance de base de Vecteur de Lancer orbital devient **15 ft**.

**Rupture d'équilibre.** Lorsqu'une aptitude d'Héliarque déplace une créature hostile d'au moins **10 ft contre sa volonté**, vous pouvez lui imposer un Strength Saving Throw contre votre DD de Fusion. En cas d'échec, elle subit la condition **Prone**. Une créature Huge a Advantage à ce Saving Throw. Une créature Gargantuan réussit automatiquement.

**Ancrage gravitationnel.** Vous avez Advantage aux Ability Checks et Saving Throws effectués pour résister à un déplacement forcé ou à la condition Prone. Lorsqu'un effet devrait vous déplacer contre votre volonté, vous pouvez réduire cette distance de **10 ft**.`
});

const architecture = classFeature('architecture-gravitationnelle', 'Architecture gravitationnelle', 11, {
  icon: 'refonte-architecture', order: 2,
  activities: [act('architecture:telemanipulation', 'save', 'Télémanipulation structurelle', {
    activation: 'special', condition: 'Lorsque vous utilisez Contrôle orbital', save: { ability: ['dex'] }, onSave: 'none',
    affects: { type: 'creature', special: 'Créatures non consentantes transportées par la construction' }
  })],
  description: `
Votre contrôle vectoriel vous permet de soutenir directement vos propres créations. Une création de matière stellaire située dans votre Réseau orbital ne nécessite plus de support physique. Elle peut rester suspendue dans l'espace tant qu'au moins un Orbital engagé la maintient.

**Télémanipulation structurelle.** Lorsque vous utilisez Contrôle orbital, vous pouvez également choisir **une construction stellaire** située entièrement dans votre Réseau orbital. Vous pouvez la déplacer jusqu'à **30 ft** et la faire pivoter dans n'importe quelle orientation. Les créatures consentantes et les objets posés sur la construction sont déplacés avec elle.

Une créature non consentante qui devrait être transportée ou déplacée par la construction peut effectuer un Dexterity Saving Throw contre votre DD de Fusion. En cas de réussite, elle se place dans l'espace inoccupé le plus proche avant le déplacement. En cas d'échec, elle est déplacée avec la construction. Le déplacement ou la rotation d'une construction ne peut pas infliger directement de dégâts en l'écrasant contre une créature.

**Fusion supérieure.** Votre Dé de Fusion devient un **d10**.`
});

const remodelage = classFeature('remodelage-stellaire', 'Remodelage stellaire', 13, {
  icon: 'refonte-remodelage',
  activities: [
    act('remodelage:modelage', 'utility', 'Modelage', {
      activation: 'action', consume: orbitals(1, true), scaling: { max: `@classes.${REFONTE_CLASS}.levels + 5` },
      range: { value: 5, special: 'De vous ou de l\'un de vos Orbitals libres' },
      duration: { units: 'spec', special: 'Tant que les Orbitals restent engagés' },
      affects: { type: 'object', special: 'Un cube de 5 ft par Orbital' }
    }),
    act('remodelage:refonte', 'utility', 'Refonte', {
      activation: 'action', consume: orbitals(1, true), scaling: { max: `@classes.${REFONTE_CLASS}.levels + 5` },
      activityUses: { max: PB, recovery: [{ period: 'lr', type: 'recoverAll' }] },
      range: { value: 5, special: 'De vous ou de l\'un de vos Orbitals libres' }, duration: { units: 'perm' },
      affects: { type: 'object', special: 'Un cube de 5 ft par Orbital' }
    }),
    act('remodelage:recomposition', 'heal', 'Recomposition matérielle', {
      activation: 'action', consume: orbitals(1, true), scaling: SURCHARGE,
      range: { units: 'spec', special: 'Dans votre Réseau orbital' }, affects: { count: 1, type: 'object' },
      healing: { formula: `${DF(2)} + ${CHA}`, scale: true }
    })
  ],
  description: `
Vous n'êtes plus limité à la matière produite par votre noyau. Vous pouvez imposer les principes du Façonnage stellaire à de la matière existante.

Par une **Action**, choisissez un objet ou une section de structure non magique situé à 5 ft ou moins de vous ou de l'un de vos Orbitals libres. Pour chaque Orbital utilisé, vous pouvez affecter jusqu'à **un cube de matière de 5 ft de côté**. Vous ne pouvez pas utiliser Remodelage stellaire sur une créature, un Magic Item ou un objet porté ou transporté par une créature non consentante.

Choisissez **Modelage** ou **Refonte**.

**Modelage.** Engagez les Orbitals utilisés. Vous pouvez modifier librement la forme de la matière affectée sans modifier sa masse totale, sa composition ni ses propriétés fondamentales : plier, étirer, comprimer, perforer, ouvrir, refermer, séparer, fusionner, courber ou remodeler. La matière peut être déplacée à l'intérieur du volume affecté, ce qui permet par exemple de créer une ouverture dans un mur en repoussant sa matière sur les côtés. Lorsque les Orbitals cessent d'être engagés, la matière retrouve sa forme précédente à la fin de votre prochain tour.

**Refonte.** Au lieu de les engager, vous pouvez **dépenser les Orbitals utilisés**. Le changement de forme devient permanent. Vous pouvez utiliser la Refonte un nombre de fois égal à votre Proficiency Bonus. Vous récupérez toutes les utilisations dépensées lorsque vous terminez un Long Rest. La Refonte ne peut pas créer ou supprimer de matière, changer un matériau en un autre, créer une substance de valeur supérieure à celle de la matière originale ni reproduire les propriétés d'un Magic Item.

**Reproduction précise.** Après avoir étudié un objet non magique pendant au moins **1 minute**, vous pouvez mémoriser sa structure. Façonnage stellaire peut ensuite reproduire cet objet tant que sa taille et la quantité de matière nécessaire respectent les limites de vos Modules : une clé, une serrure, un outil complexe, une pièce mécanique, un mécanisme non magique ou une arme élaborée. Vous ne gagnez aucune connaissance du fonctionnement d'un objet simplement en observant son apparence extérieure.

#### Recomposition matérielle
Par une Action, choisissez un objet ou une structure que vous voyez dans votre Réseau orbital et dépensez **1 Orbital**. La cible récupère **2 Dés de Fusion + votre modificateur de Charisma Hit Points**.

**Surcharge.** Pour chaque Orbital supplémentaire dépensé, ajoutez **1 Dé de Fusion** aux Hit Points restaurés.

Recomposition matérielle ne peut pas restaurer un objet totalement détruit ou dont des parties importantes sont absentes.`,
  note: 'Modelage et Refonte demandent combien d\'Orbitals utiliser (un cube de 5 ft par Orbital). Les Orbitals du Modelage restent engagés : libérez-les avec l\'activité des Orbitals lorsque la matière doit reprendre sa forme.'
});

const noyau = classFeature('noyau-supercritique', 'Noyau supercritique', 15, {
  icon: 'refonte-noyau',
  effects: [effect(K('noyau:resistance'), 'Noyau supercritique', {
    transfer: true, img: icon('refonte-noyau'),
    changes: [change('system.traits.dr.value', 'fire'), change('system.traits.dr.value', 'radiant')]
  })],
  description: `
Votre réaction stellaire produit désormais une matière et une énergie dont les propriétés dépassent les limites physiques ordinaires.

Vous gagnez Resistance aux Fire damage et aux Radiant damage.

De plus, les Fire, Radiant et Force damage infligés par vos aptitudes d'Héliarque ignorent Resistance. Si une créature possède Immunity à l'un de ces types de dégâts, cette Immunity est traitée comme Resistance contre vos aptitudes d'Héliarque. Cette Resistance est ensuite ignorée normalement.`,
  note: 'Les Resistances sont appliquées par un effet passif. Le fait d\'ignorer Resistance et Immunity n\'est pas automatisé : appliquez les dégâts sans réduction depuis la carte du chat.'
});

const reallumage = classFeature('reallumage-du-noyau', 'Réallumage du noyau', 15, {
  icon: 'refonte-reallumage', order: 2,
  uses: { max: '1', recovery: [{ period: 'lr', type: 'recoverAll' }] },
  activities: [act('reallumage:use', 'save', 'Réallumage du noyau', {
    activation: 'special', condition: 'Lorsque vous devriez tomber à 0 Hit Points', uses: true,
    consume: [{ target: ORBITALS, value: `-@classes.${REFONTE_CLASS}.levels` }],
    save: { ability: ['dex'] }, onSave: 'half', template: { type: 'radius', size: 10, stationary: true },
    affects: { type: 'enemy', choice: true },
    damage: [damagePart(DF(2), ['fire']), damagePart(DF(2), ['radiant'])]
  })],
  description: `
Une fois par Long Rest, lorsque vous devriez tomber à **0 Hit Points**, vous pouvez forcer votre noyau à relancer brutalement sa réaction.

Vous restez à **1 Hit Point** à la place. Vous récupérez immédiatement un nombre d'Orbitals dépensés égal à votre **niveau d'Héliarque**, sans dépasser votre maximum.

Chaque créature de votre choix située à **10 ft** ou moins doit effectuer un Dexterity Saving Throw contre votre DD de Fusion. En cas d'échec, elle subit **2 Dés de Fusion de Fire damage + 2 Dés de Fusion de Radiant damage**. En cas de réussite, elle subit la moitié de ces dégâts.

Vous pouvez ensuite vous déplacer jusqu'à **10 ft** sans provoquer d'Opportunity Attacks. Ce déplacement peut vous propulser verticalement.`,
  note: 'L\'activité rend les Orbitals et propose le Saving Throw. Remettez vous-même vos Hit Points à 1.'
});

const masse = classFeature('masse-critique', 'Masse critique', 17, {
  icon: 'refonte-masse',
  activities: [act('masse:reformer', 'utility', 'Réaction en chaîne — Reformer l\'orbite', {
    activation: 'special', condition: 'Une fois par tour : Critical Hit, ou créature hostile réduite à 0 Hit Points',
    consume: [{ target: ORBITALS, value: -2 }], affects: { type: 'self' }
  })],
  description: `
Votre noyau produit désormais de la matière stellaire presque aussi rapidement que vous pouvez la dissiper.

Votre Dé de Fusion devient un **d12**. Au début de chacun de vos tours, vous récupérez **1 Orbital dépensé**, sans dépasser votre maximum.

#### Réaction en chaîne
Une fois par tour, lorsque vous obtenez un Critical Hit ou que vous réduisez une créature hostile à 0 Hit Points, choisissez l'un des effets suivants.
- **Reformer l'orbite.** Vous récupérez **2 Orbitals dépensés**.
- **Poursuite stellaire.** Vous vous déplacez jusqu'à la moitié de votre Speed sans provoquer d'Opportunity Attacks.
- **Étoile filante.** Vous effectuez immédiatement un Lancer orbital sans utiliser votre Action. Vous devez toujours dépenser les Orbitals normalement.`,
  note: 'La récupération du début de tour est réglée sur le compteur des Orbitals : dnd5e l\'applique en combat. Pour Étoile filante, utilisez Lancer orbital.'
});

const radiance = classFeature('radiance-astrale', 'Radiance astrale', 18, {
  icon: 'refonte-radiance',
  effects: [effect(K('radiance:corps'), 'Radiance astrale', {
    transfer: true, img: icon('refonte-radiance'),
    changes: [
      change('system.attributes.movement.fly', 60, 'upgrade'), change('system.attributes.movement.hover', 'true', 'override'),
      change('system.traits.ci.value', 'blinded')
    ]
  })],
  activities: [act('radiance:couronne', 'damage', 'Couronne', {
    activation: 'special', condition: 'Au début de chacun de vos tours', range: { value: 5 },
    affects: { type: 'enemy', choice: true }, damage: [damagePart(`${DF(1)} + ${CHA}`, ['fire', 'radiant'])]
  })],
  description: `
Votre forme physique ne parvient presque plus à dissimuler l'étoile qui brûle en vous.

Vous gagnez une Fly Speed de **60 ft**, Hover, Immunity à la condition Blinded et la capacité de voir normalement à travers Magical Darkness dans un rayon de **30 ft**. Votre corps émet une Bright Light dans un rayon de **30 ft**, puis une Dim Light sur 30 ft supplémentaires.

**Couronne.** Au début de chacun de vos tours, chaque créature hostile de votre choix située à **5 ft** ou moins subit **1 Dé de Fusion + votre modificateur de Charisma** en Fire ou Radiant damage. Vous choisissez le type de dégâts séparément pour chaque créature.`,
  note: 'Vol, Hover et Immunity à Blinded sont appliqués par un effet passif. Réglez la lumière dans l\'onglet Lumière du pion (30 ft Bright Light, 60 ft Dim Light).'
});

const supernova = classFeature('supernova-vivante', 'Supernova vivante', 20, {
  icon: 'refonte-supernova',
  uses: { max: '1', recovery: [{ period: 'lr', type: 'recoverAll' }] },
  activities: [act('supernova:explosion', 'save', 'SUPERNOVA', {
    activation: 'action', condition: 'Magic Action, ou sans Action lorsque vous devriez tomber à 0 Hit Points', uses: true,
    consume: [{ target: ORBITALS, value: -99 }],
    save: { ability: ['dex'] }, onSave: 'half', template: { type: 'radius', size: 30, stationary: true },
    affects: { type: 'enemy', choice: true },
    damage: [damagePart('5d12', ['fire']), damagePart('5d12', ['radiant'])]
  })],
  description: `
Votre corps ne contient plus un noyau stellaire. **Votre corps est le noyau stellaire.**

#### Fusion parfaite
Lorsque vous effectuez votre Initiative Roll, vous récupérez un nombre d'Orbitals dépensés égal à votre **Proficiency Bonus**. De plus :
- le premier Orbital que vous devriez dépenser pendant chacun de vos tours n'est pas dépensé ;
- une fois à chacun de vos tours, lorsque vous lancez un ou plusieurs Dés de Fusion, vous pouvez considérer l'un de ces dés comme ayant obtenu sa valeur maximale.

#### SUPERNOVA
Une fois par Long Rest, vous pouvez libérer la totalité de la puissance destructrice de votre noyau. Vous pouvez déclencher SUPERNOVA par une Magic Action, ou sans Action lorsque vous devriez être réduit à 0 Hit Points. Lorsque vous devriez tomber à 0 Hit Points, vous devez choisir entre **Réallumage du noyau** et **SUPERNOVA** : vous ne pouvez pas déclencher les deux en réponse au même événement.

Chaque créature de votre choix située dans un rayon de **30 ft** doit effectuer un Dexterity Saving Throw contre votre DD de Fusion. En cas d'échec, elle subit **5d12 Fire damage + 5d12 Radiant damage** et est repoussée jusqu'à **30 ft directement à l'opposé de vous**. En cas de réussite, elle subit la moitié des dégâts et n'est pas repoussée.

Immédiatement après l'explosion :
- vous récupérez tous vos Orbitals dépensés ;
- vous pouvez voler jusqu'à la moitié de votre Speed sans provoquer d'Opportunity Attacks.

De plus, tous vos Orbitals actuellement engagés deviennent temporairement libres **sans mettre fin aux effets qu'ils maintiennent** jusqu'à la fin de votre prochain tour. Avant la fin de ce tour, vous pouvez réengager les Orbitals nécessaires à ces effets sans Action. Les effets auxquels vous ne réattribuez pas suffisamment d'Orbitals prennent alors fin.

Si SUPERNOVA a été déclenchée parce que vous deviez tomber à 0 Hit Points, vous ne tombez pas à 0 et vos Hit Points deviennent égaux à **la moitié de votre Hit Point Maximum**.

Jusqu'à la fin de votre prochain tour, votre corps brûle comme une étoile découverte. Votre Bright Light s'étend sur **60 ft**, puis une Dim Light s'étend sur 60 ft supplémentaires.`,
  note: 'La récupération à l\'Initiative est réglée sur le compteur des Orbitals. SUPERNOVA rend tous les Orbitals au compteur, y compris les engagés : réengagez-les avec Maintenir les engagements avant la fin de votre prochain tour. Le premier Orbital gratuit et le dé maximal se gèrent à la main.'
});

/* -------------------------------------------- */
/*  Imprégnations stellaires                    */
/* -------------------------------------------- */

const ENCHANT_IMG = icon('refonte-impregnation');
/** Enchantment applied to the object: its name and description show the Imprégnation, `changes` add the mechanics. */
const enchantment = (key, name, text, changes = []) => effect(K(`impregnation:${key}`), `Imprégnation : ${name}`, {
  type: 'enchantment', disabled: true, transfer: true, img: icon(`refonte-imp-${key}`),
  changes: [
    change('name', `{} (${name})`, 'override'),
    change('system.description.value', `{}<p><strong>Imprégnation stellaire : ${name}.</strong> ${html(text).replace(/^<p>|<\/p>$/g, '')}</p>`, 'override'),
    ...changes
  ]
});

const IMPREGNATIONS = [
  {
    key: 'incandescence', name: 'Incandescence', object: 'Weapon', restrictions: { type: 'weapon' },
    text: 'Une fois pendant chacun des tours du porteur, lorsqu\'il touche avec cette arme, l\'attaque inflige des **Fire damage supplémentaires égaux à votre Proficiency Bonus**.',
    extra: [act('impregnation:incandescence:degats', 'damage', 'Dégâts d\'Incandescence', {
      activation: 'special', condition: 'Une fois par tour du porteur, lorsqu\'il touche avec l\'arme imprégnée',
      affects: { count: 1, type: 'creature' }, damage: [damagePart(PB, ['fire'])]
    })],
    note: 'Les dégâts supplémentaires se lancent avec l\'activité Dégâts d\'Incandescence de cette aptitude, une fois par tour du porteur.'
  },
  {
    key: 'condensation', name: 'Condensation', object: 'Weapon', restrictions: { type: 'weapon' },
    text: 'Lorsque le porteur inflige les dégâts de l\'arme, il peut remplacer leur type par **Force**.',
    changes: [change('system.damage.base.types', 'force')],
    note: 'L\'enchantement ajoute Force aux types de dégâts de l\'arme : le jet de dégâts propose de choisir le type.'
  },
  {
    key: 'guidage', name: 'Guidage', object: 'Weapon', restrictions: { type: 'weapon' },
    text: 'Si l\'arme possède la Thrown Property, elle revient immédiatement dans la main du porteur après l\'attaque. Si elle ne possède pas cette propriété, elle peut être lancée avec une portée de **20/60 ft** et revient ensuite dans la main du porteur.',
    changes: [change('system.properties', 'thr'), change('system.range.value', 20, 'upgrade'), change('system.range.long', 60, 'upgrade')],
    note: 'L\'enchantement donne la Thrown Property et une portée d\'au moins 20/60 ft.'
  },
  {
    key: 'blindage', name: 'Blindage', object: 'Armor ou Shield', restrictions: { type: 'equipment', categories: ['light', 'medium', 'heavy', 'shield'] },
    text: 'La première fois pendant chaque round que le porteur subit des Bludgeoning, Piercing ou Slashing damage, réduisez ces dégâts d\'un montant égal à votre Proficiency Bonus.',
    note: 'La réduction, une fois par round, s\'applique à la main.'
  },
  {
    key: 'ancrage', name: 'Ancrage', object: 'Armor, Shield ou objet non porté',
    text: 'Une créature portant l\'objet a Advantage aux Ability Checks et Saving Throws effectués pour résister à un déplacement forcé. Un objet non porté peut être fixé à une surface. Le déplacer contre cette fixation nécessite de réussir un Strength Check contre votre DD de Fusion.'
  },
  {
    key: 'adherence', name: 'Adhérence', object: 'objet ou création stellaire',
    text: 'L\'objet peut adhérer à une surface solide. Il peut soutenir jusqu\'à **250 × votre Proficiency Bonus lb** sans se détacher.'
  },
  {
    key: 'thermoregulation', name: 'Thermorégulation', level: 5, object: 'Armor ou vêtement', restrictions: { type: 'equipment' },
    text: 'Lorsque vous appliquez cette Imprégnation, choisissez Fire ou Cold. La première fois pendant chaque round que le porteur subit le type de dégâts choisi, réduisez ces dégâts d\'un montant égal à votre Proficiency Bonus.',
    note: 'La réduction, une fois par round, s\'applique à la main.'
  },
  {
    key: 'propulsion', name: 'Propulsion', level: 5, object: 'Armor, chaussures ou équipement porté', restrictions: { type: 'equipment' },
    text: 'La Speed du porteur augmente de **10 ft**.',
    rider: effect(K('impregnation:propulsion:speed'), 'Propulsion', {
      transfer: true, img: icon('refonte-imp-propulsion'), changes: [change('system.attributes.movement.walk', 10)]
    }),
    note: 'La Speed du porteur augmente tant qu\'il porte l\'objet imprégné (objet équipé).'
  },
  {
    key: 'polarite', name: 'Polarité', level: 5, object: 'Weapon', restrictions: { type: 'weapon' },
    text: 'Une fois pendant chacun des tours du porteur, lorsqu\'il touche une créature Large ou plus petite avec cette arme, il peut déplacer la cible de **5 ft** directement vers lui ou directement à l\'opposé de lui.'
  },
  {
    key: 'servomoteur', name: 'Servomoteur', level: 9, object: 'objet ou création possédant des parties mobiles',
    text: 'L\'objet peut accomplir un mouvement mécanique simple que vous définissez lorsque vous appliquez l\'Imprégnation : tourner, pousser, tirer, ouvrir, fermer, lever ou déplacer une de ses parties. Vous pouvez commander ce mouvement lorsque l\'objet se trouve dans votre Réseau orbital.'
  },
  {
    key: 'surdensite', name: 'Surdensité', level: 13, object: 'création stellaire', module: true,
    text: 'Le Module gagne **+2 AC** et Resistance aux Bludgeoning, Piercing et Slashing damage.',
    note: 'Ciblez le pion du Module, puis appliquez l\'effet depuis la carte du chat.'
  }
];

function impregnation(def, i) {
  const key = `impregnation-${def.key}`;
  const engage = { img: icon(`refonte-imp-${def.key}`), activation: 'bonus', consume: orbitals(1), range: { units: 'touch' },
    duration: { units: 'spec', special: 'Tant que l\'Orbital reste engagé' } };
  const effects = [];
  let main;
  if (def.module) {
    const surdensite = effect(K(`impregnation:${def.key}`), `Imprégnation : ${def.name}`, {
      img: icon(`refonte-imp-${def.key}`),
      changes: [change('system.attributes.ac.bonus', '+2'), ...['bludgeoning', 'piercing', 'slashing'].map(t => change('system.traits.dr.value', t))],
      description: def.text
    });
    effects.push(surdensite);
    main = act(`impregnation:${def.key}`, 'utility', 'Imprégner un Module', {
      ...engage, affects: { count: 1, type: 'creature', special: 'Un de vos Modules stellaires' }, effects: [K(`impregnation:${def.key}`)]
    });
  } else {
    effects.push(enchantment(def.key, def.name, def.text, def.changes ?? []));
    if (def.rider) effects.push(def.rider);
    main = act(`impregnation:${def.key}`, 'enchant', 'Imprégner', {
      ...engage, restrictions: def.restrictions ?? {},
      effects: [{ key: K(`impregnation:${def.key}`), riders: def.rider ? [K(`impregnation:${def.key}:speed`)] : [] }]
    });
  }
  const prerequisite = def.level ? `\n\n*Prérequis : niveau ${def.level} d'Héliarque*` : '';
  const item = feature(K(key), def.name, {
    img: icon(`refonte-imp-${def.key}`), folder: REFONTE_FOLDERS.impregnations, sort: (i + 1) * 100,
    subtype: 'impregnation', level: def.level ?? null, requirements: `${NAME} ${def.level ?? 2}`,
    activities: [main, ...(def.extra ?? [])], effects,
    description: `**Objet : ${def.object}**${prerequisite}\n\n${def.text}`,
    note: def.note ?? 'L\'enchantement indique l\'Imprégnation sur l\'objet ; son effet se joue à la main.'
  });
  // dnd5e keeps rider effects on the enchanting item from applying to its owner only when the item lists them.
  if (def.rider) item.flags.dnd5e = { riders: { effect: [def.rider._id] } };
  return item;
}

export const REFONTE_IMPREGNATIONS = IMPREGNATIONS.map(impregnation);

/* -------------------------------------------- */
/*  Module stellaire (summoned by Façonnage)    */
/* -------------------------------------------- */

const ability = value => ({ value, proficient: 0, max: null, bonuses: { check: '', save: '' }, check: { roll: { min: null, max: null, mode: 0 } }, save: { roll: { min: null, max: null, mode: 0 } } });

export const REFONTE_MODULE = {
  _id: id(`actor:${K('module')}`), name: 'Module stellaire', type: 'npc', img: icon('refonte-module'), folder: null, sort: 500,
  system: {
    abilities: { str: ability(10), dex: ability(1), con: ability(10), int: ability(1), wis: ability(1), cha: ability(1) },
    attributes: {
      ac: { calc: 'flat', flat: 18 },
      hp: { value: 5, max: 5, temp: null, tempmax: null, formula: '' },
      movement: { walk: 0, fly: 0, swim: 0, climb: 0, burrow: 0, hover: false, units: 'ft' }
    },
    details: {
      type: { value: 'custom', subtype: '', swarm: '', custom: 'Objet' }, cr: 0, alignment: '',
      biography: { value: html(`
Création de matière stellaire façonnée par un Héliarque (refonte) : objet, surface, filament ou mécanisme. Elle est maintenue par un Orbital engagé.

**AC 18.** **Hit Points :** 5 + cinq fois le Proficiency Bonus de l'Héliarque. Immunity aux Poison et Psychic damage. Comme structure, un Module supporte jusqu'à 500 × le Proficiency Bonus de l'Héliarque en lb.

Si le Module est détruit, son Orbital devient dépensé.`), public: '' }
    },
    source: { custom: '', rules: '2024', revision: 1, license: '', book: 'OSC' },
    traits: {
      size: 'med',
      di: { value: ['poison', 'psychic'], bypasses: [], custom: '' },
      dr: { value: [], bypasses: [], custom: '' },
      dv: { value: [], bypasses: [], custom: '' },
      ci: { value: ['blinded', 'charmed', 'deafened', 'frightened', 'paralyzed', 'petrified', 'poisoned', 'stunned', 'unconscious'], custom: '' },
      languages: { value: [], custom: '' }
    }
  },
  prototypeToken: {
    name: 'Module stellaire', actorLink: false, appendNumber: true, prependAdjective: false,
    width: 1, height: 1, lockRotation: false, rotation: 0, alpha: 1,
    disposition: 1, displayName: 20, displayBars: 20, bar1: { attribute: 'attributes.hp' }, bar2: { attribute: null },
    texture: { src: icon('refonte-module'), scaleX: 1, scaleY: 1, fit: 'contain', tint: '#ffffff' },
    sight: { enabled: false, range: 0, visionMode: 'basic' },
    flags: { [MODULE_ID]: { heliarque: { refonte: 'module' } } }
  },
  items: [], effects: [],
  flags: { [MODULE_ID]: { heliarque: { key: K('module'), refonte: 'module' } } },
  ownership: { default: 0 },
  _stats: { compendiumSource: null, duplicateSource: null, exportSource: null, coreVersion: '14.367', systemId: 'dnd5e', systemVersion: '6.0.6', createdTime: null, modifiedTime: null, lastModifiedBy: null }
};

/* -------------------------------------------- */
/*  Class                                       */
/* -------------------------------------------- */

export const REFONTE_FEATURES = [
  weaponMastery, orbitalFeature, faconnage, maitrise, impregnationsFeature, extraAttack, assemblage, controle, arsenal,
  matrice, domination, architecture, remodelage, noyau, reallumage, masse, radiance, supernova
];

const byLevel = {
  1: ['weapon-mastery', 'orbitals', 'faconnage-stellaire'],
  2: ['maitrise-orbitale', 'impregnations-stellaires'],
  5: ['extra-attack', 'assemblage-stellaire', 'controle-orbital'],
  7: ['arsenal-orbital'],
  9: ['matrice-orbitale'],
  11: ['domination-vectorielle', 'architecture-gravitationnelle'],
  13: ['remodelage-stellaire'],
  15: ['noyau-supercritique', 'reallumage-du-noyau'],
  17: ['masse-critique'],
  18: ['radiance-astrale'],
  20: ['supernova-vivante']
};

/** Imprégnations known: 3 at level 2, one more at 5, 9, 13 and 17; one replacement at each later level. */
const impregnationChoice = {
  _id: id('advancement:refonte-impregnations'), type: 'ItemChoice', name: 'Imprégnations stellaires', hint: '',
  configuration: {
    choices: Object.fromEntries(Array.from({ length: 19 }, (_, i) => i + 2).map(level => [String(level),
      { count: { 2: 3, 5: 1, 9: 1, 13: 1, 17: 1 }[level] ?? null, replacement: level > 2 }])),
    allowDrops: false, type: 'feat', restriction: { level: '', list: [], school: [], subtype: '', type: 'class' },
    pool: IMPREGNATIONS.map(d => ({ uuid: itemUuid(K(`impregnation-${d.key}`)) })),
    sorting: 'm', spell: null
  },
  value: {}
};

const CLASS_DESCRIPTION = `
Un Héliarque ne tire pas son pouvoir du soleil. **Il en porte un en lui.**

Au plus profond de l'Héliarque brûle un noyau stellaire : un nœud impossible de chaleur, de lumière, de masse et de pression maintenu en équilibre par la seule force de sa volonté. Il impose sa volonté à la fusion stellaire par son **Charisma**, forçant la fournaise qui vit en lui à produire une matière qui ne devrait pas pouvoir exister.

Cette **matière stellaire** peut être condensée sous forme d'Orbitals, projetée, façonnée, imprégnée de propriétés physiques, assemblée en structures ou utilisée pour imposer temporairement de nouvelles règles à la matière environnante. Un Héliarque peut manier une arme. Mais son véritable arsenal est la matière de son étoile.

| Niveau | PB | Aptitudes | Dé de Fusion | Imprégnations |
|:---:|:---:|:---|:---:|:---:|
| 1 | +2 | Weapon Mastery, Orbitals, Façonnage stellaire | d4 | — |
| 2 | +2 | Maîtrise orbitale, Imprégnations stellaires | d6 | 3 |
| 3 | +2 | Discipline stellaire | d6 | 3 |
| 4 | +2 | Feat | d6 | 3 |
| 5 | +3 | Extra Attack, Assemblage stellaire, Contrôle orbital | d8 | 4 |
| 6 | +3 | Aptitude de Discipline stellaire | d8 | 4 |
| 7 | +3 | Arsenal orbital | d8 | 4 |
| 8 | +3 | Feat | d8 | 4 |
| 9 | +4 | Matrice orbitale | d8 | 5 |
| 10 | +4 | Aptitude de Discipline stellaire | d8 | 5 |
| 11 | +4 | Domination vectorielle, Architecture gravitationnelle | d10 | 5 |
| 12 | +4 | Feat | d10 | 5 |
| 13 | +5 | Remodelage stellaire | d10 | 6 |
| 14 | +5 | Aptitude de Discipline stellaire | d10 | 6 |
| 15 | +5 | Noyau supercritique, Réallumage du noyau | d10 | 6 |
| 16 | +5 | Feat | d10 | 6 |
| 17 | +6 | Masse critique | d12 | 7 |
| 18 | +6 | Radiance astrale | d12 | 7 |
| 19 | +6 | Epic Boon | d12 | 7 |
| 20 | +6 | Supernova vivante | d12 | 7 |

#### Traits principaux
- **Primary Abilities :** Strength et Charisma
- **Dé de vie :** d8 par niveau d'Héliarque
- **Hit Points au niveau 1 :** 8 + votre modificateur de Constitution
- **Hit Points par niveau supplémentaire :** 1d8 + votre modificateur de Constitution, ou 5 + votre modificateur de Constitution
- **Saving Throw Proficiencies :** Constitution et Charisma
- **Skill Proficiencies :** choisissez deux parmi Acrobatics, Arcana, Athletics, Insight, Intimidation, Perception, Religion ou Survival
- **Weapon Proficiencies :** Simple Weapons et Martial Weapons
- **Armor Training :** Light Armor, Medium Armor et Shields

#### Équipement de départ
Choisissez : **A)** Scale Mail, Shield, une Martial Weapon, cinq Javelins, un Explorer's Pack et 9 GP ; ou **B)** 150 GP.

#### Multiclassing
L'Héliarque ne peut pas être utilisé pour Multiclass.`;

const EQ = key => `Compendium.dnd5e.equipment24.Item.${key}`;
const AND = id('equipment:refonte-and');
const equipmentEntry = (key, data, sort) => ({ _id: id(`equipment:refonte-${key}`), requiresProficiency: false, group: AND, sort, ...data });

export const refonteClass = baseItem(REFONTE_CLASS, 'class', NAME, {
  img: icon('refonte-heliarque'), description: CLASS_DESCRIPTION, folder: REFONTE_FOLDERS.class, sort: 0,
  note: `Classe de la refonte (brew Homebrewery Fyjwh5_kMeJ5), à côté de l'Héliarque à Formes : elle n'utilise que les automatisations natives de dnd5e. Les Orbitals sont un compteur (Orbitals libres) ; la Surcharge se règle dans la fenêtre d'utilisation des aptitudes ; Façonnage stellaire place des pions **Module stellaire** ; les Imprégnations enchantent les objets.

La classe ne bloque pas le multiclassage : c'est à la table de le refuser.`,
  system: {
    levels: 1,
    hd: { denomination: 'd8', spent: 0, additional: '' },
    primaryAbility: { value: ['str', 'cha'], all: true },
    spellcasting: { progression: 'none', ability: '', preparation: { formula: '' } },
    wealth: '150',
    startingEquipment: [
      { _id: AND, type: 'AND', requiresProficiency: false, group: '', sort: 100000 },
      equipmentEntry('scale', { type: 'linked', count: null, key: EQ('phbarmScaleMail0') }, 200000),
      equipmentEntry('shield', { type: 'linked', count: null, key: EQ('phbarmShield0000') }, 300000),
      equipmentEntry('martial', { type: 'weapon', count: null, key: 'mar' }, 400000),
      equipmentEntry('javelins', { type: 'linked', count: 5, key: EQ('phbwepJavelin000') }, 500000),
      equipmentEntry('pack', { type: 'linked', count: null, key: EQ('phbagExplorersPa') }, 600000),
      equipmentEntry('gold', { type: 'currency', count: 9, key: 'gp' }, 700000)
    ],
    advancement: [
      { _id: id('advancement:refonte-hp'), type: 'HitPoints', configuration: {}, value: {}, name: '', hint: '' },
      trait('refonte-saves', 'Maîtrises des Saving Throws', { grants: ['saves:con', 'saves:cha'], primary: true }),
      trait('refonte-skills', 'Maîtrises de compétences', {
        primary: true,
        choices: [{ count: 2, pool: ['skills:acr', 'skills:arc', 'skills:ath', 'skills:ins', 'skills:itm', 'skills:prc', 'skills:rel', 'skills:sur'] }]
      }),
      trait('refonte-weapons', 'Maîtrises d\'armes', { grants: ['weapon:sim', 'weapon:mar'], primary: true }),
      trait('refonte-armor', 'Formation aux armures', { grants: ['armor:lgt', 'armor:med', 'armor:shl'], primary: true }),
      trait('refonte-mastery', 'Weapon Mastery', { mode: 'mastery', choices: [{ count: 2, pool: ['weapon:*'] }] }),
      ...Object.entries(byLevel).map(([level, keys]) => grant(`refonte-grant:${level}`, Number(level), keys.map(k => itemUuid(K(k))))),
      { _id: id('advancement:refonte-subclass'), type: 'Subclass', level: 3, name: 'Discipline stellaire', hint: '', configuration: {}, value: { document: null, uuid: null } },
      asi(4), asi(8), asi(12), asi(16),
      asi(19, { title: 'Epic Boon', recommendation: 'Compendium.dnd5e.feats24.Item.phbBoonofIrresis' }),
      impregnationChoice,
      scale('fusion', 'Dé de Fusion', 'dice', { 1: 'd4', 2: 'd6', 5: 'd8', 11: 'd10', 17: 'd12' }),
      scale('impregnations', 'Imprégnations connues', 'number', { 2: 3, 5: 4, 9: 5, 13: 6, 17: 7 }),
      scale('surcharge', 'Orbitals par option (1 + Surcharge)', 'number', { 1: 1, 2: 3, 5: 4, 9: 5, 13: 6, 17: 7 }),
      scale('assemblage', 'Modules par Façonnage', 'number', { 1: 1, 5: 3, 9: 4, 13: 5, 17: 6 }),
      scale('vecteur', 'Lancer orbital — Vecteur', 'distance', { 7: 10, 11: 15 }, { units: 'ft' }),
      scale('masse', 'Masse critique (Orbitals par tour)', 'number', { 1: 0, 17: 1 }),
      scale('parfaite', 'Fusion parfaite (Orbitals à l\'Initiative)', 'number', { 1: 0, 20: 6 })
    ]
  }
});
