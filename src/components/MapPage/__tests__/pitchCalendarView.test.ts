import { fetchAccommodationDetail } from '../../../_lib/accommodation';
import { startOfMonth } from '../../../_lib/date_helper';
import type { BuDate } from '../../../types';
import {
  mountMonths,
  type MonthsProps
} from '../../CalendarPage/CalendarParts/calendarView';
import { mountPitchCalendar, type PitchCalendar } from '../pitchCalendarView';

jest.mock('../../../_lib/accommodation', () => ({
  fetchAccommodationDetail: jest.fn()
}));
// The months have tests of their own.
jest.mock('../../CalendarPage/CalendarParts/calendarView', () => ({
  ...jest.requireActual('../../CalendarPage/CalendarParts/calendarView'),
  mountMonths: jest.fn()
}));

const loadHouse = fetchAccommodationDetail as jest.Mock;
const mountMonthsMock = mountMonths as jest.Mock;
const months = { update: jest.fn(), destroy: jest.fn() };
const config = { apiUrl: 'https://api.test', portalCode: 'P', locale: 'en' };
const house = { house_type: 'camping_place', persons: 6, max_nights: 21 };
const none = { arrival: '', departure: '' };
const stay = { arrival: '2027-07-01', departure: '2027-07-08' };
const onChoose = jest.fn();
const flush = () => new Promise((resolve) => setTimeout(resolve));

let container: HTMLElement;
let view: PitchCalendar;

const props = (): MonthsProps =>
  months.update.mock.lastCall?.[0] ?? mountMonthsMock.mock.lastCall![1];
const help = () => container.querySelector('.bu-assistance')!.textContent;
const day = (date: string, given: Partial<BuDate> = {}) =>
  ({
    date,
    arrival: true,
    departure: true,
    min_nights: 2,
    max_nights: 14,
    special_offer: 0,
    ...given
  }) as Parameters<MonthsProps['onDayClick']>[0];

async function mount(dates = none): Promise<void> {
  view = mountPitchCalendar(container, {
    config,
    objectCode: 'H-a',
    dates,
    onChoose
  });
  await flush();
}

beforeEach(() => {
  jest.resetAllMocks();
  loadHouse.mockResolvedValue(house);
  mountMonthsMock.mockReturnValue(months);
  container = document.createElement('div');
});

describe('mountPitchCalendar', () => {
  it('shows the months of the accommodation', async () => {
    await mount();
    expect(loadHouse).toHaveBeenCalledWith({ ...config, objectCode: 'H-a' });
    expect(props().config.objectCode).toBe('H-a');
    expect(props().house.max_nights).toBe(21);
    expect(props().currentMonth).toEqual(startOfMonth(new Date()));
    expect(help()).toContain('Choose an arrival date');
    expect(container.querySelector('.bu-legend')).not.toBeNull();
  });

  it('has no longest stay for a maximum of zero', async () => {
    loadHouse.mockResolvedValue({ ...house, max_nights: 0 });
    await mount();
    expect(props().house.max_nights).toBe(Infinity);
  });

  it('starts with the chosen stay', async () => {
    await mount(stay);
    expect(props().currentMonth).toEqual(new Date(2027, 6, 1));
    expect(props().booking.arrivalDate!.date).toBe('2027-07-01');
    expect(props().booking.departureDate!.date).toBe('2027-07-08');
  });

  it('passes on the arrival and then the departure', async () => {
    await mount();
    props().onDayClick(day('2027-07-01'));
    expect(onChoose).toHaveBeenLastCalledWith({
      arrival: '2027-07-01',
      departure: ''
    });
    expect(help()).toContain('Select a departure date');
    // The form gives back what was just chosen.
    view.setDates({ arrival: '2027-07-01', departure: '' });

    props().onHover(new Date(2027, 6, 4), true);
    expect(props().booking.hoverValid).toBe(true);
    props().onUnhover();
    expect(onChoose).toHaveBeenCalledTimes(1);

    props().onDayClick(day('2027-07-08'));
    expect(onChoose).toHaveBeenLastCalledWith(stay);
  });

  it('starts a new stay after a whole one', async () => {
    await mount(stay);
    props().onDayClick(day('2027-07-05'));
    expect(onChoose).toHaveBeenLastCalledWith({
      arrival: '2027-07-05',
      departure: ''
    });
  });

  it('keeps the stay when the day is no arrival day', async () => {
    await mount(stay);
    props().onDayClick(day('2027-07-20', { arrival: false }));
    expect(onChoose).not.toHaveBeenCalled();
    expect(props().booking.departureDate!.date).toBe('2027-07-08');
  });

  it('turns the pages', async () => {
    await mount();
    props().onChangeMonth!(new Date(2027, 8, 1));
    expect(props().currentMonth).toEqual(new Date(2027, 8, 1));
  });

  it('follows dates that are chosen elsewhere', async () => {
    view = mountPitchCalendar(container, {
      config,
      objectCode: 'H-a',
      dates: none,
      onChoose
    });
    // While it still loads.
    view.setDates(stay);
    await flush();
    expect(props().booking.arrivalDate!.date).toBe('2027-07-01');
    expect(props().currentMonth).toEqual(new Date(2027, 6, 1));

    view.setDates({ arrival: '2027-07-01', departure: '' });
    expect(props().booking.arrivalDate).toBeNull();
    expect(props().currentMonth).toEqual(new Date(2027, 6, 1));
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('says so when it does not load', async () => {
    loadHouse.mockRejectedValue(new Error('offline'));
    await mount();
    expect(container.textContent).toBe(
      'Oops, something went wrong, please try again later.'
    );
  });

  it('ignores answers after it is removed', async () => {
    await mount();
    view.destroy();
    expect(months.destroy).toHaveBeenCalledTimes(1);

    mountMonthsMock.mockClear();
    void mount();
    view.destroy();
    await flush();
    expect(mountMonthsMock).not.toHaveBeenCalled();

    loadHouse.mockRejectedValue(new Error('late'));
    void mount();
    view.destroy();
    await flush();
    expect(container.childNodes).toHaveLength(0);
  });
});
