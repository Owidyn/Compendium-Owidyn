/**
 * dnd5e's usage windows, in the Héliarque's colours. The one of Manifestation orbitale shows the Forms around their
 * star instead of a drop-down list, which stays in the form: dnd5e reads the Form from it.
 */
import { FORMS, FORM_HINTS, FORM_ICONS, WINDOW_CLASSES, flagsOf, meta, orrery } from './util.mjs';

/** Windows whose Form was just changed: redrawn by dnd5e at each change, they give the focus back to the chosen Form. */
const changed = new WeakSet();

function dress(app, element) {
  if (!flagsOf(app.item).key) return;
  element.classList.remove('theme-light');
  element.classList.add(...WINDOW_CLASSES);
}

function showForms(app, element) {
  const select = element.querySelector('select[name="summons.profile"]');
  if (!select || (meta(app.activity).role !== 'manifest')) return;
  const formOf = option => Object.keys(FORMS).find(form => option.textContent.trim().endsWith(FORMS[form]));
  const options = [...select.options].map(option => ({ value: option.value, checked: option.selected, form: formOf(option) }));
  if (options.some(o => !o.form)) return;
  const group = select.closest('.form-group');
  group.hidden = true;
  // The radio buttons belong to no form: only the list is submitted.
  group.insertAdjacentHTML('afterend', orrery(options.map(o => ({ ...o, label: FORMS[o.form], img: FORM_ICONS[o.form], hint: FORM_HINTS[o.form] })),
    `name="${app.id}-form" form="${app.id}-orrery"`));
  const orbits = group.nextElementSibling;
  orbits.addEventListener('change', event => {
    event.stopPropagation();
    changed.add(app);
    select.value = event.target.value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  if (changed.delete(app)) orbits.querySelector('input:checked')?.focus();
}

export function registerWindows() {
  Hooks.on('renderActivityUsageDialog', dress);
  Hooks.on('renderSummonUsageDialog', showForms);
}
