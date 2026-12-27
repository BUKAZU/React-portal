import { loadTranslations } from '../../../intl';
import { fetchPrice, PriceUnavailableError } from '../../../_lib/price';
import { reportError } from '../../../_lib/sentry';
import { TrackEvent } from '../../../_lib/Tracking';
import { resetTrackOnce } from '../../../_lib/track_once';
import { mountBookingPage, type BookingPageProps } from '../bookingPageView';

jest.mock('../../../_lib/price', () => ({
  ...jest.requireActual('../../../_lib/price'),
  fetchPrice: jest.fn()
}));
jest.mock('../../../_lib/sentry', () => ({ reportError: jest.fn() }));
jest.mock('../../../_lib/Tracking', () => ({
  ...jest.requireActual('../../../_lib/Tracking'),
  TrackEvent: jest.fn()
}));
jest.mock('../../../_lib/msgpack', () => ({
  loadDecodedMsgpack: () =>
    Promise.resolve({
      stay_details: 'Je verblijf',
      return_to_calendar: 'Terug naar de kalender',
      no_prices_available_for_period: 'Geen prijzen'
    })
}));
// Asks prices of its own.
jest.mock('../Summary/bookingSummary', () => ({
  mountBookingSummary: () => ({
    update: () => undefined,
    destroy: () => undefined
  })
}));

const mockFetch = fetchPrice as jest.Mock;
const mockTrack = TrackEvent as jest.Mock;
const day = (date: string) => ({ date }) as never;

const start = {
  portalSite: {
    options: {
      bookingFields: [
        { id: 'first_name', label: 'First name', required: true, type: 'text' }
      ]
    },
    bookingFormConfiguration: {}
  },
  config: {
    apiUrl: 'https://api.test',
    locale: 'en',
    portalCode: 'TEST',
    objectCode: 'HOUSE1'
  },
  currency: 'EUR',
  booking: {
    arrivalDate: day('2027-07-01'),
    departureDate: day('2027-07-08'),
    persons: 2
  },
  dispatch: jest.fn(),
  pitch: null
} as unknown as BookingPageProps;
const otherDates = {
  ...start,
  booking: { ...start.booking, departureDate: day('2027-07-09') }
};
const inDutch: BookingPageProps = {
  ...start,
  config: { ...start.config, locale: 'nl' }
};

const price = () => ({
  total_price: 700,
  currency: 'EUR',
  optional_house_costs: [],
  accommodation: {
    code: 'HOUSE1',
    house_type: 'house',
    persons: 4,
    babies_extra: 0,
    discounts: ''
  }
});

const speak = (locale: string) => {
  (window as { __localeId__?: string }).__localeId__ = locale;
};
const flush = () => new Promise((resolve) => setTimeout(resolve));

let container: HTMLElement;
let view: ReturnType<typeof mountBookingPage>;
const mount = async () => {
  view = mountBookingPage(container, start);
  await flush();
};
const nameField = () =>
  container.querySelector<HTMLInputElement>('[name="first_name"]')!;
const enterName = (name: string) => {
  nameField().value = name;
  nameField().dispatchEvent(new Event('input', { bubbles: true }));
};

