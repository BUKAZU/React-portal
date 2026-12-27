import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import App from '../App';
import { AppContext } from '../AppContext';
import { loadPortalSite } from '../loadPortalSite';

// Mock the Loading SVG so Jest can import it without a transformer
jest.mock('../icons/loading.svg', () => () => <svg data-testid="loading" />);

jest.mock('../loadPortalSite', () => ({
  loadPortalSite: jest.fn()
}));

// Mock heavy child components
jest.mock('../SearchPage/SearchPage', () => () => (
  <div data-testid="search-page" />
));
const mockCalendarPage = jest.fn();
jest.mock('../CalendarPage/calendarPageView', () => ({
  mountCalendarPage: (node: HTMLElement, props: unknown) => {
    mockCalendarPage(props);
    node.innerHTML = '<div data-testid="calendar-page"></div>';
    return { update: mockCalendarPage, destroy: () => node.replaceChildren() };
  }
}));
jest.mock('../ReviewsPage/ReviewsPageMount', () => () => (
  <div data-testid="reviews-page" />
));
jest.mock('../ArticlesPage/ArticlesPageMount', () => () => (
  <div data-testid="articles-page" />
));
jest.mock('../MapPage/MapPage', () => () => {
  const { useCurrency } = jest.requireActual('../CurrencyContext');
  return <div data-testid="map-page">{useCurrency().currency}</div>;
});
jest.mock('../SafeBooking', () => () => '<div class="safe-booking"></div>');
jest.mock('../Error', () => ({
  ApiError: ({ errors }: { errors?: Array<{ message: string }> }) => (
    <div data-testid="api-error">{errors?.[0]?.message}</div>
  )
}));
jest.mock(
  '../ErrorBoundary',
  () =>
    ({ children }: { children: React.ReactNode }) => (
      <div data-testid="error-boundary">{children}</div>
    )
);

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const mockedLoadPortalSite = loadPortalSite as jest.Mock;

const fullColors = {
  discount: '#111111',
  cell: '#222222',
  arrival: '#333333',
  booked: '#444444',
  departure: '#555555',
  button: '#666666',
  button_cta: '#777777'
};

function makePortalSite(colorsConfiguration = fullColors): any {
  return {
    portal_code: 'TEST',
    options: {},
    colorsConfiguration,
    bookingFormConfiguration: {},
    max_persons: 0,
    name: 'Portal',
    max_bedrooms: 0,
    max_bathrooms: 0,
    max_weekprice: 0
  };
}

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => {
    root = createRoot(container);
  });
  jest.clearAllMocks();
  // Reset any CSS custom properties on the root element
  const rootElement = document.documentElement;
  [
    '--bukazu-discount',
    '--bukazu-cell',
    '--bukazu-arrival',
    '--bukazu-booked',
    '--bukazu-departure',
    '--bukazu-button',
    '--bukazu-button_cta'
  ].forEach((prop) => rootElement.style.removeProperty(prop));
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

async function renderApp(
  objectCode = '',
  pageType?: string,
  colorsConfiguration = fullColors
) {
  mockedLoadPortalSite.mockResolvedValue(makePortalSite(colorsConfiguration));

  await act(async () => {
    root.render(
      <AppContext.Provider
        value={{
          locale: 'en',
          portalCode: 'TEST',
          objectCode,
          apiUrl: 'https://api.example.com/graphql'
        }}
      >
        <App locale="en" pageType={pageType} />
      </AppContext.Provider>
    );
  });

  await act(async () => {
    await Promise.resolve();
  });
}

// ---------------------------------------------------------------------------
// Theming: CSS custom properties
// ---------------------------------------------------------------------------

