import { t } from '../../intl';
import {
  fetchAccommodations,
  type AccommodationResult,
  type AccommodationsResponse
} from '../../_lib/accommodations';
import type { CurrencyChoice } from '../../_lib/currencies';
import { el } from '../../_lib/dom';
import { keyedChildren, type KeyedChild } from '../../_lib/keyed_children';
import { buildSearchParams } from '../../_lib/search_params';
import { searchInfo } from '../../_lib/search_tracking';
import { TrackEvent } from '../../_lib/Tracking';
import type { ViewMode } from '../../_lib/view_mode';
import { whenChanged } from '../../_lib/when_changed';
import type { PortalConfig, PortalSiteType } from '../../types';
import type { PlainView } from '../CalendarPage/formParts/keyedView';
import { mountCurrencySelector } from '../currencySelectorView';
import { createApiError, createCrashError } from '../Error/apiErrorView';
import { loadingIcon } from '../icons/plain';
import type { FiltersType } from './filters/filter_types';
import { mountPaginator, type PaginatorProps } from './paginatorView';
import SingleResult from './SingleResult';
import { mountViewToggle, type ViewToggleProps } from './viewToggleView';

const SEARCH_TRACKING_DELAY = 1000;

export interface ResultsProps {
  filters: FiltersType;
  PortalSite: PortalSiteType;
  config: PortalConfig;
  currency: CurrencyChoice;
  limit: number;
  skip: number;
  onPageChange: (page: number) => void;
  /** Counted from 0. */
  activePage: number;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
}

interface SearchTracker {
  /** The search on screen. Only other filters make it a new search. */
  search: (props: ResultsProps) => void;
  /** The number of results, or null while they are being requested. */
  setCount: (count: number | null) => void;
  stop: () => void;
}

/**
 * Tracks a search once its filters have been the same for a second and its
 * results are in. Paging or switching currency is the same search, so neither
 * restarts the wait.
 */
function trackSearches(): SearchTracker {
  let latest: ResultsProps;
  let count: number | null = null;
  let tracked: string | null = null;
  /** Filters that settled and wait for their number of results. */
  let settled: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const whenSearchChanged = whenChanged();

  function track(): void {
    if (settled === null || count === null) return;
    tracked = settled;
    settled = null;
    const { config, filters } = latest;
    TrackEvent({
      portal_code: config.portalCode,
      locale: config.locale,
      interaction_type: 'search',
      interaction_info: searchInfo(filters, count)
    });
  }

  function stop(): void {
    clearTimeout(timer);
    settled = null;
  }

  return {
    search(props) {
      latest = props;
      const { portalCode, locale } = props.config;
      const key = JSON.stringify(props.filters);
      whenSearchChanged([key, portalCode, locale], () => {
        stop();
        if (key === tracked) return;
        timer = setTimeout(() => {
          settled = key;
          track();
        }, SEARCH_TRACKING_DELAY);
      });
    },
    setCount(next) {
      count = next;
      track();
    },
    stop
  };
}

/** An element for a view to live in that has no box of its own. */
function createHost(): HTMLDivElement {
  return el('div', { style: 'display: contents' });
}

/**
 * The accommodations that match the filters, one page at a time, below a
 * toolbar with the currency and the layout.
 */
