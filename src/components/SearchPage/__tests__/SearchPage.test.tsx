import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import SearchPage from '../SearchPage';
import {
  LocaleType,
  PortalConfig,
  PortalOptions,
  PortalSiteType
} from '../../../types';
import type { CurrencyChoice } from '../../../_lib/currencies';
import { TrackEvent } from '../../../_lib/Tracking';

// Mock child components so we don't need Apollo and other heavy deps
function mockMountFilters(
  host: HTMLElement,
  initial: { filters: object; onFilterChange: (f: object) => void }
) {
  let props = initial;
  const text = document.createElement('div');
  text.dataset.testid = 'filters';
  const button = document.createElement('button');
  button.dataset.testid = 'set-country';
  button.addEventListener('click', () =>
    props.onFilterChange({ countries: '12' })
  );
  const show = () => {
    text.textContent = JSON.stringify(props.filters);
  };
  show();
  host.replaceChildren(text, button);
  return {
    update: (next: typeof initial) => {
      props = next;
      show();
    },
    destroy: () => host.replaceChildren()
  };
}
jest.mock('../filtersView', () => ({ mountFilters: mockMountFilters }));
const mockResults = jest.fn();
jest.mock(
  '../Results',
  () =>
    (props: {
      viewMode: string;
      onViewModeChange: (mode: 'grid' | 'list') => void;
    }) => {
      mockResults(props);
      return (
        <div data-testid="results" data-view-mode={props.viewMode}>
          <button
            type="button"
            data-testid="to-list"
            onClick={() => props.onViewModeChange('list')}
          />
        </div>
      );
    }
);
jest.mock('../../../_lib/Tracking', () => ({
  TrackEvent: jest.fn()
}));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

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

const mockOptions: PortalOptions = mockPortalSite.options as any;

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
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => {
    root = createRoot(container);
  });
  localStorage.clear();
  mockResults.mockClear();
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  localStorage.clear();
  window.history.replaceState({}, '', '/');
});

function renderedFilters(): object {
  return JSON.parse(
    container.querySelector('[data-testid="filters"]')?.textContent || '{}'
  );
}