describe('mountBookingPage', () => {
  beforeAll(() => loadTranslations('nl'));

  beforeEach(() => {
    jest.clearAllMocks();
    resetTrackOnce();
    mockFetch.mockReset().mockImplementation(() => Promise.resolve(price()));
    speak('en');
    container = document.body.appendChild(document.createElement('div'));
  });

  afterEach(() => {
    view.destroy();
    container.remove();
  });

  it('keeps the same form, and the focus, while other dates are priced', async () => {
    view = mountBookingPage(container, start);
    expect(container.querySelector('svg')).not.toBeNull();
    await flush();
    const field = nameField();
    enterName('Jane');
    field.focus();

    view.update(otherDates);
    expect(nameField()).toBe(field);
    await flush();
    expect(nameField()).toBe(field);
    expect(field.value).toBe('Jane');
    expect(document.activeElement).toBe(field);
  });

  it('asks no new price when nothing that decides it changed', async () => {
    await mount();
    view.update({
      ...start,
      booking: { ...start.booking, arrivalDate: day('2027-07-01') }
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('shows another language and keeps what the guest entered', async () => {
    await mount();
    enterName('Jane');
    speak('nl');
    view.update(inDutch);

    // Also the texts that never change otherwise.
    expect(container.querySelector('.form-content h2')!.textContent).toBe(
      'Je verblijf'
    );
    expect(nameField().value).toBe('Jane');
    await flush();
    expect(nameField().value).toBe('Jane');
    // The same stay, so it did not start again.
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(mockTrack).toHaveBeenCalledTimes(1);
  });

  it('shows the error in another language as well', async () => {
    mockFetch.mockImplementation(() =>
      Promise.reject(new PriceUnavailableError('2027-07-01', '2027-07-08'))
    );
    await mount();
    expect(container.textContent).toContain('No prices');
    speak('nl');
    view.update(inDutch);
    await flush();
    expect(container.textContent).toBe('Geen prijzenTerug naar de kalender');
  });

  const alert = () =>
    container.querySelector('.bu-booking-head [role="alert"]');
  const bookButton = () =>
    container.querySelector<HTMLButtonElement>('.bu-calendar-button')!;

  it('keeps the form when other dates have no price', async () => {
    await mount();
    const field = nameField();
    enterName('Jane');
    mockFetch.mockRejectedValueOnce(
      new PriceUnavailableError('2027-07-01', '2027-07-09')
    );
    view.update(otherDates);
    await flush();

    expect(nameField()).toBe(field);
    expect(alert()!.textContent).toContain('No prices');
    expect(bookButton().disabled).toBe(true);
    container.querySelector<HTMLElement>('.bu-date-pill')!.click();
    expect(container.querySelector('.bu-popover')).not.toBeNull();

    view.update(start);
    await flush();
    expect(nameField()).toBe(field);
    expect(field.value).toBe('Jane');
    expect(alert()).toBeNull();
    // Known to the guest, and nothing the code can solve.
    expect(reportError).not.toHaveBeenCalled();
  });

  it('tries again when the guest chooses the same dates after an error', async () => {
    await mount();
    mockFetch.mockRejectedValueOnce(new Error('offline'));
    view.update(otherDates);
    await flush();
    expect(alert()!.textContent).toContain('something went wrong');
    // Drawing it again is not a reason to ask.
    view.update({ ...otherDates });
    expect(mockFetch).toHaveBeenCalledTimes(2);

    view.update({ ...otherDates, booking: { ...otherDates.booking } });
    await flush();
    expect(mockFetch).toHaveBeenCalledTimes(3);
    expect(alert()).toBeNull();
  });

  it.each([
    ['the price', { optional_house_costs: null }],
    [
      'the form',
      {
        optional_house_costs: [
          { id: 1, name: 'Bed', method: 'once', max_available: 2, amount: 5 }
        ],
        currency: 'no currency'
      }
    ]
  ])(
    'says so when %s cannot be drawn, and starts clean after that',
    async (_what, broken) => {
      mockFetch.mockResolvedValueOnce({ ...price(), ...broken });
      await mount();

      expect(container.querySelector('form')).toBeNull();
      expect(container.textContent).toContain('something went wrong');
      expect(container.querySelector('.return-link')).not.toBeNull();
      expect(reportError).toHaveBeenCalledTimes(1);
      expect(mockTrack).not.toHaveBeenCalled();

      view.update(otherDates);
      expect(container.querySelector('svg')).not.toBeNull();
      await flush();
      expect(nameField()).not.toBeNull();
      expect(reportError).toHaveBeenCalledTimes(1);
    }
  );

  it('recovers from a crash once the price it was waiting for is in', async () => {
    await mount();
    const broken = {
      options: { bookingFields: null }
    } as unknown as BookingPageProps['portalSite'];
    view.update({ ...otherDates, portalSite: broken });
    expect(container.textContent).toContain('something went wrong');
    expect(reportError).toHaveBeenCalledTimes(1);

    view.update(otherDates);
    await flush();
    expect(nameField()).not.toBeNull();
    expect(alert()).toBeNull();
  });

  it.each(['answer', 'failure'])(
    'ignores the %s when the guest has left',
    async (outcome) => {
      if (outcome === 'failure') {
        mockFetch.mockRejectedValue(
          new PriceUnavailableError('2027-07-01', '2027-07-08')
        );
      }
      view = mountBookingPage(container, start);
      view.destroy();
      await flush();
      expect(container.childNodes).toHaveLength(0);
      expect(mockTrack).not.toHaveBeenCalled();
    }
  );
});
