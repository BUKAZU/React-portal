import {
  hasFilterValue,
  type ResolvedOption
} from '../../../_lib/active_filters';
import { includesId } from '../../../_lib/location_filters';
import type { Field, FieldProps, FiltersType } from './filter_types';

export function createNumberArray(max_number: number): number[] {
  return Array.from({ length: max_number + 1 }, (v, k) => k);
}

export function createPriceArray(max_price: number): number[] {
  let rounded = Math.ceil(max_price / 100);
  return Array.from({ length: rounded + 1 }, (v, k) => k * 100);
}

/** Numeric filters the API may type oddly; they always render as a select. */
const NUMERIC_SELECT_FIELDS = [
  'persons_min',
  'persons_max',
  'bedrooms_min',
  'bathrooms_min',
  'weekprice_max'
];
const VALID_TYPES = ['select', 'list', 'radio', 'number', 'date'];

/** Field types rendered by a single form control that a `<label for>` can target. */
const LABELABLE_TYPES = ['select', 'number', 'date', 'text'];

/**
 * The control a field renders as: its API type, except that numeric fields
 * with an unknown type fall back to a select; anything else unknown is text.
 */
export function resolveFieldType(field: Pick<Field, 'id' | 'type'>): string {
  if (VALID_TYPES.includes(field.type)) return field.type;
  return NUMERIC_SELECT_FIELDS.includes(field.id) ? 'select' : 'text';
}

/** Whether the field renders one control with `id={field.id}` for its label to point at. */
export function isLabelableField(field: Pick<Field, 'id' | 'type'>): boolean {
  return LABELABLE_TYPES.includes(resolveFieldType(field));
}

/** Filter ids whose options may still come from the legacy house-derived facets. */
const FACET_FIELDS = ['countries', 'cities', 'regions'];

/**
 * The options a filter field offers: the API-supplied list, else a generated
 * numeric range (`max`), else the legacy facet list on the portal site.
 */
export function resolveFieldOptions(
  field: Field,
  facets: Record<string, unknown>
): ResolvedOption[] {
  if (field.options) {
    return field.options;
  }
  if (field.max !== undefined) {
    return field.id === 'weekprice_max'
      ? createPriceArray(field.max)
      : createNumberArray(field.max);
  }
  if (FACET_FIELDS.includes(field.id)) {
    const facet = facets[field.id];
    return Array.isArray(facet) ? (facet as ResolvedOption[]) : [];
  }
  return [];
}

/** An option in the one shape the filter controls work with. */
export interface FilterOption {
  id: string;
  name: string;
  country_id?: string;
  region?: string;
}

/**
 * The options with text ids, each id once: the controls are kept per id.
 * Of doubles the first one counts, as in the rest of the filter code.
 */
export function toFilterOptions(options: ResolvedOption[]): FilterOption[] {
  const byId = new Map<string, FilterOption>();
  options.forEach((option) => {
    const id = String(typeof option === 'object' ? option.id : option);
    if (byId.has(id)) return;
    byId.set(
      id,
      typeof option === 'object' ? { ...option, id } : { id, name: id }
    );
  });
  return Array.from(byId.values());
}

/** Whether countries are chosen and the option is in none of them. */
export function isOutsideCountries(
  option: FilterOption,
  { countries }: FiltersType
): boolean {
  return hasFilterValue(countries) && !includesId(countries, option.country_id);
}

/** Names a group of controls after its visible label, else after the field. */
export function nameGroup(
  group: HTMLElement,
  { field, labelId }: Pick<FieldProps, 'field' | 'labelId'>
): void {
  if (labelId) {
    group.setAttribute('aria-labelledby', labelId);
    group.removeAttribute('aria-label');
  } else {
    group.removeAttribute('aria-labelledby');
    group.setAttribute('aria-label', field.label ?? field.id);
  }
}
