import { mountSearchPage, type SearchPageProps } from '../searchPageView';
import type { FiltersProps } from '../filtersView';
import type { ResultsProps } from '../resultsView';
import type { PlainView } from '../../CalendarPage/formParts/keyedView';
import { PortalConfig, PortalOptions, PortalSiteType } from '../../../types';
import type { CurrencyChoice } from '../../../_lib/currencies';
import { TrackEvent } from '../../../_lib/Tracking';

// The panel and the results have their own tests.
const mockFilters = jest.fn();
const mockResults = jest.fn();
const mockDestroyed = jest.fn();
function mockMount(name: string, seen: jest.Mock) {
  return (host: HTMLElement, initial: unknown) => {
    seen(initial);
    host.innerHTML = `<div data-testid="${name}"></div>`;
    return { update: seen, destroy: () => mockDestroyed(name) };
  };
}
jest.mock('../filtersView', () => ({
  mountFilters: (host: HTMLElement, props: unknown) =>
    mockMount('filters', mockFilters)(host, props)
}));
jest.mock('../resultsView', () => ({
  mountResults: (host: HTMLElement, props: unknown) =>
    mockMount('results', mockResults)(host, props)
}));
jest.mock('../../../_lib/Tracking', () => ({
  TrackEvent: jest.fn()
}));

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
  max_weekprice: 5000
};

const mockOptions = mockPortalSite.options;

const optionsWith = (
  filtersForm: Partial<PortalOptions['filtersForm']>
): PortalOptions => ({
  ...mockOptions,
  filtersForm: { ...mockOptions.filtersForm, ...filtersForm }
});

const config: PortalConfig = {
  locale: 'en',
  portalCode: 'TEST',
  objectCode: '',
  apiUrl: 'https://api.example.com'
};
const currency: CurrencyChoice = {
  currency: undefined,
  setCurrency: jest.fn(),
  allowed: ['EUR'],
  multiCurrency: false
};

let container: HTMLDivElement;
let view: PlainView<SearchPageProps>;

const defaultProps: SearchPageProps = {
  options: mockOptions,
  PortalSite: mockPortalSite,
  config,
  currency
};

function render(props: Partial<SearchPageProps> = {}) {
  view = mountSearchPage(container, { ...defaultProps, ...props });
}

const filtersProps = (): FiltersProps => mockFilters.mock.lastCall![0];
const resultsProps = (): ResultsProps => mockResults.mock.lastCall![0];

beforeEach(() => {
  container = document.body.appendChild(document.createElement('div'));
  localStorage.clear();
  jest.clearAllMocks();
});

afterEach(() => {
  view.destroy();
  container.remove();
  localStorage.clear();
  window.history.replaceState({}, '', '/');
});