describe('App theming — CSS custom properties', () => {
  it('sets all CSS variables from a full colorsConfiguration', async () => {
    await renderApp();

    const style = document.documentElement.style;
    expect(style.getPropertyValue('--bukazu-discount')).toBe(
      fullColors.discount
    );
    expect(style.getPropertyValue('--bukazu-cell')).toBe(fullColors.cell);
    expect(style.getPropertyValue('--bukazu-arrival')).toBe(fullColors.arrival);
    expect(style.getPropertyValue('--bukazu-booked')).toBe(fullColors.booked);
    expect(style.getPropertyValue('--bukazu-departure')).toBe(
      fullColors.departure
    );
    expect(style.getPropertyValue('--bukazu-button')).toBe(fullColors.button);
    expect(style.getPropertyValue('--bukazu-button_cta')).toBe(
      fullColors.button_cta
    );
  });

  it('sets CSS variables to empty string when colorsConfiguration values are empty strings', async () => {
    const partialColors = {
      discount: '',
      cell: '',
      arrival: '',
      booked: '',
      departure: '',
      button: '',
      button_cta: ''
    };

    await renderApp('', undefined, partialColors);

    const style = document.documentElement.style;
    // setProperty('--var', '') removes the property in jsdom
    expect(style.getPropertyValue('--bukazu-discount')).toBe('');
    expect(style.getPropertyValue('--bukazu-cell')).toBe('');
    expect(style.getPropertyValue('--bukazu-arrival')).toBe('');
    expect(style.getPropertyValue('--bukazu-booked')).toBe('');
    expect(style.getPropertyValue('--bukazu-departure')).toBe('');
    expect(style.getPropertyValue('--bukazu-button')).toBe('');
    expect(style.getPropertyValue('--bukazu-button_cta')).toBe('');
  });

  it('sets only the provided CSS variables when some colors are missing', async () => {
    const sparseColors = {
      discount: '#aabbcc',
      cell: '',
      arrival: '',
      booked: '',
      departure: '',
      button: '',
      button_cta: ''
    };

    await renderApp('', undefined, sparseColors);

    const style = document.documentElement.style;
    expect(style.getPropertyValue('--bukazu-discount')).toBe('#aabbcc');
  });
});

// ---------------------------------------------------------------------------
// Loading / error states
// ---------------------------------------------------------------------------

