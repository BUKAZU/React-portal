import { mountResults, type ResultsProps } from '../resultsView';
import type { PlainView } from '../../CalendarPage/formParts/keyedView';
import { PortalSiteType } from '../../../types';
import { FiltersType } from '../filters/filter_types';
import type {
  AccommodationResult,
  AccommodationsResponse
} from '../../../_lib/accommodations';

jest.mock('../../../_lib/accommodations', () => ({
  fetchAccommodations: jest.fn()
}));

jest.mock('../../../_lib/Tracking', () => ({
  ...jest.requireActual('../../../_lib/Tracking'),
  TrackEvent: jest.fn()
}));

jest.mock('../../../_lib/sentry', () => ({ reportError: jest.fn() }));
jest.mock('../SingleResult', () => jest.fn());

import { fetchAccommodations } from '../../../_lib/accommodations';
import { reportError } from '../../../_lib/sentry';
import { TrackEvent } from '../../../_lib/Tracking';
import SingleResult from '../SingleResult';

const mockFetch = fetchAccommodations as jest.Mock;
const mockTrackEvent = TrackEvent as jest.Mock;
const mockSingleResult = SingleResult as jest.Mock;

const mockPortalSite: PortalSiteType = {
  options: {
    filtersForm: {
      show_city: false,
      show_region: false,
      show_country: false,
      show_persons: false,
      show_bathrooms: false,
      show_bedrooms: false,
      show_price: false,
      show_rating: false,
      no_results: 20,
      location: 'left',
      mode: 'grid',
      show: true,
      fixed_mobile: false
    },
    bookingFields: [],
    bookingForm: {
      adults_from_age: 18,
      children_allowed: false,
      children_from_age: 0,
      children_till_age: 12,
      babies_allowed: false,
      babies_till_age: 2,
      showDiscountCode: false,
      redirectUrl: null,
      redirectUrl_en: null,
      redirectUrl_nl: null,
      redirectUrl_de: null,
      redirectUrl_fr: null,
      redirectUrl_es: null,
      redirectUrl_it: null
    }
  },
  bookingFormConfiguration: {
    adults_from_age: 18,
    babies_allowed: false,
    babies_till_age: 2,
    children_allowed: false,
    children_from_age: 0,
    children_till_age: 12,
    language_selector_visible: false,
    redirect_urls: {
      nl: null,
      en: null,
      de: null,
      fr: null,
      es: null,
      it: null
    },
    show_discount_code: false,
    show_months_amount: 2,
    show_months_in_a_row_amount: 2
  },
  max_persons: 10,
  name: 'Test Portal',
  max_bedrooms: 5,
  max_bathrooms: 3,
  max_weekprice: 5000,
  portal_code: 'TEST'
};

const baseFilters: FiltersType = {};

const mockHouse: AccommodationResult = {
  id: 1,
  code: 'HOUSE1',
  name: 'Test House',
  persons: 6,
  bedrooms: 3,
  bathrooms: 2,
  description: 'Nice house',
  image_url: 'https://example.com/image.jpg',
  house_url: 'https://example.com/house',
  province: 'Noord-Holland',
  city: 'Amsterdam',
  country_name: 'Netherlands',
  minimum_week_price: 1000,
  rating: 4.5
};

function responseWith(items: AccommodationResult[]): AccommodationsResponse {
  return {
    items,
    meta: { total_count: items.length, limit: 10, skip: 0 }
  };
}

const defaultProps: ResultsProps = {
  filters: baseFilters,
  PortalSite: mockPortalSite,
  config: {
    locale: 'en',
    portalCode: 'TEST',
    objectCode: '',
    apiUrl: 'https://api.bukazu.com/graphql'
  },
  currency: {
    currency: undefined,
    setCurrency: jest.fn(),
    allowed: ['EUR'],
    multiCurrency: false
  },
  limit: 10,
  skip: 0,
  onPageChange: jest.fn(),
  activePage: 1,
  viewMode: 'grid',
  onViewModeChange: jest.fn()
};

let container: HTMLDivElement;
let view: PlainView<ResultsProps> | null = null;

const $ = <T extends Element = HTMLElement>(selector: string) =>
  container.querySelector(selector) as T;
const results = () =>
  Array.from(container.querySelectorAll('[data-testid="single-result"]'));
