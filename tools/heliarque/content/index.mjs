import { CLASS_FEATURES, FOLDERS, heliarqueClass, manifestation } from './heliarque.mjs';
import { FORM_ACTORS } from './forms.mjs';
import { MODULE_ID } from './helpers.mjs';
import { SUBCLASS_FEATURES, soothingStar } from './soothing-star.mjs';
import { TECHNIQUES } from './techniques.mjs';
import { REFONTE_FEATURES, REFONTE_FOLDERS, REFONTE_IMPREGNATIONS, REFONTE_MODULE, refonteClass } from './refonte.mjs';
import { REFONTE_SUBCLASSES, REFONTE_SUBCLASS_FEATURES } from './refonte-disciplines.mjs';

/**
 * Folders of the Classes compendium, as for the other classes: Héliarque holds the class, Class Features, the techniques
 * and the folder of the subclass (Soothing Star: the subclass and its Subclass Features). Solar gold, like the class.
 */
const folder = (_id, name, sort, parent = null, color = '#b8860b') => ({
  _id, name, type: 'Item', folder: parent, sorting: 'm', sort, color, description: '',
  flags: { [MODULE_ID]: { heliarque: { folder: true } } },
  _stats: { compendiumSource: null, duplicateSource: null, exportSource: null, coreVersion: '14.367', systemId: 'dnd5e', systemVersion: '6.0.6', createdTime: null, modifiedTime: null, lastModifiedBy: null }
});

export function allContent() {
  return {
    items: [
      heliarqueClass, ...CLASS_FEATURES, manifestation, ...TECHNIQUES, soothingStar, ...SUBCLASS_FEATURES,
      // Héliarque (refonte): the class of the Homebrewery rework, beside the Forms version.
      refonteClass, ...REFONTE_FEATURES, ...REFONTE_IMPREGNATIONS, ...REFONTE_SUBCLASSES, ...REFONTE_SUBCLASS_FEATURES
    ],
    actors: [...FORM_ACTORS, REFONTE_MODULE],
    folders: [
      folder(FOLDERS.class, 'Héliarque', 200000),
      folder(FOLDERS.features, 'Class Features', 100, FOLDERS.class),
      folder(FOLDERS.techniques, 'Techniques stellaires (sorts)', 200, FOLDERS.class),
      folder(FOLDERS.subclass, 'Soothing Star', 300, FOLDERS.class),
      folder(FOLDERS.subclassFeatures, 'Subclass Features', 100, FOLDERS.subclass),
      // Solar orange for the rework.
      ...[
        [REFONTE_FOLDERS.class, 'Héliarque (refonte)', 200500, null],
        [REFONTE_FOLDERS.features, 'Class Features', 100, REFONTE_FOLDERS.class],
        [REFONTE_FOLDERS.impregnations, 'Imprégnations stellaires', 200, REFONTE_FOLDERS.class],
        [REFONTE_FOLDERS.soothing, 'Soothing Star', 300, REFONTE_FOLDERS.class],
        [REFONTE_FOLDERS.soothingFeatures, 'Subclass Features', 100, REFONTE_FOLDERS.soothing],
        [REFONTE_FOLDERS.cruel, 'Cruel Sun', 400, REFONTE_FOLDERS.class],
        [REFONTE_FOLDERS.cruelFeatures, 'Subclass Features', 100, REFONTE_FOLDERS.cruel]
      ].map(([_id, name, sort, parent]) => folder(_id, name, sort, parent, '#c8641e'))
    ]
  };
}
