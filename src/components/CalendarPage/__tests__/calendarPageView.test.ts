import { TrackEvent } from '../../../_lib/Tracking';
import { resetTrackOnce } from '../../../_lib/track_once';
import type { BuDate, HouseType } from '../../../types';
import type { BookingPageProps } from '../bookingPageView';
import { initialBooking } from '../CalendarParts/calendarState';
import { mountCalendarPage, type CalendarPageProps } from '../calendarPageView';
import type { CalendarScreenProps } from '../calendarScreenView';

jest.mock('../../../_lib/Tracking', () => ({
  ...jest.requireActual('../../../_lib/Tracking'),
  TrackEvent: jest.fn()
}));

// Both screens have tests of their own; here they only show which one is on.
const mockScreen = (name: string) => ({
  mount: jest.fn((node: HTMLElement, _props: unknown) => {
    node.textContent = name;
  }),
  update: jest.fn(),
  destroy: jest.fn()
});
const mockCalendar = mockScreen('calendar');
const mockForm = mockScreen('form');
jest.mock('../calendarScreenView', () => ({
  mountCalendarScreen: (node: HTMLElement, props: unknown) => {
    mockCalendar.mount(node, props);
    return mockCalendar;
  }
}));
jest.mock('../bookingPageView', () => ({
  mountBookingPage: (node: HTMLElement, props: unknown) => {
    mockForm.mount(node, props);
    return mockForm;
  }
}));

const mockTrackEvent = TrackEvent as jest.Mock;
const house = { persons: 4, max_nights: 21 } as HouseType;
const day = (date: string, arrival: boolean): BuDate => ({
  date,
  arrival,
  departure: !arrival,
  min_nights: 2,
  max_nights: 14,
  special_offer: 0
});

const inCurrency = (currency: string): CalendarPageProps['currency'] => ({
  currency,
  setCurrency: () => undefined,
  allowed: ['EUR', 'USD'],
  multiCurrency: true
});

const forHouse = (objectCode: string): CalendarPageProps => ({
  portalSite: {} as CalendarPageProps['portalSite'],
  currency: inCurrency('EUR'),
  config: {
    locale: 'nl',
    portalCode: 'TEST',
    objectCode,
    apiUrl: 'https://api.bukazu.com'
  }
});

let container: HTMLElement;
let page: ReturnType<typeof mountCalendarPage>;

const calendarProps = () =>
  mockCalendar.update.mock.lastCall![0] as CalendarScreenProps;
const formProps = () => mockForm.update.mock.lastCall![0] as BookingPageProps;

function startBooking() {
  const { dispatch } = calendarProps();
  dispatch({ type: 'clicked', house, day: day('2030-06-03', true) });
  dispatch({ type: 'clicked', house, day: day('2030-06-10', false) });
  dispatch({ type: 'start', persons: 3 });
}

beforeEach(() => {
  jest.clearAllMocks();
  resetTrackOnce();
  Object.defineProperty(document, 'referrer', {
    value: 'https://www.google.com/',
    configurable: true
  });
  container = document.createElement('div');
  page = mountCalendarPage(container, forHouse('HOUSE1'));
});

afterEach(() => page.destroy());

describe('mountCalendarPage', () => {
  it('goes from the calendar to the form and back with the same stay', () => {
    expect(container.textContent).toBe('calendar');
    startBooking();

    expect(container.textContent).toBe('form');
    expect(mockCalendar.destroy).toHaveBeenCalledTimes(1);
    expect(formProps()).toMatchObject({
      config: forHouse('HOUSE1').config,
      currency: 'EUR',
      pitch: null,
      booking: {
        arrivalDate: { date: '2030-06-03' },
        departureDate: { date: '2030-06-10' },
        persons: 3
      }
    });

    formProps().dispatch({ type: 'return' });
    expect(container.textContent).toBe('calendar');
    expect(mockForm.destroy).toHaveBeenCalledTimes(1);
    expect(calendarProps().booking).toMatchObject({
      arrivalDate: { date: '2030-06-03' },
      departureDate: { date: '2030-06-10' }
    });
  });

  it('draws nothing for an action that changes nothing', () => {
    const updates = mockCalendar.update.mock.calls.length;
    calendarProps().dispatch({ type: 'unhover' });
    expect(mockCalendar.update).toHaveBeenCalledTimes(updates);
  });

  it('books in the currency chosen in the calendar', () => {
    const currency = inCurrency('USD');
    page.update({ ...forHouse('HOUSE1'), currency });
    expect(calendarProps().currency).toBe(currency);
    startBooking();
    expect(formProps().currency).toBe('USD');
  });

  it('passes other settings on to the screen that is shown', () => {
    page.update(forHouse('HOUSE2'));
    expect(calendarProps().config.objectCode).toBe('HOUSE2');
    startBooking();
    const other = forHouse('HOUSE2');
    page.update({ ...other, config: { ...other.config, locale: 'en' } });
    expect(formProps().config.locale).toBe('en');
    expect(formProps().booking.persons).toBe(3);
    expect(mockForm.mount).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['accommodation', { objectCode: 'HOUSE2' }],
    ['portal', { portalCode: 'OTHER' }]
  ])('starts without a stay for another %s', (_what, changed) => {
    startBooking();
    const { config, ...rest } = forHouse('HOUSE1');
    page.update({ ...rest, config: { ...config, ...changed } });
    expect(container.textContent).toBe('calendar');
    expect(calendarProps().booking).toEqual(initialBooking);
    expect(calendarProps().config).toMatchObject(changed);
  });

  it('closes the screen that is shown', () => {
    page.destroy();
    expect(mockCalendar.destroy).toHaveBeenCalledTimes(1);
    expect(mockForm.destroy).not.toHaveBeenCalled();
  });
});

describe('mountCalendarPage tracking', () => {
  it('tracks house_view once per house across starting and returning', () => {
    startBooking();
    formProps().dispatch({ type: 'return' });

    expect(mockTrackEvent).toHaveBeenCalledTimes(1);
    expect(mockTrackEvent).toHaveBeenCalledWith({
      house_code: 'HOUSE1',
      portal_code: 'TEST',
      locale: 'nl',
      interaction_type: 'house_view',
      interaction_info: { entry: 'external' }
    });
  });

  it('tracks another house, but not the same one again', () => {
    page.update(forHouse('HOUSE2'));
    page.update(forHouse('HOUSE1'));

    expect(mockTrackEvent).toHaveBeenCalledTimes(2);
    expect(mockTrackEvent).toHaveBeenLastCalledWith(
      expect.objectContaining({ house_code: 'HOUSE2' })
    );
  });
});