const loading = () => $('.bu-results-status > svg');
const errorMessage = () => $('.bu-results-status .bukazu-error-message');

/** Lets the answers to the requests come in; works with fake timers too. */
async function settle() {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

/** Mounts the results, or updates them when they are there already. */
function renderResults(props = defaultProps) {
  if (view) view.update(props);
  else view = mountResults(container, props);
}

async function renderResultsAndSettle(props = defaultProps) {
  renderResults(props);
  await settle();
}

function unmount() {
  view?.destroy();
  view = null;
}

beforeEach(() => {
  (window as { __localeId__?: string }).__localeId__ = 'en';
  container = document.body.appendChild(document.createElement('div'));
  jest.clearAllMocks();
  mockFetch.mockReset().mockResolvedValue(responseWith([]));
  mockSingleResult
    .mockReset()
    .mockImplementation(
      ({ result, currency }) =>
        `<div data-testid="single-result">${result.name} ${currency}</div>`
    );
});

afterEach(() => {
  unmount();
  container.remove();
});

describe('mountResults', () => {
  it('should render loading indicator while the request is in flight', () => {
    mockFetch.mockReturnValue(new Promise(() => {}));

    renderResults();

    expect(loading()).not.toBeNull();
  });

  it('should render error component when the request fails', async () => {
    mockFetch.mockRejectedValue(new Error('Search request failed (500)'));

    await renderResultsAndSettle();

    expect(errorMessage().textContent).toContain('Search request failed (500)');
    expect(loading()).toBeNull();
  });

  it('should wrap a non-Error rejection in an Error', async () => {
    mockFetch.mockRejectedValue('boom');

    await renderResultsAndSettle();

    expect(errorMessage().textContent).toContain('A search request failed');
  });

  it('should ignore a response or failure that lands after unmount', async () => {
    let resolveFirst: (value: AccommodationsResponse) => void = () => {};
    let rejectSecond: (reason: Error) => void = () => {};
    mockFetch
      .mockImplementationOnce(
        () => new Promise((resolve) => (resolveFirst = resolve))
      )
      .mockImplementationOnce(
        () => new Promise((_, reject) => (rejectSecond = reject))
      );

    renderResults();
    unmount();
    resolveFirst(responseWith([mockHouse]));
    await settle();
    renderResults();
    unmount();
    rejectSecond(new Error('late'));
    await settle();

    expect(container.innerHTML).toBe('');
    expect(reportError).not.toHaveBeenCalled();
  });

  it('should show no-results message when no accommodation matches', async () => {
    await renderResultsAndSettle();

    const noResults = container.querySelector('.bu-noresults');
    expect(noResults).not.toBeNull();
    expect(container.querySelector('[data-testid="single-result"]')).toBeNull();
  });

  it('should render a SingleResult for each accommodation returned', async () => {
    mockFetch.mockResolvedValue(
      responseWith([mockHouse, { ...mockHouse, id: 2 }])
    );

    await renderResultsAndSettle();

    const results = container.querySelectorAll('[data-testid="single-result"]');
    expect(results).toHaveLength(2);
  });

  it('should request the search endpoint with the portal code, locale and pagination', async () => {
    await renderResultsAndSettle();

    expect(mockFetch).toHaveBeenCalledWith(
      expect.objectContaining({
        apiUrl: 'https://api.bukazu.com/graphql',
        locale: 'en',
        portalCode: 'TEST',
        params: expect.objectContaining({ limit: '10', skip: '0' })
      })
    );
  });

  it('should ask for prices when both arrival and departure dates are set', async () => {
    await renderResultsAndSettle({
      ...defaultProps,
      filters: { arrival_date: '2026-01-15', departure_date: '2026-01-22' }
    });

    expect(mockFetch.mock.calls[0][0].params).toMatchObject({
      starts_at: '2026-01-15',
      ends_at: '2026-01-22',
      no_nights_min: '7'
    });
  });

  it('should not ask for prices when no period is selected', async () => {
    await renderResultsAndSettle();

    expect(mockFetch.mock.calls[0][0].params).not.toHaveProperty('starts_at');
  });

  it('should abort the in-flight request when the filters change', async () => {
    await renderResultsAndSettle();

    const firstSignal: AbortSignal = mockFetch.mock.calls[0][0].signal;
    expect(firstSignal.aborted).toBe(false);

    await renderResultsAndSettle({
      ...defaultProps,
      filters: { persons_min: '4' }
    });

    expect(firstSignal.aborted).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('should not re-request when the parent re-renders with equal filters', async () => {
    await renderResultsAndSettle();
    await renderResultsAndSettle({ ...defaultProps, filters: {} });

    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('should go to the last page when the asked page no longer exists', async () => {
    const onPageChange = jest.fn();
    mockFetch.mockResolvedValue({
      items: [],
      meta: { total_count: 15, limit: 10, skip: 60 }
    });

    await renderResultsAndSettle({
      ...defaultProps,
      activePage: 6,
      skip: 60,
      onPageChange
    });

    expect(onPageChange.mock.calls).toEqual([[1]]);
    expect(container.querySelector('.bu-noresults')).toBeNull();
    expect(loading()).not.toBeNull();
  });

  it('should stay on the last page when that has no results either', async () => {
    const onPageChange = jest.fn();
    mockFetch.mockResolvedValue({
      items: [],
      meta: { total_count: 15, limit: 10, skip: 10 }
    });

    await renderResultsAndSettle({
      ...defaultProps,
      activePage: 1,
      skip: 10,
      onPageChange
    });

    expect(onPageChange).not.toHaveBeenCalled();
    expect(container.querySelector('.bu-noresults')).not.toBeNull();
  });

  it('should render paginator twice (top and bottom)', async () => {
    mockFetch.mockResolvedValue(responseWith([mockHouse]));

    await renderResultsAndSettle();

    const paginators = container.querySelectorAll('.bu-paginator');
    expect(paginators).toHaveLength(2);
  });

  it('should pass on the page chosen in the paginator', async () => {
    const onPageChange = jest.fn();
    mockFetch.mockResolvedValue({
      items: [mockHouse],
      meta: { total_count: 30, limit: 10, skip: 0 }
    });

    await renderResultsAndSettle({ ...defaultProps, onPageChange });
    container
      .querySelectorAll<HTMLButtonElement>('[data-page-button]')[2]
      .click();

    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  describe('with a multi-currency portal', () => {
    const inCurrency = (currency: string): ResultsProps => ({
      ...defaultProps,
      currency: {
        currency,
        // As the app does it: the choice comes back with the props.
        setCurrency: (next) => renderResults(inCurrency(next)),
        allowed: ['EUR', 'USD'],
        multiCurrency: true
      }
    });
    const choose = (currency: string) => {
      const select = $<HTMLSelectElement>('select');
      select.value = currency;
      select.dispatchEvent(new Event('change'));
    };

    it('keeps the same currency selector while loading and after a failure', async () => {
      await renderResultsAndSettle(inCurrency('EUR'));
      const select = $('select');
      select.focus();
      let fail: (reason: Error) => void = () => {};
      mockFetch.mockReturnValue(new Promise((_, reject) => (fail = reject)));

      choose('USD');
      expect(loading()).not.toBeNull();
      expect($('select')).toBe(select);

      fail(new Error('no prices in USD'));
      await settle();
      expect(errorMessage()).not.toBeNull();
      expect($('select')).toBe(select);
      expect(document.activeElement).toBe(select);
    });

    it('requests the search with the selected currency and refetches on change', async () => {
      mockFetch.mockResolvedValue(responseWith([mockHouse]));
      await renderResultsAndSettle(inCurrency('EUR'));
      expect(mockFetch.mock.calls[0][0].params).toMatchObject({
        currency: 'EUR'
      });

      choose('USD');
      await settle();

      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(mockFetch.mock.calls[1][0].params).toMatchObject({
        currency: 'USD'
      });
      expect(results()[0].textContent).toBe('Test House USD');
    });

    it('shows the prices in the currency of the answer', async () => {
      const answer = responseWith([mockHouse]);
      mockFetch.mockResolvedValue({
        ...answer,
        meta: { ...answer.meta, currency: 'GBP' }
      });
      await renderResultsAndSettle(inCurrency('EUR'));

      expect(results()[0].textContent).toBe('Test House GBP');
    });
  });

  it('should not send a currency on a single-currency portal', async () => {
    await renderResultsAndSettle();

    expect(mockFetch.mock.calls[0][0].params).not.toHaveProperty('currency');
    expect(container.querySelector('.bu-currency-selector')).toBeNull();
  });

  it('should show the view mode and pass on another one', async () => {
    const onViewModeChange = jest.fn();
    await renderResultsAndSettle({
      ...defaultProps,
      viewMode: 'list',
      onViewModeChange
    });

    expect(container.querySelector('#results')?.className).toBe('list');

    const gridButton = container.querySelector(
      '.bu-view-toggle button[aria-label="Grid view"]'
    ) as HTMLButtonElement;
    expect(gridButton.getAttribute('aria-pressed')).toBe('false');

    gridButton.click();

    expect(onViewModeChange).toHaveBeenCalledWith('grid');
  });

  describe('updating in place', () => {
    const twoHouses = () =>
      responseWith([mockHouse, { ...mockHouse, id: 2, name: 'Other' }]);

    it('keeps the elements when only the view mode changes', async () => {
      mockFetch.mockResolvedValue({
        ...twoHouses(),
        meta: { total_count: 30, limit: 10, skip: 10 }
      });
      await renderResultsAndSettle();
      const before = results();
      const button = $<HTMLButtonElement>('[data-page-button]');
      button.focus();

      await renderResultsAndSettle({ ...defaultProps, viewMode: 'list' });

      expect($('#results').className).toBe('list');
      expect(results()).toEqual(before);
      results().forEach((node, index) => expect(node).toBe(before[index]));
      expect(document.activeElement).toBe(button);
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('keeps results that are also in the next answer, in the new order', async () => {
      mockFetch.mockResolvedValue(twoHouses());
      await renderResultsAndSettle();
      const [first, second] = results();

      const answer = twoHouses();
      mockFetch.mockResolvedValue({
        ...answer,
        items: [...answer.items].reverse()
      });
      await renderResultsAndSettle({
        ...defaultProps,
        filters: { persons_min: '4' }
      });

      expect(results()[0]).toBe(second);
      expect(results()[1]).toBe(first);
    });

    it('replaces the results by the spinner while loading', async () => {
      mockFetch.mockResolvedValue(twoHouses());
      await renderResultsAndSettle();
      mockFetch.mockReturnValue(new Promise(() => {}));

      renderResults({ ...defaultProps, filters: { persons_min: '4' } });
      const spinner = loading();
      expect(spinner).not.toBeNull();
      expect(results()).toHaveLength(0);
      expect($('.bu-paginator')).toBeNull();

      renderResults({ ...defaultProps, filters: { persons_min: '5' } });
      expect(loading()).toBe(spinner);
    });

    it('shows a result once when the answer has it twice', async () => {
      mockFetch.mockResolvedValue(responseWith([mockHouse, mockHouse]));
      await renderResultsAndSettle();

      expect(results()).toHaveLength(1);
    });
  });

  it('should ask again in another language', async () => {
    await renderResultsAndSettle();
    await renderResultsAndSettle({
      ...defaultProps,
      config: { ...defaultProps.config, locale: 'nl' }
    });

    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(mockFetch.mock.calls[1][0].locale).toBe('nl');
  });

  it.each([[''], [{}], [{ items: [] }], [{ meta: { total_count: 0 } }]])(
    'should show and report an answer that is not complete: %j',
    async (answer) => {
      mockFetch.mockResolvedValue(answer);
      await renderResultsAndSettle();

      expect(errorMessage()).not.toBeNull();
      expect(loading()).toBeNull();
      expect(reportError).toHaveBeenCalledTimes(1);
    }
  );

  it('should report an answer it cannot draw, without its message', async () => {
    const broken = new Error('x is undefined');
    mockFetch.mockResolvedValue(responseWith([mockHouse]));
    mockSingleResult.mockImplementation(() => {
      throw broken;
    });
    await renderResultsAndSettle();

    expect(reportError).toHaveBeenCalledWith(broken);
    expect(errorMessage().textContent).not.toContain('x is undefined');
    expect(results()).toHaveLength(0);

    // The toolbar still works.
    renderResults({ ...defaultProps, viewMode: 'list' });
    expect($('#results').className).toBe('list');
  });

  describe('search tracking', () => {
    const searched: FiltersType = {
      arrival_date: '2026-07-01',
      departure_date: '2026-07-08',
      persons_min: '4',
      bedrooms_min: '2',
      extra_search: 'sea view'
    };

    beforeEach(() => {
      jest.useFakeTimers();
      mockFetch.mockResolvedValue({
        items: [mockHouse],
        meta: { total_count: 42, limit: 10, skip: 0 }
      });
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    function waitForDebounce() {
      jest.advanceTimersByTime(1000);
    }

    it('tracks a search once its filters have settled for a second', async () => {
      await renderResultsAndSettle({ ...defaultProps, filters: searched });
      expect(mockTrackEvent).not.toHaveBeenCalled();

      waitForDebounce();

      expect(mockTrackEvent).toHaveBeenCalledTimes(1);
      expect(mockTrackEvent).toHaveBeenCalledWith({
        portal_code: 'TEST',
        locale: 'en',
        interaction_type: 'search',
        interaction_info: {
          arrival: '2026-07-01',
          departure: '2026-07-08',
          persons: 4,
          filters: { bedrooms_min: '2' },
          result_count: 42
        }
      });
    });

    it('only tracks the last of quickly changing filters', async () => {
      await renderResultsAndSettle({
        ...defaultProps,
        filters: { persons_min: '2' }
      });
      await renderResultsAndSettle({ ...defaultProps, filters: searched });
      waitForDebounce();

      expect(mockTrackEvent).toHaveBeenCalledTimes(1);
      expect(mockTrackEvent.mock.calls[0][0].interaction_info.persons).toBe(4);
    });

    it('does not track going back to the tracked search within the debounce', async () => {
      await renderResultsAndSettle({ ...defaultProps, filters: searched });
      waitForDebounce();
      await renderResultsAndSettle({
        ...defaultProps,
        filters: { persons_min: '2' }
      });
      await renderResultsAndSettle({ ...defaultProps, filters: searched });
      waitForDebounce();

      expect(mockTrackEvent).toHaveBeenCalledTimes(1);
    });

    it('does not track paging through the same search again', async () => {
      await renderResultsAndSettle({ ...defaultProps, filters: searched });
      waitForDebounce();
      await renderResultsAndSettle({
        ...defaultProps,
        filters: searched,
        skip: 10,
        activePage: 2
      });
      waitForDebounce();

      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(mockTrackEvent).toHaveBeenCalledTimes(1);
    });

    it('keeps the debounce running while paging', async () => {
      await renderResultsAndSettle({ ...defaultProps, filters: searched });
      jest.advanceTimersByTime(600);
      mockFetch.mockResolvedValue({
        items: [mockHouse],
        meta: { total_count: 43, limit: 10, skip: 10 }
      });
      await renderResultsAndSettle({
        ...defaultProps,
        filters: { ...searched },
        skip: 10,
        activePage: 2
      });
      jest.advanceTimersByTime(400);

      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(mockTrackEvent).toHaveBeenCalledTimes(1);
      expect(
        mockTrackEvent.mock.calls[0][0].interaction_info.result_count
      ).toBe(43);
    });

    it('tracks a settled search once its response arrives', async () => {
      let resolve: (value: unknown) => void = () => {};
      mockFetch.mockReturnValue(new Promise((r) => (resolve = r)));

      await renderResultsAndSettle({ ...defaultProps, filters: searched });
      waitForDebounce();
      expect(mockTrackEvent).not.toHaveBeenCalled();

      resolve({
        items: [mockHouse],
        meta: { total_count: 7, limit: 10, skip: 0 }
      });
      await settle();

      expect(mockTrackEvent).toHaveBeenCalledTimes(1);
      expect(
        mockTrackEvent.mock.calls[0][0].interaction_info.result_count
      ).toBe(7);
    });

    it('does not track a search that was left within a second', async () => {
      await renderResultsAndSettle({ ...defaultProps, filters: searched });
      unmount();
      waitForDebounce();

      expect(mockTrackEvent).not.toHaveBeenCalled();
    });

    it('does not track a failed search', async () => {
      mockFetch.mockRejectedValue(new Error('Search request failed (500)'));

      await renderResultsAndSettle({ ...defaultProps, filters: searched });
      waitForDebounce();

      expect(mockTrackEvent).not.toHaveBeenCalled();
    });
  });
});
