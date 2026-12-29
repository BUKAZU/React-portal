import { mountApp, type AppProps } from '../appView';
import type { PlainView } from '../CalendarPage/formParts/keyedView';
import { reportError } from '../../_lib/sentry';
import type { LocaleType, PortalConfig } from '../../types';
import type { CurrencyChoice } from '../../_lib/currencies';
import { loadPortalSite } from '../loadPortalSite';

jest.mock('../loadPortalSite', () => ({
  loadPortalSite: jest.fn()
}));

// Mock heavy child components
const mockSearchPage = jest.fn();
jest.mock('../SearchPage/searchPageView', () => ({
  mountSearchPage: (node: HTMLElement, props: unknown) => {
    mockSearchPage(props);
    node.innerHTML = '<div data-testid="search-page"></div>';
    return { update: mockSearchPage, destroy: () => node.replaceChildren() };
  }
}));
const mockCalendarPage = jest.fn();
jest.mock('../CalendarPage/calendarPageView', () => ({
  mountCalendarPage: (node: HTMLElement, props: unknown) => {
    mockCalendarPage(props);
    node.innerHTML = '<div data-testid="calendar-page"></div>';
    return { update: mockCalendarPage, destroy: () => node.replaceChildren() };
  }
}));
const mockReviewsPage = jest.fn();
jest.mock('../ReviewsPage/mountReviewsPage', () => ({
  mountReviewsPage: (node: HTMLElement, props: unknown) => {
    mockReviewsPage(props);
    node.innerHTML = '<div data-testid="reviews-page"></div>';
    return { update: mockReviewsPage, destroy: () => node.replaceChildren() };
  }
}));
const mockArticlesPage = jest.fn();
jest.mock('../ArticlesPage/articlesPageView', () => ({
  mountArticlesView: (node: HTMLElement, props: unknown) => {
    mockArticlesPage(props);
    node.innerHTML = '<div data-testid="articles-page"></div>';
    return { update: mockArticlesPage, destroy: () => node.replaceChildren() };
  }
}));
const mockMapPage = jest.fn();
jest.mock('../MapPage/mapPageView', () => ({
  mountMapPage: (node: HTMLElement, props: { currency: CurrencyChoice }) => {
    mockMapPage(props);
    node.innerHTML = '<div data-testid="map-page"></div>';
    return { update: mockMapPage, destroy: () => node.replaceChildren() };
  }
}));
jest.mock('../SafeBooking', () => () => '<div class="safe-booking"></div>');
jest.mock('../../_lib/sentry', () => ({ reportError: jest.fn() }));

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

const config: PortalConfig = {
  locale: 'en',
  portalCode: 'TEST',
  objectCode: '',
  apiUrl: 'https://api.example.com/graphql'
};

let container: HTMLDivElement;
let app: PlainView<AppProps> | null;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  app = null;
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
  app?.destroy();
  container.remove();
});

const flush = () => new Promise((resolve) => setTimeout(resolve));

/** Hands the app new props, as the entry point does. */
async function show(props: Partial<AppProps> = {}) {
  const next = { config, ...props };
  if (app) app.update(next);
  else app = mountApp(container, next);
  await flush();
}

async function renderApp(
  objectCode = '',
  pageType?: string,
  colorsConfiguration = fullColors
) {
  mockedLoadPortalSite.mockResolvedValue(makePortalSite(colorsConfiguration));
  await show({ config: { ...config, objectCode }, pageType });
}

