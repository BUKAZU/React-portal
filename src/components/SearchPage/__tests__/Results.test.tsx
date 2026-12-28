import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import Results from '../Results';
import { useCurrencyChoice } from '../../useCurrencyChoice';
import type { SettingsCurrencies } from '../../../_lib/currencies';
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

jest.mock(
  '../SingleResult',
  () => () => '<div data-testid="single-result"></div>'
);
jest.mock('../../icons/loading.svg', () => () => <svg data-testid="loading" />);
jest.mock('../../Error', () => ({
  ApiError: () => <div data-testid="api-error" />
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

import { fetchAccommodations } from '../../../_lib/accommodations';
import { TrackEvent } from '../../../_lib/Tracking';

const mockFetch = fetchAccommodations as jest.Mock;
const mockTrackEvent = TrackEvent as jest.Mock;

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

const defaultProps: React.ComponentProps<typeof Results> = {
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
  activePage: 1
};

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

function renderResults(props = defaultProps) {
  act(() => {
    root.render(<Results {...props} />);
  });
}

async function renderResultsAndSettle(props = defaultProps) {
  renderResults(props);
  await act(async () => {
    await Promise.resolve();
  });
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => {
    root = createRoot(container);
  });
  jest.clearAllMocks();
  mockFetch.mockResolvedValue(responseWith([]));
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

describe('Results', () => {
  it('should render loading indicator while the request is in flight', () => {
    mockFetch.mockReturnValue(new Promise(() => {}));

    renderResults();

    expect(container.querySelector('[data-testid="loading"]')).not.toBeNull();
  });

  it('should render error component when the request fails', async () => {
    mockFetch.mockRejectedValue(new Error('Search request failed (500)'));

    await renderResultsAndSettle();

    expect(container.querySelector('[data-testid="api-error"]')).not.toBeNull();
  });

  it('should wrap a non-Error rejection in an Error', async () => {
    mockFetch.mockRejectedValue('boom');

    await renderResultsAndSettle();

    expect(container.querySelector('[data-testid="api-error"]')).not.toBeNull();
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
    act(() => {
      root.unmount();
    });
    await act(async () => {
      resolveFirst(responseWith([mockHouse]));
      await Promise.resolve();
    });

    act(() => {
      root = createRoot(container);
    });
    renderResults();
    act(() => {
      root.unmount();
    });
    await act(async () => {
      rejectSecond(new Error('late'));
      await Promise.resolve();
    });

    // Nothing rendered into an unmounted root; recreate for afterEach.
    expect(container.querySelector('[data-testid="single-result"]')).toBeNull();
    expect(container.querySelector('[data-testid="api-error"]')).toBeNull();
    act(() => {
      root = createRoot(container);
    });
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
    expect(container.querySelector('[data-testid="loading"]')).not.toBeNull();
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
    act(() => {
      container
        .querySelectorAll<HTMLButtonElement>('[data-page-button]')[2]
        .click();
    });

    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  describe('with a multi-currency portal', () => {
    const currencies: SettingsCurrencies = {
      multi_currency: true,
      default: 'EUR',
      allowed: ['EUR', 'USD']
    };

    function ResultsWithCurrencies(props: typeof defaultProps) {
      return <Results {...props} currency={useCurrencyChoice(currencies)} />;
    }

    async function renderWithCurrencies(props = defaultProps) {
      act(() => {
        root.render(<ResultsWithCurrencies {...props} />);
      });
      await act(async () => {
        await Promise.resolve();
      });
    }

    afterEach(() => {
      window.localStorage.clear();
    });

    it('renders the currency selector', async () => {
      await renderWithCurrencies();

      expect(container.querySelector('.bu-currency-selector')).not.toBeNull();
    });

    it('keeps the same currency selector while loading and after a failure', async () => {
      await renderWithCurrencies();
      const select = container.querySelector('select')!;
      let fail: (reason: Error) => void = () => {};
      mockFetch.mockReturnValue(new Promise((_, reject) => (fail = reject)));

      act(() => {
        select.value = 'USD';
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });
      expect(container.querySelector('[data-testid="loading"]')).not.toBeNull();
      expect(container.querySelector('select')).toBe(select);

      await act(async () => fail(new Error('no prices in USD')));
      expect(
        container.querySelector('[data-testid="api-error"]')
      ).not.toBeNull();
      expect(container.querySelector('select')).toBe(select);
    });

    it('requests the search with the selected currency and refetches on change', async () => {
      await renderWithCurrencies();

      expect(mockFetch.mock.calls[0][0].params).toMatchObject({
        currency: 'EUR'
      });

      await act(async () => {
        const select = container.querySelector('select')!;
        select.value = 'USD';
        select.dispatchEvent(new Event('change', { bubbles: true }));
        await Promise.resolve();
      });

      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(mockFetch.mock.calls[1][0].params).toMatchObject({
        currency: 'USD'
      });
    });
  });

  it('should not send a currency on a single-currency portal', async () => {
    await renderResultsAndSettle();

    expect(mockFetch.mock.calls[0][0].params).not.toHaveProperty('currency');
    expect(container.querySelector('.bu-currency-selector')).toBeNull();
  });

  it('should prefer the viewMode prop and render the toggle when it can change', async () => {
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

    act(() => {
      gridButton.click();
    });

    expect(onViewModeChange).toHaveBeenCalledWith('grid');
  });

  it('should render no toggle when the mode cannot change', async () => {
    await renderResultsAndSettle();

    expect(container.querySelector('.bu-view-toggle')).toBeNull();
  });

  it('should apply the mode from PortalSite options as a CSS class on #results', async () => {
    const listPortalSite = {
      ...mockPortalSite,
      options: {
        ...mockPortalSite.options,
        filtersForm: {
          ...mockPortalSite.options.filtersForm,
          mode: 'list' as const
        }
      }
    };

    await renderResultsAndSettle({
      ...defaultProps,
      PortalSite: listPortalSite
    });

    const resultsDiv = container.querySelector('#results');
    expect(resultsDiv?.className).toBe('list');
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
      act(() => {
        jest.advanceTimersByTime(1000);
      });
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
      act(() => {
        jest.advanceTimersByTime(600);
      });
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
      act(() => {
        jest.advanceTimersByTime(400);
      });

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

      await act(async () => {
        resolve({
          items: [mockHouse],
          meta: { total_count: 7, limit: 10, skip: 0 }
        });
      });

      expect(mockTrackEvent).toHaveBeenCalledTimes(1);
      expect(
        mockTrackEvent.mock.calls[0][0].interaction_info.result_count
      ).toBe(7);
    });

    it('does not track a failed search', async () => {
      mockFetch.mockRejectedValue(new Error('Search request failed (500)'));

      await renderResultsAndSettle({ ...defaultProps, filters: searched });
      waitForDebounce();

      expect(mockTrackEvent).not.toHaveBeenCalled();
    });
  });
});