describe('App loading and error states', () => {
  it('renders the loading icon while the query is in flight', async () => {
    mockedLoadPortalSite.mockImplementation(() => new Promise(() => undefined));

    await act(async () => {
      root.render(
        <AppContext.Provider
          value={{ locale: 'en', portalCode: 'TEST', objectCode: '' }}
        >
          <App locale="en" />
        </AppContext.Provider>
      );
    });

    expect(container.querySelector('[data-testid="loading"]')).not.toBeNull();
  });

  it('wraps a rejection that is not an Error', async () => {
    mockedLoadPortalSite.mockRejectedValue('boom');

    await act(async () => {
      root.render(
        <AppContext.Provider
          value={{ locale: 'en', portalCode: 'TEST', objectCode: '' }}
        >
          <App locale="en" />
        </AppContext.Provider>
      );
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(container.querySelector('[data-testid="api-error"]')).not.toBeNull();
  });

  it.each(['success', 'failure'])(
    'ignores a late %s after unmounting',
    async (outcome) => {
      let settle: () => void = () => undefined;
      mockedLoadPortalSite.mockImplementation(
        () =>
          new Promise((resolve, reject) => {
            settle = () =>
              outcome === 'success'
                ? resolve(makePortalSite())
                : reject(new Error('late'));
          })
      );
      const element = document.createElement('div');
      const other = createRoot(element);

      await act(async () => {
        other.render(
          <AppContext.Provider
            value={{ locale: 'en', portalCode: 'TEST', objectCode: '' }}
          >
            <App locale="en" />
          </AppContext.Provider>
        );
      });
      act(() => other.unmount());
      await act(async () => {
        settle();
      });

      expect(element.innerHTML).toBe('');
    }
  );

  it('renders ApiError when the query fails', async () => {
    mockedLoadPortalSite.mockRejectedValue(new Error('Network error'));

    await act(async () => {
      root.render(
        <AppContext.Provider
          value={{ locale: 'en', portalCode: 'TEST', objectCode: '' }}
        >
          <App locale="en" />
        </AppContext.Provider>
      );
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(container.querySelector('[data-testid="api-error"]')).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Page routing
// ---------------------------------------------------------------------------

describe('App page routing', () => {
  it('mounts the calendar page and renders SafeBooking when objectCode is set and pageType is not reviews', async () => {
    await renderApp('OBJ001');

    expect(
      container.querySelector('[data-testid="calendar-page"]')
    ).not.toBeNull();
    expect(mockCalendarPage).toHaveBeenCalledWith({
      portalSite: makePortalSite(),
      config: {
        apiUrl: 'https://api.example.com/graphql',
        locale: 'en',
        portalCode: 'TEST',
        objectCode: 'OBJ001'
      },
      currency: expect.objectContaining({ multiCurrency: false })
    });
    expect(container.querySelector('.safe-booking')).not.toBeNull();
  });

  it('renders ReviewsPage when objectCode is set and pageType is reviews', async () => {
    await renderApp('OBJ001', 'reviews');

    expect(
      container.querySelector('[data-testid="reviews-page"]')
    ).not.toBeNull();
    expect(container.querySelector('[data-testid="calendar-page"]')).toBeNull();
  });

  it('renders the articles page without loading search or booking fields', async () => {
    await renderApp('', 'articles');
    expect(
      container.querySelector('[data-testid="articles-page"]')
    ).not.toBeNull();
    expect(mockedLoadPortalSite).toHaveBeenCalledWith(
      expect.objectContaining({ isSearchPage: false, isBookingPage: false })
    );
  });

  it('renders the campground map with the booking form settings', async () => {
    mockedLoadPortalSite.mockResolvedValue(makePortalSite());
    await renderApp('OBJ1', 'map');

    expect(container.querySelector('[data-testid="map-page"]')).not.toBeNull();
    expect(mockedLoadPortalSite).toHaveBeenCalledWith(
      expect.objectContaining({ isBookingPage: true, isSearchPage: false })
    );
  });

  it('keeps the currency chosen in the calendar when it shows the map', async () => {
    mockedLoadPortalSite.mockResolvedValue({
      ...makePortalSite(),
      currencies: {
        multi_currency: true,
        default: 'EUR',
        allowed: ['EUR', 'USD']
      }
    });
    const show = (pageType?: string) =>
      act(async () => {
        root.render(
          <AppContext.Provider
            value={{
              locale: 'en',
              portalCode: 'TEST',
              objectCode: 'OBJ1',
              apiUrl: 'https://api.example.com'
            }}
          >
            <App locale="en" pageType={pageType} />
          </AppContext.Provider>
        );
      });
    await show();
    const currency = () => mockCalendarPage.mock.lastCall![0].currency;
    expect(currency().currency).toBe('EUR');
    act(() => currency().setCurrency('USD'));
    expect(currency().currency).toBe('USD');

    await show('map');
    expect(
      container.querySelector('[data-testid="map-page"]')!.textContent
    ).toBe('USD');
    window.localStorage.clear();
  });

  it('renders SearchPage when objectCode is not set', async () => {
    await renderApp('');

    expect(
      container.querySelector('[data-testid="search-page"]')
    ).not.toBeNull();
    expect(container.querySelector('[data-testid="calendar-page"]')).toBeNull();
  });

  it('calls loadPortalSite with search mode', async () => {
    await renderApp('');

    expect(mockedLoadPortalSite).toHaveBeenCalledWith(
      expect.objectContaining({
        portalCode: 'TEST',
        isSearchPage: true,
        isBookingPage: false,
        apiUrl: 'https://api.example.com/graphql',
        locale: 'en'
      })
    );
  });
});
