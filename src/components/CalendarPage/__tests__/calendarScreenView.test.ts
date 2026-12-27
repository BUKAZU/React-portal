import {
  AccommodationDetailError,
  fetchAccommodationDetail
} from '../../../_lib/accommodation';
import { reportError } from '../../../_lib/sentry';
import type { BuDate } from '../../../types';
import type { MonthsProps } from '../CalendarParts/calendarView';
import { initialBooking } from '../CalendarParts/calendarState';
import type { StayBarProps } from '../PriceField/priceView';
import {
  mountCalendarScreen,
  type CalendarScreenProps
} from '../calendarScreenView';

jest.mock('../../../_lib/accommodation', () => ({
  ...jest.requireActual('../../../_lib/accommodation'),
  fetchAccommodationDetail: jest.fn()
}));
jest.mock('../../../_lib/sentry', () => ({ reportError: jest.fn() }));

const mockPart = (name: string) => ({
  mount: jest.fn((node: HTMLElement, _props: unknown) => {
    node.textContent = name;
  }),
  update: jest.fn(),
  destroy: jest.fn()
});
const mockMonths = mockPart('months');
const mockBar = mockPart('bar');
jest.mock('../CalendarParts/calendarView', () => ({
  ...jest.requireActual('../CalendarParts/calendarView'),
  mountMonths: (node: HTMLElement, props: unknown) => {
    mockMonths.mount(node, props);
    return mockMonths;
  }
}));
jest.mock('../PriceField/priceView', () => ({
  mountStayBar: (node: HTMLElement, props: unknown) => {
    mockBar.mount(node, props);
    return mockBar;
  }
}));

const mockFetch = fetchAccommodationDetail as jest.Mock;
const dispatch = jest.fn();
const house = { name: 'Chalet', house_type: 'house', persons: 4 };
const start: CalendarScreenProps = {
  portalSite: {
    bookingFormConfiguration: {
      show_months_amount: 4,
      show_months_in_a_row_amount: 2
    }
  } as CalendarScreenProps['portalSite'],
  config: {
    apiUrl: 'https://api.test',
    locale: 'en',
    portalCode: 'TEST',
    objectCode: 'HOUSE1'
  },
  currency: {
    currency: 'EUR',
    setCurrency: () => undefined,
    allowed: ['EUR', 'USD'],
    multiCurrency: true
  },
  booking: initialBooking,
  dispatch
};
const otherHouse: CalendarScreenProps = {
  ...start,
  config: { ...start.config, objectCode: 'HOUSE2' }
};
const arrival = { date: '2030-06-03', min_nights: 7 } as BuDate;

const flush = () => new Promise((resolve) => setTimeout(resolve));

let container: HTMLElement;
let screen: ReturnType<typeof mountCalendarScreen>;
const mount = async () => {
  screen = mountCalendarScreen(container, start);
  await flush();
};
const monthsProps = () =>
  (mockMonths.update.mock.lastCall?.[0] ??
    mockMonths.mount.mock.lastCall![1]) as MonthsProps;
const barProps = () =>
  (mockBar.update.mock.lastCall?.[0] ??
    mockBar.mount.mock.lastCall![1]) as StayBarProps;

beforeEach(() => {
  jest.clearAllMocks();
  mockFetch.mockReset().mockResolvedValue(house);
  (window as { __localeId__?: string }).__localeId__ = 'en';
  container = document.createElement('div');
});

afterEach(() => screen.destroy());

