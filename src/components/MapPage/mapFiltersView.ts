/** The filters above the campground map: the type of pitch and what it has. */
import { t } from '../../intl';
import type { MapAccommodation } from '../../_lib/camping_map';
import { el } from '../../_lib/dom';

export interface MapFilters {
  /** Object codes; a pitch of any of these fits. */
  types: string[];
  /** Property ids; a pitch has to have all of these. */
  properties: number[];
}

export const NO_FILTERS: MapFilters = { types: [], properties: [] };

const has = ({ properties }: MapAccommodation, id: number) =>
  properties.some((property) => property.id === id && property.value === 'y');

/** The object codes of the accommodations that fit the filters. */
export function fittingTypes(
  accommodations: MapAccommodation[],
  { types, properties }: MapFilters
): Set<string> {
  return new Set(
    accommodations
      .filter(
        (accommodation) =>
          (!types.length || types.includes(accommodation.object_code)) &&
          properties.every((id) => has(accommodation, id))
      )
      .map(({ object_code }) => object_code)
  );
}

/**
 * What some of the accommodations have and others do not, by name. A property
 * they all share tells nothing apart. Amounts and options are left out: the
 * API sends those without a text to show.
 */
function telling(accommodations: MapAccommodation[]): Map<number, string> {
  const names = new Map<number, string>();
  accommodations.forEach(({ properties }) =>
    properties.forEach(({ id, name }) => names.set(id, name))
  );
  return new Map(
    [...names]
      .filter(([id]) => {
        const count = accommodations.filter((one) => has(one, id)).length;
        return count > 0 && count < accommodations.length;
      })
      .sort(([, a], [, b]) => a.localeCompare(b))
  );
}

/** Null when there is nothing to choose between. */
export function createMapFilters(
  accommodations: MapAccommodation[],
  initial: MapFilters,
  onChange: (filters: MapFilters) => void
): HTMLElement | null {
  if (accommodations.length < 2) return null;

  const option = (label: string, checked: boolean) => {
    const input = el('input', { type: 'checkbox' });
    input.checked = checked;
    return { input, node: el('label', {}, input, label) };
  };
  const types = accommodations.map(({ object_code, name }) => ({
    value: object_code,
    ...option(name, initial.types.includes(object_code))
  }));
  const properties = [...telling(accommodations)].map(([id, name]) => ({
    value: id,
    ...option(name, initial.properties.includes(id))
  }));
  const all = [...types, ...properties];

  const group = (title: string, options: { node: HTMLElement }[]) =>
    options.length > 0 &&
    el(
      'fieldset',
      {},
      el('legend', {}, title),
      ...options.map(({ node }) => node)
    );
  const summary = el('summary', {});
  const clear = el(
    'button',
    { type: 'button', class: 'bu-map-tool' },
    t('clear_filters')
  );
  const node = el(
    'details',
    { class: 'bu-map-filters' },
    summary,
    group(t('map_filter_type'), types),
    group(t('map_filter_properties'), properties),
    clear
  );

  function showCount(): void {
    const count = all.filter(({ input }) => input.checked).length;
    summary.textContent = count ? `${t('filters')} (${count})` : t('filters');
    clear.hidden = !count;
  }

  function change(): void {
    showCount();
    onChange({
      types: types.filter(({ input }) => input.checked).map((o) => o.value),
      properties: properties
        .filter(({ input }) => input.checked)
        .map((o) => o.value)
    });
  }

  node.addEventListener('change', change);
  clear.addEventListener('click', () => {
    all.forEach(({ input }) => {
      input.checked = false;
    });
    // The button goes away, and the focus with it.
    summary.focus();
    change();
  });
  showCount();
  node.open = all.some(({ input }) => input.checked);
  return node;
}