const isLoading = () => container.querySelector('svg animate') !== null;
const errorText = () =>
  container.querySelector('.bukazu-error-message li')?.textContent;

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

    await show();

    expect(isLoading()).toBe(true);
  });

  it('wraps a rejection that is not an Error', async () => {
    mockedLoadPortalSite.mockRejectedValue('boom');

    await show();
    expect(errorText()).toBe('A portal settings request failed');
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
      const other = mountApp(element, { config });
      other.destroy();
      settle();
      await flush();

      expect(element.innerHTML).toBe('');
    }
  );

  it('shows the error when the query fails', async () => {
    mockedLoadPortalSite.mockRejectedValue(new Error('Network error'));

    await show();

    expect(errorText()).toBe('Network error');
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
    expect(mockReviewsPage).toHaveBeenCalledWith({
      config: { ...config, objectCode: 'OBJ001' }
    });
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
    const page = { config: { ...config, objectCode: 'OBJ1' } };
    await show(page);
    const currency = () => mockCalendarPage.mock.lastCall![0].currency;
    expect(currency().currency).toBe('EUR');
    currency().setCurrency('USD');
    expect(currency().currency).toBe('USD');

    await show({ ...page, pageType: 'map' });
    expect(mockMapPage.mock.lastCall![0].currency.currency).toBe('USD');
    window.localStorage.clear();
  });

  it('renders SearchPage when objectCode is not set', async () => {
    await renderApp('');

    expect(
      container.querySelector('[data-testid="search-page"]')
    ).not.toBeNull();
    expect(container.querySelector('[data-testid="calendar-page"]')).toBeNull();
  });

  it('shows the map after the calendar crashed', async () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    mockCalendarPage.mockImplementationOnce(() => {
      throw new Error('broken calendar');
    });
    await renderApp('OBJ1');
    expect(container.querySelector('.bukazu-error-message')).not.toBeNull();

    await renderApp('OBJ1', 'map');
    expect(container.querySelector('[data-testid="map-page"]')).not.toBeNull();
    consoleError.mockRestore();
  });

  it.each([
    ['calendar', undefined, mockCalendarPage, 'calendar-page'],
    ['map', 'map', mockMapPage, 'map-page'],
    ['reviews', 'reviews', mockReviewsPage, 'reviews-page']
  ])(
    'shows the %s of the next accommodation after a crash',
    async (_name, pageType, page, testId) => {
      const consoleError = jest
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      page.mockImplementation(() => {
        throw new Error('broken page');
      });
      await renderApp('OBJ1', pageType);
      expect(container.querySelector('.bukazu-error-message')).not.toBeNull();

      page.mockReset();
      await renderApp('OBJ2', pageType);
      expect(
        container.querySelector(`[data-testid="${testId}"]`)
      ).not.toBeNull();
      consoleError.mockRestore();
    }
  );

  it('keeps a working calendar mounted for the next accommodation', async () => {
    await renderApp('OBJ1');
    const calendar = container.querySelector('[data-testid="calendar-page"]');

    await renderApp('OBJ2');

    expect(container.querySelector('[data-testid="calendar-page"]')).toBe(
      calendar
    );
    expect(mockCalendarPage.mock.lastCall![0].config.objectCode).toBe('OBJ2');
  });

  it('waits for the settings of the search before showing it', async () => {
    await renderApp('OBJ1');
    mockedLoadPortalSite.mockImplementation(() => new Promise(() => undefined));

    await show();

    expect(mockSearchPage).not.toHaveBeenCalled();
    expect(isLoading()).toBe(true);
  });

  it.each([
    ['search page', '', undefined, mockSearchPage],
    ['map', 'OBJ1', 'map', mockMapPage]
  ])(
    'passes the config and the currency on to the %s',
    async (_name, objectCode, pageType, page) => {
      await renderApp(objectCode, pageType);

      expect(page).toHaveBeenCalledWith(
        expect.objectContaining({
          config: { ...config, objectCode },
          currency: expect.objectContaining({ multiCurrency: false })
        })
      );
    }
  );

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

  it('shows the articles again in another language after a crash', async () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    mockArticlesPage.mockImplementationOnce(() => {
      throw new Error('broken page');
    });
    await renderApp('', 'articles');
    expect(container.querySelector('.bukazu-error-message')).not.toBeNull();

    await show({ config: { ...config, locale: 'nl' }, pageType: 'articles' });
    expect(
      container.querySelector('[data-testid="articles-page"]')
    ).not.toBeNull();
    expect(mockArticlesPage.mock.lastCall![0]).toMatchObject({
      portalCode: 'TEST',
      locale: 'nl'
    });
    consoleError.mockRestore();
  });

  it('shows the BUKAZU link only below the calendar and the map', async () => {
    const link = () => container.querySelector('.safe-booking');
    await renderApp('OBJ1');
    const first = link();
    expect(first).not.toBeNull();
    await renderApp('OBJ1', 'map');
    expect(link()).toBe(first);

    await renderApp('OBJ1', 'reviews');
    expect(link()).toBeNull();
  });
});

describe('App updates', () => {
  const inLocale = (locale: LocaleType, objectCode = 'OBJ1') => ({
    config: { ...config, locale, objectCode }
  });

  it('loads the settings once for the same request', async () => {
    await renderApp('OBJ1');
    await renderApp('OBJ2');

    expect(mockedLoadPortalSite).toHaveBeenCalledTimes(1);
  });

  it('leaves the loading icon and the error in place', async () => {
    let fail: (reason: Error) => void = () => undefined;
    mockedLoadPortalSite.mockReturnValue(
      new Promise((_resolve, reject) => (fail = reject))
    );
    await show();
    const icon = container.querySelector('svg');
    await show();
    expect(container.querySelector('svg')).toBe(icon);

    fail(new Error('Offline'));
    await flush();
    const message = container.querySelector('.bukazu-error-message');
    await show();
    expect(container.querySelector('.bukazu-error-message')).toBe(message);
    expect(reportError).toHaveBeenCalledTimes(1);
    expect(isLoading()).toBe(false);
  });

  it('tries again after an error once something else is asked for', async () => {
    mockedLoadPortalSite.mockRejectedValue(new Error('Offline'));
    await show();
    expect(errorText()).toBe('Offline');

    await renderApp('OBJ1');
    expect(errorText()).toBeUndefined();
    expect(
      container.querySelector('[data-testid="calendar-page"]')
    ).not.toBeNull();
  });

  it('ignores the answer to an earlier request', async () => {
    const answers: Array<(site: unknown) => void> = [];
    mockedLoadPortalSite.mockImplementation(
      () => new Promise((resolve) => answers.push(resolve))
    );
    await show(inLocale('en'));
    await show(inLocale('nl'));
    answers[1](makePortalSite());
    await flush();
    answers[0](makePortalSite());
    await flush();

    expect(mockCalendarPage.mock.lastCall![0].config.locale).toBe('nl');
    expect(window.__localeId__).toBe('nl');
  });

  it('loads again when the page kept after a failed language goes away', async () => {
    await renderApp('OBJ1');
    mockedLoadPortalSite.mockRejectedValue(new Error('Offline'));
    await show(inLocale('nl'));
    expect(mockCalendarPage.mock.lastCall![0].config.locale).toBe('en');

    mockedLoadPortalSite.mockResolvedValue(makePortalSite());
    await show(inLocale('nl', 'OBJ2'));
    expect(isLoading()).toBe(false);
    expect(mockCalendarPage.mock.lastCall![0].config).toMatchObject({
      locale: 'nl',
      objectCode: 'OBJ2'
    });
  });
});