describe('mountCalendarScreen', () => {
  it('lays out the name, assistance, months, legend and the stay bar', async () => {
    await mount();
    expect(mockFetch).toHaveBeenCalledWith(start.config);
    expect(
      container.querySelector('#calendar-container .bup-16')!.textContent
    ).toBe('Chalet');
    const [main, bar] = container.querySelector('.bu-calendar-page')!.children;
    expect(main.children[0].textContent).toBe('Choose an arrival date');
    expect(main.children[1].textContent).toBe('months');
    expect(main.children[2].className).toContain('bu-legend');
    expect(bar.className).toContain('bu-stay-bar-wrap');
    expect(bar.textContent).toBe('bar');
    expect(monthsProps()).toMatchObject({
      house,
      numberOfMonths: 4,
      numberOfMonthsInARow: 2,
      config: start.config,
      booking: initialBooking
    });
    expect(barProps()).toMatchObject({
      house,
      arrivalDate: null,
      departureDate: null,
      config: start.config,
      currency: start.currency
    });
  });

  it('starts on the current month and pages through the months', async () => {
    await mount();
    expect(monthsProps().currentMonth.getMonth()).toBe(new Date().getMonth());
    monthsProps().onChangeMonth!(new Date(2031, 4, 1));
    expect(monthsProps().currentMonth).toEqual(new Date(2031, 4, 1));
  });

  it('opens on the month and the persons of the stay chosen before', async () => {
    const booking = {
      ...initialBooking,
      selectedDate: new Date(2030, 5, 3),
      arrivalDate: arrival,
      persons: 3
    };
    screen = mountCalendarScreen(container, { ...start, booking });
    await flush();
    expect(monthsProps().currentMonth).toEqual(new Date(2030, 5, 1));
    expect(barProps().persons).toBe(3);
  });

  it('hands on what the visitor does', async () => {
    await mount();
    const date = new Date(2030, 5, 5);
    monthsProps().onDayClick(arrival);
    monthsProps().onHover(date, true);
    monthsProps().onUnhover();
    barProps().onReset();
    barProps().onStart(3);
    expect(dispatch.mock.calls.map(([action]) => action)).toEqual([
      { type: 'clicked', day: arrival, house },
      { type: 'hover', date, valid: true },
      { type: 'unhover' },
      { type: 'reset' },
      { type: 'start', persons: 3 }
    ]);
  });

  it('shows the chosen dates in place, and leaves the bar alone on hover', async () => {
    await mount();
    const status = container.querySelector('[role="status"]')!;
    const booking = { ...initialBooking, arrivalDate: arrival };
    screen.update({ ...start, booking });
    expect(container.querySelector('[role="status"]')).toBe(status);
    expect(status.textContent).toContain('Select a departure date');
    expect(barProps().arrivalDate).toBe(arrival);

    const updates = mockBar.update.mock.calls.length;
    const hovering = { ...booking, hoverDate: new Date(2030, 5, 5) };
    screen.update({ ...start, booking: hovering });
    expect(monthsProps().booking).toBe(hovering);
    expect(mockBar.update).toHaveBeenCalledTimes(updates);

    const currency = { ...start.currency, currency: 'USD' };
    screen.update({ ...start, booking: hovering, currency });
    expect(barProps().currency).toBe(currency);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('shows a spinner while it asks for another accommodation', async () => {
    await mount();
    mockFetch.mockResolvedValue({ ...house, name: 'Villa' });
    screen.update(otherHouse);
    expect(mockMonths.destroy).toHaveBeenCalledTimes(1);
    expect(mockBar.destroy).toHaveBeenCalledTimes(1);
    expect(container.querySelector('svg')).not.toBeNull();
    // Nothing to update yet.
    screen.update({ ...otherHouse });
    expect(mockFetch).toHaveBeenCalledTimes(2);
    await flush();
    expect(container.querySelector('.bup-16')!.textContent).toBe('Villa');
  });

  it.each(['answer', 'failure'])(
    'ignores a late %s for the accommodation before',
    async (outcome) => {
      let settle: () => void = () => undefined;
      mockFetch.mockReturnValueOnce(
        new Promise((resolve, reject) => {
          settle = () =>
            outcome === 'answer'
              ? resolve({ ...house, name: 'Late' })
              : reject(new Error('late'));
        })
      );
      screen = mountCalendarScreen(container, start);
      screen.update(otherHouse);
      await flush();
      settle();
      await flush();
      expect(container.querySelector('.bup-16')!.textContent).toBe('Chalet');
    }
  );

  it('says so when the accommodation is not on the portal', async () => {
    mockFetch.mockRejectedValue(new AccommodationDetailError(404));
    await mount();
    expect(container.querySelector('#calendar-container')!.textContent).toBe(
      'No object found for this combination of PortalCode and ObjectCode'
    );
    expect(reportError).not.toHaveBeenCalled();
  });

  it.each([
    [new AccommodationDetailError(500), 'request failed (500)'],
    ['boom', 'The accommodation request failed: boom']
  ])('shows and reports the failure %s', async (reason, message) => {
    mockFetch.mockRejectedValue(reason);
    await mount();
    expect(
      container.querySelector('.bukazu-error-message li')!.textContent
    ).toContain(message);
    expect(reportError).toHaveBeenCalledTimes(1);
  });

  it('shows an error when the calendar cannot be drawn', async () => {
    const error = new Error('No months');
    mockMonths.mount.mockImplementationOnce(() => {
      throw error;
    });
    await mount();
    // The message is for us, not for the visitor.
    expect(container.textContent).toBe(
      'Oops, something went wrong, please try again later.'
    );
    expect((reportError as jest.Mock).mock.calls).toEqual([[error]]);
    // It may have been asking for a price.
    expect(mockBar.destroy).toHaveBeenCalledTimes(1);
  });

  it('leaves nothing behind, also when the answer comes after that', async () => {
    screen = mountCalendarScreen(container, start);
    screen.destroy();
    await flush();
    expect(container.childNodes).toHaveLength(0);

    await mount();
    screen.destroy();
    expect(mockMonths.destroy).toHaveBeenCalledTimes(1);
    expect(mockBar.destroy).toHaveBeenCalledTimes(1);
    expect(container.childNodes).toHaveLength(0);
  });
});