describe('mountSearchPage', () => {
  it('should render the search page container', () => {
    render();

    const searchPage = container.querySelector('#search-page');
    expect(searchPage).not.toBeNull();
  });

  it('should render Filters and Results', () => {
    render();

    expect(container.querySelector('[data-testid="filters"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="results"]')).not.toBeNull();
  });

  it('should apply bu-reverse class when location is right', () => {
    const optionsRight = optionsWith({ location: 'right' });

    render({ options: optionsRight });

    const searchPage = container.querySelector('#search-page');
    expect(searchPage?.classList.contains('bu-reverse')).toBe(true);
  });

  it('should apply bu-column class when location is top', () => {
    const optionsTop = optionsWith({ location: 'top' });

    render({ options: optionsTop });

    const searchPage = container.querySelector('#search-page');
    expect(searchPage?.classList.contains('bu-column')).toBe(true);
  });

  it('should restore filters from localStorage on mount', () => {
    const savedFilters = { countries: 'NL' };
    localStorage.setItem('bukazuFilters', JSON.stringify(savedFilters));

    render();

    expect(container.querySelector('#search-page')).not.toBeNull();
    expect(filtersProps().filters).toEqual(savedFilters);
  });

  it('should prefill filters from URL query params by default', () => {
    window.history.replaceState(
      {},
      '',
      '/?arrival_date=2026-07-01&persons_min=4&utm_source=newsletter'
    );

    render();

    expect(filtersProps().filters).toEqual({
      arrival_date: '2026-07-01',
      persons_min: '4'
    });
  });

  it('should let URL query params beat saved localStorage filters', () => {
    localStorage.setItem(
      'bukazuFilters',
      JSON.stringify({ countries: 'NL', persons_min: '2' })
    );
    window.history.replaceState({}, '', '/?persons_min=6');

    render();

    expect(filtersProps().filters).toEqual({ persons_min: '6' });
  });

  it('should ignore URL query params when prefill_filters_from_url is false', () => {
    localStorage.setItem('bukazuFilters', JSON.stringify({ countries: 'NL' }));
    window.history.replaceState({}, '', '/?persons_min=6');

    const optionsWithoutPrefill = optionsWith({
      prefill_filters_from_url: false
    });

    render({ options: optionsWithoutPrefill });

    expect(filtersProps().filters).toEqual({ countries: 'NL' });
  });

  it('should merge URL filters over the filters prop', () => {
    window.history.replaceState({}, '', '/?persons_min=6');

    render({ filters: { countries: '12', persons_min: '2' } });

    expect(filtersProps().filters).toEqual({
      countries: '12',
      persons_min: '6'
    });
  });

  it('should restore the active page from localStorage on mount', () => {
    localStorage.setItem('bukazuActivePage', '2');

    render();

    expect(localStorage.getItem('bukazuActivePage')).toBe('2');
    // From the start, so the first page is not asked for in vain.
    expect(mockResults.mock.calls[0][0]).toMatchObject({
      activePage: 2,
      skip: 40
    });
  });

  it('should start at the first page on a first visit', () => {
    render();

    expect(mockResults.mock.calls[0][0]).toMatchObject({
      activePage: 0,
      skip: 0
    });
    expect(mockResults.mock.lastCall![0]).toMatchObject({
      activePage: 0,
      skip: 0
    });
  });

  it('should start at the first page when the stored page is not a number', () => {
    localStorage.setItem('bukazuActivePage', 'nonsense');

    render();

    expect(resultsProps()).toMatchObject({ activePage: 0, skip: 0 });
  });

  it('should store changed filters and reset to the first page', () => {
    localStorage.setItem('bukazuActivePage', '3');

    render();

    mockResults.mockClear();
    filtersProps().onFilterChange({ countries: '12' });

    // In one go: the old page of the new filters is never asked for.
    expect(mockResults).toHaveBeenCalledTimes(1);
    expect(resultsProps()).toMatchObject({
      filters: { countries: '12' },
      activePage: 0
    });

    expect(filtersProps().filters).toEqual({ countries: '12' });
    expect(localStorage.getItem('bukazuFilters')).toBe(
      JSON.stringify({ countries: '12' })
    );
    expect(localStorage.getItem('bukazuActivePage')).toBe('0');
  });

  describe('view mode', () => {
    it('should start from the portal default', () => {
      render();

      expect(resultsProps().viewMode).toBe('grid');
    });

    it('should let the remembered choice beat the portal default', () => {
      localStorage.setItem('bukazuViewMode', 'list');

      render();

      expect(resultsProps().viewMode).toBe('list');
    });

    it('should fall back to grid when the portal sends no mode', () => {
      const optionsWithoutMode = optionsWith({ mode: undefined });

      render({ options: optionsWithoutMode });

      expect(resultsProps().viewMode).toBe('grid');
    });

    it('should switch and remember the mode', () => {
      render();

      resultsProps().onViewModeChange('list');

      expect(resultsProps().viewMode).toBe('list');
      expect(localStorage.getItem('bukazuViewMode')).toBe('list');
    });
  });

  it('should use no_results from options as limit', () => {
    const optionsWithLimit = optionsWith({ no_results: 10 });

    render({ options: optionsWithLimit });

    expect(resultsProps().limit).toBe(10);
  });

  it('passes the config and the currency on to the results', () => {
    render();

    expect(mockResults).toHaveBeenLastCalledWith(
      expect.objectContaining({ config, currency })
    );
  });

  it('tracks search_view once per mount, not per update', () => {
    render();
    view.update({ ...defaultProps, config: { ...config, locale: 'nl' } });

    expect(resultsProps().config.locale).toBe('nl');
    expect(TrackEvent).toHaveBeenCalledTimes(1);
    expect(TrackEvent).toHaveBeenCalledWith({
      portal_code: mockPortalSite.portal_code,
      interaction_type: 'search_view',
      locale: 'en',
      interaction_info: {}
    });
  });

  it('keeps the search and the elements when the props change', () => {
    render();
    const page = container.querySelector('#search-page');
    filtersProps().onFilterChange({ countries: '12' });
    resultsProps().onPageChange(2);

    view.update({
      ...defaultProps,
      filters: { countries: '99' },
      options: optionsWith({ location: 'right' })
    });

    expect(container.querySelector('#search-page')).toBe(page);
    expect(page!.className).toBe('bu-reverse');
    expect(resultsProps()).toMatchObject({
      filters: { countries: '12' },
      activePage: 2
    });
  });

  it('goes to another page and remembers it', () => {
    render();
    resultsProps().onPageChange(2);

    expect(resultsProps()).toMatchObject({ activePage: 2, skip: 40 });
    expect(localStorage.getItem('bukazuActivePage')).toBe('2');
  });

  it('does not remember the page of filters from the URL', () => {
    window.history.replaceState({}, '', '/?persons_min=6');
    render();
    resultsProps().onPageChange(2);

    expect(resultsProps().activePage).toBe(2);
    expect(localStorage).toHaveLength(0);

    // Once the visitor changes a filter, both are remembered.
    filtersProps().onFilterChange({ persons_min: '6', countries: '12' });
    resultsProps().onPageChange(1);
    view.destroy();
    window.history.replaceState({}, '', '/');
    render();

    expect(resultsProps()).toMatchObject({
      filters: { persons_min: '6', countries: '12' },
      activePage: 1
    });
  });

  it('remembers the search of each preset apart', () => {
    render({ filters: { countries: '1' } });
    filtersProps().onFilterChange({ countries: '1', persons_min: '4' });
    resultsProps().onPageChange(2);
    view.destroy();

    render({ filters: { countries: '2' } });
    expect(resultsProps()).toMatchObject({
      filters: { countries: '2' },
      activePage: 0
    });
    view.destroy();

    render({ filters: { countries: '1' } });
    expect(resultsProps()).toMatchObject({
      filters: { countries: '1', persons_min: '4' },
      activePage: 2
    });
  });

  it('cleans up its parts', () => {
    render();
    view.destroy();

    expect(mockDestroyed.mock.calls).toEqual([['filters'], ['results']]);
    expect(container.innerHTML).toBe('');
  });
});