export function mountResults(
  container: HTMLElement,
  initial: ResultsProps
): PlainView<ResultsProps> {
  let props = initial;
  /** What is on screen; null while loading and after a failure. */
  let response: AccommodationsResponse | null = null;
  let controller = new AbortController();
  const tracker = trackSearches();
  const whenRequestChanged = whenChanged();

  function createResult(): KeyedChild<AccommodationResult> {
    const node = createHost();
    let shown = '';
    return {
      node,
      sync(result) {
        const html = SingleResult({
          result,
          options: props.PortalSite.options.filtersForm,
          currency: response?.meta.currency ?? props.currency.currency
        });
        if (html === shown) return;
        shown = html;
        node.innerHTML = html;
      }
    };
  }

  const toggleProps = (): ViewToggleProps => ({
    mode: props.viewMode,
    onChange: props.onViewModeChange
  });
  const paginatorProps = (): PaginatorProps => ({
    totalCount: response?.meta.total_count ?? 0,
    activePage: props.activePage,
    limit: props.limit,
    onPageChange: props.onPageChange
  });

  const currencyHost = createHost();
  const toggleHost = createHost();
  // Always there: a visitor whose search fails in one currency has to be able
  // to choose another, and the select keeps the focus while results load.
  const toolbar = el(
    'div',
    { class: 'bu-results-toolbar' },
    currencyHost,
    toggleHost
  );
  const spinner = loadingIcon();
  const status = el('div', { class: 'bu-results-status' });
  const topHost = createHost();
  const itemsHost = createHost();
  const bottomHost = createHost();
  const root = el('div', { id: 'results' }, toolbar);

  const currency = mountCurrencySelector(currencyHost, props.currency);
  const toggle = mountViewToggle(toggleHost, toggleProps());
  const paginators = [topHost, bottomHost].map((host) =>
    mountPaginator(host, paginatorProps())
  );
  const showItems = keyedChildren(itemsHost, createResult);

  /** Replaces everything below the toolbar. */
  function show(...nodes: Node[]): void {
    while (toolbar.nextSibling) toolbar.nextSibling.remove();
    root.append(...nodes);
  }

  function showStatus(node: Element): void {
    response = null;
    status.replaceChildren(node);
    show(status);
  }

  function syncResults({ items }: AccommodationsResponse): void {
    paginators.forEach((paginator) => paginator.update(paginatorProps()));
    // By id, as each result is kept under its own.
    const byId = new Map(items.map((item) => [item.id, item]));
    const results = Array.from(byId.values());
    showItems(Array.from(byId.keys())).forEach((child, index) =>
      child.sync(results[index])
    );
  }

  function drawResponse(next: AccommodationsResponse): void {
    const { activePage, limit, onPageChange } = props;
    // A remembered page can be past the end by now. Without results there may
    // be no page buttons either, so go to the last page there is.
    const { total_count } = next.meta;
    const lastPage = Math.ceil(total_count / limit) - 1;
    if (next.items.length === 0 && total_count > 0 && lastPage < activePage) {
      onPageChange(lastPage);
      return;
    }

    response = next;
    syncResults(next);
    const noResults = el('div', { class: 'bu-noresults' }, t('no_results'));
    show(
      topHost,
      ...(next.items.length === 0 ? [noResults] : []),
      itemsHost,
      bottomHost
    );
    tracker.setCount(total_count);
  }

  function showResponse(next: AccommodationsResponse): void {
    try {
      drawResponse(next);
    } catch (reason) {
      // An answer the results cannot be drawn from. No error boundary sees
      // this one, and its message means nothing to the visitor.
      showStatus(createCrashError(reason));
    }
  }

  function load(params: Record<string, string>): void {
    controller.abort();
    controller = new AbortController();
    const { signal } = controller;
    const { apiUrl, locale, portalCode } = props.config;
    tracker.setCount(null);
    if (status.firstChild !== spinner || !status.parentNode) {
      showStatus(spinner);
    }

    // An aborted request was superseded by a newer one; its result is stale.
    fetchAccommodations({ apiUrl, locale, portalCode, params, signal }).then(
      (next) => {
        if (!signal.aborted) showResponse(next);
      },
      (reason: unknown) => {
        if (signal.aborted) return;
        showStatus(
          createApiError(
            reason instanceof Error
              ? reason
              : new Error('A search request failed')
          )
        );
      }
    );
  }

  function sync(): void {
    const { filters, config, limit, skip, viewMode } = props;
    root.className = viewMode;
    currency.update(props.currency);
    toggle.update(toggleProps());
    tracker.search(props);

    const params = buildSearchParams(filters, {
      limit,
      skip,
      currency: props.currency.currency
    });
    const { apiUrl, locale, portalCode } = config;
    whenRequestChanged(
      [apiUrl, locale, portalCode, JSON.stringify(params)],
      () => load(params)
    );
    if (response) syncResults(response);
  }

  sync();
  container.replaceChildren(root);

  return {
    update(next) {
      props = next;
      sync();
    },
    destroy() {
      controller.abort();
      tracker.stop();
      [currency, toggle, ...paginators].forEach((view) => view.destroy());
      container.replaceChildren();
    }
  };
}
