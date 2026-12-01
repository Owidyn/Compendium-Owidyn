/**
 * Kenku (species): the Kenku language among the exotic languages, for the « Kenku, Silent One » variant. Its key is
 * kenkunien, the one the Aldraine world already uses, so a world that defines it keeps its own label.
 */
Hooks.once('init', () => {
  const exotic = CONFIG.DND5E.languages?.exotic;
  if (exotic?.children && !('kenkunien' in exotic.children)) exotic.children.kenkunien = 'Kenku';
});
