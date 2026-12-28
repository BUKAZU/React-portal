import type { CurrencyChoice } from '../../_lib/currencies';
import { el } from '../../_lib/dom';
import {
  readStoredFilters,
  readStoredPage,
  storeFilters,
  storePage
} from '../../_lib/search_storage';
import { TrackEvent } from '../../_lib/Tracking';
import { parseFiltersFromUrl } from '../../_lib/url_filters';
import {
  readStoredViewMode,
  storeViewMode,
  type ViewMode
} from '../../_lib/view_mode';
import type { PortalConfig, PortalOptions } from '../../types';
import type { PlainView } from '../CalendarPage/formParts/keyedView';
import type { AppPortalSite } from '../loadPortalSite';
import type { FiltersType } from './filters/filter_types';
import { mountFilters, type FiltersProps } from './filtersView';
import { mountResults, type ResultsProps } from './resultsView';

export interface SearchPageProps {
  options: PortalOptions;
  /** The filters to start with. */
  filters?: FiltersType;
  PortalSite: AppPortalSite;
  config: PortalConfig;
  currency: CurrencyChoice;
}

const LOCATION_CLASSES: Record<string, string> = {
  right: 'bu-reverse',
  top: 'bu-column'
};

interface InitialSearch {
  filters: FiltersType;
  /** Counted from 0. */
  activePage: number;
  fromUrl: boolean;
}

function initialSearch(
  { options }: SearchPageProps,
  preset: FiltersType
): InitialSearch {
  const prefillFromUrl = options.filtersForm.prefill_filters_from_url ?? true;
  const urlFilters = prefillFromUrl
    ? parseFiltersFromUrl(window.location.search)
    : {};
  // Filters on the URL are an explicit deep link and beat any state
  // remembered from a previous visit.
  if (Object.keys(urlFilters).length > 0) {
    return {
      filters: { ...preset, ...urlFilters },
      activePage: 0,
      fromUrl: true
    };
  }
  return {
    filters: readStoredFilters(preset) ?? preset,
    activePage: readStoredPage(preset),
    fromUrl: false
  };
}

/**
 * The search page: the filter panel and the accommodations that match. What
 * the visitor searches for is kept here, and remembered for the next visit.
 */
export function mountSearchPage(
  container: HTMLElement,
  initial: SearchPageProps
): PlainView<SearchPageProps> {
  let props = initial;
  const preset = initial.filters ?? {};
  const start = initialSearch(initial, preset);
  let { filters, activePage } = start;
  // Filters from the URL are not stored, so neither is their page: it would
  // later be applied to another search. A change by the visitor stores both.
  let remembered = !start.fromUrl;
  const { filtersForm } = initial.options;
  const limit = Number(filtersForm.no_results);
  // The visitor's remembered layout beats the portal's configured default.
  let viewMode: ViewMode = readStoredViewMode() ?? filtersForm.mode ?? 'grid';

  function goToPage(page: number): void {
    activePage = page;
    if (remembered) storePage(page, preset);
  }

  function onFilterChange(next: FiltersType): void {
    filters = next;
    remembered = true;
    storeFilters(next, preset);
    goToPage(0);
    sync();
  }

  function onPageChange(page: number): void {
    goToPage(page);
    sync();
  }

  function onViewModeChange(mode: ViewMode): void {
    viewMode = mode;
    storeViewMode(mode);
    sync();
  }

  const filtersProps = (): FiltersProps => ({
    PortalSite: props.PortalSite,
    options: props.options,
    filters,
    onFilterChange
  });

  const resultsProps = (): ResultsProps => ({
    PortalSite: props.PortalSite,
    config: props.config,
    currency: props.currency,
    filters,
    activePage,
    onPageChange,
    skip: activePage * limit,
    limit,
    viewMode,
    onViewModeChange
  });

  const filtersHost = el('div', { style: 'display: contents' });
  const resultsHost = el('div', { style: 'display: contents' });
  const root = el('div', { id: 'search-page' }, filtersHost, resultsHost);

  function syncLocation(): void {
    root.className = LOCATION_CLASSES[props.options.filtersForm.location] ?? '';
  }

  syncLocation();
  const panel = mountFilters(filtersHost, filtersProps());
  const results = mountResults(resultsHost, resultsProps());
  container.replaceChildren(root);

  function sync(): void {
    syncLocation();
    panel.update(filtersProps());
    results.update(resultsProps());
  }

  TrackEvent({
    portal_code: props.PortalSite.portal_code,
    interaction_type: 'search_view',
    locale: props.config.locale,
    interaction_info: {}
  });

  return {
    update(next) {
      props = next;
      sync();
    },
    destroy() {
      panel.destroy();
      results.destroy();
      container.replaceChildren();
    }
  };
}
