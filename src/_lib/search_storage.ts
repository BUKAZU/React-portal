import type { FiltersType } from '../components/SearchPage/filters/filter_types';

const FILTERS_KEY = 'bukazuFilters';
const PAGE_KEY = 'bukazuActivePage';

/*
 * Storage can throw in embedded contexts (blocked site data, sandboxed
 * iframes). Remembering a search is a convenience, so that never breaks it.
 */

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

/** The filters of the previous visit, or null without usable ones. */
export function readStoredFilters(): FiltersType | null {
  try {
    const stored: unknown = JSON.parse(read(FILTERS_KEY) ?? 'null');
    return typeof stored === 'object' && !Array.isArray(stored)
      ? (stored as FiltersType | null)
      : null;
  } catch {
    return null;
  }
}

export function storeFilters(filters: FiltersType): void {
  store(FILTERS_KEY, JSON.stringify(filters));
}

/** The page of the previous visit, counted from 0; the first by default. */
export function readStoredPage(): number {
  return Math.max(0, parseInt(read(PAGE_KEY) ?? '', 10) || 0);
}

export function storePage(page: number): void {
  store(PAGE_KEY, page.toString());
}
