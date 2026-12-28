import { t } from '../../intl';
import type { PortalOptions } from '../../types';
import {
  activeFilters,
  hasFilterValue,
  type ResolvedField
} from '../../_lib/active_filters';
import { el } from '../../_lib/dom';
import { keyedChildren, type KeyedChild } from '../../_lib/keyed_children';
import { applyFilterChange } from '../../_lib/location_filters';
import type { PlainView } from '../CalendarPage/formParts/keyedView';
import { closeIcon, slidersIcon } from '../icons/plain';
import type { AppPortalSite } from '../loadPortalSite';
import { mountActiveFilters } from './activeFiltersView';
import { mountField } from './fieldView';
import type { FieldProps, FiltersType } from './filters/filter_types';
import { isLabelableField, resolveFieldOptions } from './filters/helper';

export interface FiltersProps {
  filters: FiltersType;
  onFilterChange: (filters: FiltersType) => void;
  PortalSite: AppPortalSite;
  options: PortalOptions;
}

const PANEL_ID = 'bu-filters-panel';

/** An element for a view to live in that has no box of its own. */
function createHost(): HTMLDivElement {
  return el('div', { style: 'display: contents' });
}

/**
 * Adds or removes an element. One that is already there is left alone: adding
 * it again would take the focus away.
 */
function toggle(
  node: ChildNode,
  shown: boolean,
  add: (node: ChildNode) => void
): void {
  if (!shown) node.remove();
  else if (!node.parentNode) add(node);
}

/**
 * The filter panel of the search page, with the button that opens it on narrow
 * containers. There it is either a block that folds open under an inline button
 * (default) or, with `fixed_mobile`, a bottom sheet opened from a floating pill
 * button that sits over the results.
 */
export function mountFilters(
  container: HTMLElement,
  initial: FiltersProps
): PlainView<FiltersProps> {
  let props = initial;
  let open = false;
  /** The controls that are in the list now, by field id. */
  const controls = new Map<string, PlainView<FieldProps>>();

  /** The configured fields, each id once: the controls are kept per id. */
  function resolveFields(): ResolvedField[] {
    const byId = new Map<string, ResolvedField>();
    (props.options.searchFields ?? []).forEach((field) => {
      if (byId.has(field.id)) return;
      const options = resolveFieldOptions(field, props.PortalSite);
      byId.set(field.id, { ...field, options });
    });
    return Array.from(byId.values());
  }

  // Setting or clearing a filter also keeps country > region > city consistent.
  function saveFilters(key: string, value: string | null): void {
    const optionsById = new Map(
      resolveFields().map(({ id, options }) => [id, options])
    );
    props.onFilterChange(
      applyFilterChange(props.filters, key, value, optionsById)
    );
  }

  function createField(id: string): KeyedChild<ResolvedField> {
    const labelId = `${id}-label`;
    const label = el('label', { id: labelId });
    const host = createHost();
    return {
      node: el('div', { class: 'bu-field', id: `field-${id}` }, label, host),
      sync(field) {
        label.textContent = field.label;
        // Chips and radios have no single control to point `for` at; they name
        // their group with aria-labelledby instead.
        if (isLabelableField(field)) label.htmlFor = id;
        else label.removeAttribute('for');

        const { filters } = props;
        const fieldProps: FieldProps = {
          field,
          labelId,
          filters,
          value: String((filters as Record<string, unknown>)[id] ?? ''),
          onChange: saveFilters
        };
        const control = controls.get(id);
        if (control) control.update(fieldProps);
        else controls.set(id, mountField(host, fieldProps));
      }
    };
  }

  const sliders = slidersIcon();
  const openText = document.createTextNode('');
  const badge = el('span', { class: 'bu-badge' });
  const openButton = el(
    'button',
    { type: 'button', 'aria-controls': PANEL_ID },
    openText
  );
  const backdrop = el('button', {
    type: 'button',
    class: 'bu-filters-backdrop',
    'data-testid': 'filters-backdrop'
  });
  const title = el('span', { class: 'filters-title' });
  const closeButton = el(
    'button',
    { type: 'button', class: 'filters-close' },
    closeIcon(18)
  );
  const pillsHost = createHost();
  const fieldsHost = createHost();
  const applyButton = el('button', {
    type: 'button',
    class: 'bu-filters-apply'
  });
  const panel = el(
    'div',
    { id: PANEL_ID },
    el('div', { class: 'filters-header' }, title, closeButton),
    pillsHost,
    fieldsHost
  );
  const showFields = keyedChildren(fieldsHost, createField);

  function pillsProps(fields: ResolvedField[]) {
    return {
      items: activeFilters(props.filters, fields),
      onRemove: (key: string) => saveFilters(key, null),
      onClear: () => props.onFilterChange({})
    };
  }
  const pills = mountActiveFilters(pillsHost, pillsProps(resolveFields()));

  function sync(): void {
    const { filtersForm } = props.options;
    const fixedMobile = Boolean(filtersForm.fixed_mobile);
    const fields = resolveFields();
    const active = pillsProps(fields);
    const values = props.filters as Record<string, unknown>;

    openButton.className = fixedMobile ? 'bu-filters-fab' : 'filters-button';
    openButton.setAttribute('aria-expanded', String(open));
    openText.data = t('filters');
    toggle(sliders, fixedMobile, (node) => openButton.prepend(node));
    badge.textContent = String(active.items.length);
    toggle(badge, active.items.length > 0, (node) => openButton.append(node));

    backdrop.setAttribute('aria-label', t('close'));
    toggle(backdrop, fixedMobile && open, (node) => openButton.after(node));

    panel.className = [
      (filtersForm.show ?? true)
        ? `filters filters-${filtersForm.location}`
        : 'filters-hidden',
      fixedMobile && 'bu-filters-sheet',
      open && 'showOnMobile'
    ]
      .filter(Boolean)
      .join(' ');
    title.textContent = t('filters');
    closeButton.setAttribute('aria-label', t('close'));
    applyButton.textContent = t('show_results');
    toggle(applyButton, fixedMobile, (node) => panel.append(node));

    pills.update(active);
    // A chosen filter lives in the pills above; its control leaves the list.
    const openFields = fields.filter(({ id }) => !hasFilterValue(values[id]));
    const openIds = openFields.map(({ id }) => id);
    showFields(openIds).forEach((field, index) =>
      field.sync(openFields[index])
    );
    dropControls((id) => !openIds.includes(id));
  }

  function dropControls(gone: (id: string) => boolean): void {
    controls.forEach((control, id) => {
      if (!gone(id)) return;
      control.destroy();
      controls.delete(id);
    });
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') setOpen(false);
  }

  function setOpen(next: boolean): void {
    open = next;
    if (open) document.addEventListener('keydown', onKeyDown);
    else document.removeEventListener('keydown', onKeyDown);
    sync();
  }

  openButton.addEventListener('click', () => setOpen(!open));
  [backdrop, closeButton, applyButton].forEach((button) =>
    button.addEventListener('click', () => setOpen(false))
  );

  container.replaceChildren(openButton, panel);
  sync();

  return {
    update(next) {
      props = next;
      sync();
    },
    destroy() {
      document.removeEventListener('keydown', onKeyDown);
      pills.destroy();
      dropControls(() => true);
      container.replaceChildren();
    }
  };
}
