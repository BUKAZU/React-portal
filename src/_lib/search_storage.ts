import type { FiltersType } from '../components/SearchPage/filters/filter_types';

const FILTERS_KEY = 'bukazuFilters';
const PAGE_KEY = 'bukazuActivePage';

/*
 * Storage can throw in embedded contexts (blocked site data, sandboxed
 * iframes). Remembering a search is a convenience, so that never breaks it.
 */

/**
 * A search belongs to the filters its page was preset with: another search page
 * on the same site has its own. Pages without a preset share the plain key.
 */
function scopedKey(key: string, preset: FiltersType): string {
  return Object.keys(preset).length > 0
    ? `${key}:${JSON.stringify(preset)}`
    : key;
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // The search itself lives in component state.
  }
}

/** Filters that can also hold a list of ids. */
const LIST_KEYS = ['countries', 'regions', 'cities', 'properties'];

function isId(value: unknown): value is string | number {
  return typeof value === 'string' || typeof value === 'number';
}

/** A stored value as the search page can use it, or undefined if it cannot. */
function usableValue(
  key: string,
  value: unknown
): string | (string | number)[] | undefined {
  if (Array.isArray(value)) {
    const ids = LIST_KEYS.includes(key) ? value.filter(isId) : [];
    return ids.length > 0 ? ids : undefined;
  }
  // `properties` is always a list.
  return key !== 'properties' && isId(value) ? String(value) : undefined;
}

/**
 * The filters of the previous visit, or null if there are none. Values of the
 * wrong type are left out: they would break the page again on every visit.
 */
export function readStoredFilters(
  preset: FiltersType = {}
): FiltersType | null {
  try {
    const stored: unknown = JSON.parse(
      read(scopedKey(FILTERS_KEY, preset)) ?? 'null'
    );
    if (typeof stored !== 'object' || !stored || Array.isArray(stored)) {
      return null;
    }
    const filters: Record<string, unknown> = {};
    Object.entries(stored).forEach(([key, value]) => {
      const usable = usableValue(key, value);
      if (usable !== undefined) filters[key] = usable;
    });
    return filters as FiltersType;
  } catch {
    return null;
  }
}

export function storeFilters(
  filters: FiltersType,
  preset: FiltersType = {}
): void {
  store(scopedKey(FILTERS_KEY, preset), JSON.stringify(filters));
}

/** The page of the previous visit, counted from 0; the first by default. */
export function readStoredPage(preset: FiltersType = {}): number {
  return Math.max(
    0,
    parseInt(read(scopedKey(PAGE_KEY, preset)) ?? '', 10) || 0
  );
}

export function storePage(page: number, preset: FiltersType = {}): void {
  store(scopedKey(PAGE_KEY, preset), page.toString());
}