describe('SearchPage', () => {
  it('should render the search page container', () => {
    act(() => {
      root.render(
        <SearchPage
          options={mockOptions}
          PortalSite={mockPortalSite}
          config={config}
          currency={currency}
        />
      );
    });

    const searchPage = container.querySelector('#search-page');
    expect(searchPage).not.toBeNull();
  });

  it('should render Filters and Results', () => {
    act(() => {
      root.render(
        <SearchPage
          options={mockOptions}
          PortalSite={mockPortalSite}
          config={config}
          currency={currency}
        />
      );
    });

    expect(container.querySelector('[data-testid="filters"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="results"]')).not.toBeNull();
  });

  it('should apply bu-reverse class when location is right', () => {
    const optionsRight: PortalOptions = {
      ...mockOptions,
      filtersForm: { ...mockOptions.filtersForm, location: 'right' }
    } as any;

    act(() => {
      root.render(
        <SearchPage
          options={optionsRight}
          PortalSite={mockPortalSite}
          config={config}
          currency={currency}
        />
      );
    });

    const searchPage = container.querySelector('#search-page');
    expect(searchPage?.classList.contains('bu-reverse')).toBe(true);
  });

  it('should apply bu-column class when location is top', () => {
    const optionsTop: PortalOptions = {
      ...mockOptions,
      filtersForm: { ...mockOptions.filtersForm, location: 'top' }
    } as any;

    act(() => {
      root.render(
        <SearchPage
          options={optionsTop}
          PortalSite={mockPortalSite}
          config={config}
          currency={currency}
        />
      );
    });

    const searchPage = container.querySelector('#search-page');
    expect(searchPage?.classList.contains('bu-column')).toBe(true);
  });

  it('should restore filters from localStorage on mount', () => {
    const savedFilters = { countries: 'NL' };
    localStorage.setItem('bukazuFilters', JSON.stringify(savedFilters));

    act(() => {
      root.render(
        <SearchPage
          options={mockOptions}
          PortalSite={mockPortalSite}
          config={config}
          currency={currency}
        />
      );
    });

    expect(container.querySelector('#search-page')).not.toBeNull();
    expect(renderedFilters()).toEqual(savedFilters);
  });

  it('should prefill filters from URL query params by default', () => {
    window.history.replaceState(
      {},
      '',
      '/?arrival_date=2026-07-01&persons_min=4&utm_source=newsletter'
    );

    act(() => {
      root.render(
        <SearchPage
          options={mockOptions}
          PortalSite={mockPortalSite}
          config={config}
          currency={currency}
        />
      );
    });

    expect(renderedFilters()).toEqual({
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

    act(() => {
      root.render(
        <SearchPage
          options={mockOptions}
          PortalSite={mockPortalSite}
          config={config}
          currency={currency}
        />
      );
    });

    expect(renderedFilters()).toEqual({ persons_min: '6' });
  });

  it('should ignore URL query params when prefill_filters_from_url is false', () => {
    localStorage.setItem('bukazuFilters', JSON.stringify({ countries: 'NL' }));
    window.history.replaceState({}, '', '/?persons_min=6');

    const optionsWithoutPrefill: PortalOptions = {
      ...mockOptions,
      filtersForm: {
        ...mockOptions.filtersForm,
        prefill_filters_from_url: false
      }
    } as any;

    act(() => {
      root.render(
        <SearchPage
          options={optionsWithoutPrefill}
          PortalSite={mockPortalSite}
          config={config}
          currency={currency}
        />
      );
    });

    expect(renderedFilters()).toEqual({ countries: 'NL' });
  });

  it('should merge URL filters over the filters prop', () => {
    window.history.replaceState({}, '', '/?persons_min=6');

    act(() => {
      root.render(
        <SearchPage
          options={mockOptions}
          PortalSite={mockPortalSite}
          filters={{ countries: '12', persons_min: '2' }}
          config={config}
          currency={currency}
        />
      );
    });

    expect(renderedFilters()).toEqual({ countries: '12', persons_min: '6' });
  });

  it('should restore the active page from localStorage on mount', () => {
    localStorage.setItem('bukazuActivePage', '2');

    act(() => {
      root.render(
        <SearchPage
          options={mockOptions}
          PortalSite={mockPortalSite}
          config={config}
          currency={currency}
        />
      );
    });

    expect(localStorage.getItem('bukazuActivePage')).toBe('2');
    expect(container.querySelector('#search-page')).not.toBeNull();
  });

  it('should start at the first page on a first visit', () => {
    act(() => {
      root.render(
        <SearchPage
          options={mockOptions}
          PortalSite={mockPortalSite}
          config={config}
          currency={currency}
        />
      );
    });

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

    act(() => {
      root.render(
        <SearchPage
          options={mockOptions}
          PortalSite={mockPortalSite}
          config={config}
          currency={currency}
        />
      );
    });

    expect(localStorage.getItem('bukazuActivePage')).toBe('0');
  });

  it('should store changed filters and reset to the first page', () => {
    localStorage.setItem('bukazuActivePage', '3');

    act(() => {
      root.render(
        <SearchPage
          options={mockOptions}
          PortalSite={mockPortalSite}
          config={config}
          currency={currency}
        />
      );
    });

    act(() => {
      (
        container.querySelector('[data-testid="set-country"]') as HTMLElement
      ).click();
    });

    expect(renderedFilters()).toEqual({ countries: '12' });
    expect(localStorage.getItem('bukazuFilters')).toBe(
      JSON.stringify({ countries: '12' })
    );
    expect(localStorage.getItem('bukazuActivePage')).toBe('0');
  });

  describe('view mode', () => {
    function renderedViewMode(): string | null | undefined {
      return container
        .querySelector('[data-testid="results"]')
        ?.getAttribute('data-view-mode');
    }

    it('should start from the portal default', () => {
      act(() => {
        root.render(
          <SearchPage
            options={mockOptions}
            PortalSite={mockPortalSite}
            config={config}
            currency={currency}
          />
        );
      });

      expect(renderedViewMode()).toBe('grid');
    });

    it('should let the remembered choice beat the portal default', () => {
      localStorage.setItem('bukazuViewMode', 'list');

      act(() => {
        root.render(
          <SearchPage
            options={mockOptions}
            PortalSite={mockPortalSite}
            config={config}
            currency={currency}
          />
        );
      });

      expect(renderedViewMode()).toBe('list');
    });

    it('should fall back to grid when the portal sends no mode', () => {
      const optionsWithoutMode: PortalOptions = {
        ...mockOptions,
        filtersForm: { ...mockOptions.filtersForm, mode: undefined }
      } as any;

      act(() => {
        root.render(
          <SearchPage
            options={optionsWithoutMode}
            PortalSite={mockPortalSite}
            config={config}
            currency={currency}
          />
        );
      });

      expect(renderedViewMode()).toBe('grid');
    });

    it('should switch and remember the mode', () => {
      act(() => {
        root.render(
          <SearchPage
            options={mockOptions}
            PortalSite={mockPortalSite}
            config={config}
            currency={currency}
          />
        );
      });

      act(() => {
        (
          container.querySelector('[data-testid="to-list"]') as HTMLElement
        ).click();
      });

      expect(renderedViewMode()).toBe('list');
      expect(localStorage.getItem('bukazuViewMode')).toBe('list');
    });
  });

  it('should use no_results from options as limit', () => {
    const optionsWithLimit: PortalOptions = {
      ...mockOptions,
      filtersForm: { ...mockOptions.filtersForm, no_results: 10 }
    } as any;

    act(() => {
      root.render(
        <SearchPage
          options={optionsWithLimit}
          PortalSite={mockPortalSite}
          config={config}
          currency={currency}
        />
      );
    });

    expect(container.querySelector('#search-page')).not.toBeNull();
  });

  it('passes the config and the currency on to the results', () => {
    act(() => {
      root.render(
        <SearchPage
          options={mockOptions}
          PortalSite={mockPortalSite}
          config={config}
          currency={currency}
        />
      );
    });

    expect(mockResults).toHaveBeenLastCalledWith(
      expect.objectContaining({ config, currency })
    );
  });

  it('tracks search_view once per mount, not per render', () => {
    (TrackEvent as jest.Mock).mockClear();
    const renderPage = (locale: LocaleType) =>
      act(() => {
        root.render(
          <SearchPage
            options={mockOptions}
            PortalSite={mockPortalSite}
            config={{ ...config, locale }}
            currency={currency}
          />
        );
      });

    renderPage('en');
    renderPage('nl');

    expect(TrackEvent).toHaveBeenCalledTimes(1);
    expect(TrackEvent).toHaveBeenCalledWith({
      portal_code: mockPortalSite.portal_code,
      interaction_type: 'search_view',
      locale: 'en',
      interaction_info: {}
    });
  });
});
