import {
  createDays,
  createLegend,
  createWeekDays,
  mountMonths,
  type MonthsProps
} from '../calendarView';
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  formatDateKey,
  FormatIntl,
  MONTH_FORMAT,
  startOfMonth,
  startOfWeek,
  subMonths
} from '../../../../_lib/date_helper';
import {
  fetchAvailability,
  type AvailabilityEntry
} from '../../../../_lib/availability';
import { deferred } from '../../../../__mocks__/articleFixtures';
import type { HouseType } from '../../../../types';
import type { BookingType } from '../../calender_types';

jest.mock('../../../../_lib/availability', () => ({
  fetchAvailability: jest.fn()
}));

// jsdom does no layout, so stand in for the measured first row.
let mockMeasuredFirstRow = 2;
let mockRemeasure: ((length: number) => void) | null = null;
const mockStopObserving = jest.fn();
jest.mock('../../../../_lib/first_row', () => ({
  observeFirstRow: (_el: HTMLElement, onChange: (length: number) => void) => {
    mockRemeasure = onChange;
    onChange(mockMeasuredFirstRow);
    return mockStopObserving;
  }
}));

const mockedFetchAvailability = jest.mocked(fetchAvailability);

const house = {
  house_type: 'house',
  max_nights: 14,
  last_minute_days: 0
} as HouseType;

/** Every day of the grid is an arrival and departure day. */
function availabilityFor(
  from: Date,
  months = 1,
  skip: string[] = []
): AvailabilityEntry[] {
  const entries: AvailabilityEntry[] = [];
  const end = endOfWeek(endOfMonth(addMonths(from, months - 1)));
  for (
    let day = startOfWeek(startOfMonth(from));
    day <= end;
    day = addDays(day, 1)
  ) {
    const date = formatDateKey(day);
    if (skip.includes(date)) continue;
    entries.push({
      date,
      arrival: true,
      arrival_time_from: null,
      arrival_time_to: null,
      departure: true,
      departure_time: null,
      min_nights: 3,
      max_nights: 14,
      special_offer: 0
    });
  }
  return entries;
}

const idle: BookingType = {
  selectedDate: null,
  arrivalDate: null,
  departureDate: null,
  bookingStarted: false,
  persons: 2,
  hoverDate: null,
  hoverValid: false
};

// 1 June 2030 is a Saturday, so the Monday-start grid runs 27 May – 30 June.
const JUNE_2030 = new Date(2030, 5, 1);

const label = (date: string): string =>
  new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  }).format(new Date(`${date}T00:00:00`));

async function settle(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

beforeEach(() => {
  (window as { __localeId__?: string }).__localeId__ = 'en';
  jest.clearAllMocks();
  mockMeasuredFirstRow = 2;
  mockRemeasure = null;
});

describe('createLegend', () => {
  it('shows the four portal colours with house-type labels', () => {
    const legend = createLegend('house');
    expect(legend.className).toBe('legend bu-legend');
    const items = legend.querySelectorAll('.bu-legend-item');
    expect(items).toHaveLength(4);
    expect(
      Array.from(items, (item) => item.firstElementChild?.className)
    ).toEqual([
      'legend-field bu-legend-swatch arrival',
      'legend-field bu-legend-swatch booked',
      'legend-field bu-legend-swatch departure',
      'legend-field bu-legend-swatch last_minute_discount'
    ]);
    expect(items[0].textContent).toBe('Arrival date');
    expect(items[1].textContent).toBe('Booked');
  });
});

describe('createWeekDays', () => {
  it('lists the short weekday names from Monday', () => {
    const row = createWeekDays(JUNE_2030);
    expect(row.className).toBe('bu-weekdays bu-grid bu-grid-cols-7');
    expect(Array.from(row.children, (col) => col.textContent)).toEqual([
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
      'Sun'
    ]);
    expect(row.firstElementChild?.className).toBe(
      'bu-calendar-col bu-text-center'
    );
  });
});

describe('createDays', () => {
  const context = {
    house,
    booking: () => idle,
    onDayClick: jest.fn(),
    onHover: jest.fn(),
    onUnhover: jest.fn()
  };

  it('renders Monday-start weeks covering the month', () => {
    const { node, cells } = createDays(
      JUNE_2030,
      availabilityFor(JUNE_2030),
      context
    );
    expect(node.className).toBe('bu-days bu-grid bu-grid-cols-7');
    expect(node.children).toHaveLength(35);
    const first = node.children[0];
    expect(first.className).toBe('bu-day disabled');
    expect(first.getAttribute('aria-hidden')).toBe('true');
    expect(first.getAttribute('role')).toBeNull();
    expect(node.children[5].textContent).toBe('1');
    expect(node.children[5].getAttribute('role')).toBe('button');
    expect(node.children[5].getAttribute('aria-label')).toBe(
      label('2030-06-01')
    );
    expect(cells).toHaveLength(30);
  });

  it('renders a hidden disabled cell when an entry is missing', () => {
    const { node, cells } = createDays(
      JUNE_2030,
      availabilityFor(JUNE_2030, 1, ['2030-06-10']),
      context
    );
    const missing = Array.from(node.children).find(
      (d) => d.textContent === '10' && d.getAttribute('aria-hidden') === 'true'
    );
    expect(missing).toBeDefined();
    expect(cells).toHaveLength(29);
  });
});

describe('mountMonths', () => {
  let container: HTMLDivElement;
  const onDayClick = jest.fn();
  const onHover = jest.fn();
  const onUnhover = jest.fn();
  const onChangeMonth = jest.fn();

  function props(extra: Partial<MonthsProps> = {}): MonthsProps {
    return {
      house,
      numberOfMonths: 1,
      numberOfMonthsInARow: 2,
      currentMonth: JUNE_2030,
      config: {
        apiUrl: 'https://api.example.com',
        locale: 'nl',
        portalCode: 'portal',
        objectCode: 'house'
      },
      booking: idle,
      onDayClick,
      onHover,
      onUnhover,
      ...extra
    };
  }

  function respond(from = JUNE_2030, months = 1, skip: string[] = []) {
    mockedFetchAvailability.mockResolvedValue({
      name: 'House',
      last_minute_days: 0,
      availabilities: availabilityFor(from, months, skip),
      discounts: []
    });
  }

  async function mount(extra: Partial<MonthsProps> = {}) {
    const view = mountMonths(container, props(extra));
    await settle();
    return view;
  }

  const cell = (date: string) =>
    container.querySelector(`[aria-label="${label(date)}"]`) as HTMLElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    respond();
  });

  afterEach(() => container.remove());

  it('shows a spinner, then fetches the whole visible range once', async () => {
    mockedFetchAvailability.mockReturnValue(new Promise(() => undefined));
    mountMonths(
      container,
      props({ numberOfMonths: 2, currentMonth: new Date(2025, 0, 15) })
    );
    expect(container.querySelector('svg')).not.toBeNull();
    expect(mockedFetchAvailability).toHaveBeenCalledTimes(1);
    expect(mockedFetchAvailability).toHaveBeenCalledWith({
      apiUrl: 'https://api.example.com',
      locale: 'nl',
      portalCode: 'portal',
      objectCode: 'house',
      startsDate: new Date(2024, 11, 30),
      endDate: new Date(2025, 2, 2)
    });
  });

  it('renders the months with their title, weekdays and days', async () => {
    respond(JUNE_2030, 2);
    await mount({ numberOfMonths: 2 });
    const months = container.querySelectorAll('.bu-calendar.calendar');
    expect(months).toHaveLength(2);
    expect(
      Array.from(months, (m) => m.querySelector('.bu-month-title')?.textContent)
    ).toEqual(['June 2030', 'July 2030']);
    expect(months[0].querySelector('.bu-month-header.bu-bold')).not.toBeNull();
    expect(months[0].querySelector('.bu-weekdays')).not.toBeNull();
    expect(months[1].querySelectorAll('.bu-day').length).toBeGreaterThan(27);
    // Without navigation, both header sides are spacers.
    expect(container.querySelectorAll('button')).toHaveLength(0);
    expect(container.querySelectorAll('.bu-month-nav-spacer')).toHaveLength(4);
  });

  it('shows an error when the availability request fails', async () => {
    mockedFetchAvailability.mockRejectedValue(new Error('failed'));
    await mount();
    expect(container.innerHTML).toBe('<div>Error</div>');
  });

  it('sets the months-per-row variable, two by default', async () => {
    await mount({ numberOfMonthsInARow: 3 });
    const grid = () => container.querySelector('.bu-months') as HTMLElement;
    expect(grid().style.getPropertyValue('--bu-months-per-row')).toBe('3');
    const view = await mount({ numberOfMonthsInARow: 0 });
    expect(grid().style.getPropertyValue('--bu-months-per-row')).toBe('2');
    // The fallback counts as an unchanged layout, so the grid is kept.
    const kept = grid();
    view.update(props({ numberOfMonthsInARow: 0 }));
    expect(grid()).toBe(kept);
    view.destroy();
  });

  describe('choosing dates', () => {
    it('reports a click, Enter and Space on a bookable day', async () => {
      await mount();
      const target = cell('2030-06-10');
      target.click();
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      const space = new KeyboardEvent('keydown', {
        key: ' ',
        cancelable: true
      });
      target.dispatchEvent(space);
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
      expect(onDayClick).toHaveBeenCalledTimes(3);
      expect(onDayClick).toHaveBeenCalledWith(
        expect.objectContaining({ date: '2030-06-10' })
      );
      expect(space.defaultPrevented).toBe(true);
      expect(target.tabIndex).toBe(0);
      expect(target.hasAttribute('aria-disabled')).toBe(false);
    });

    it('ignores past days and takes them out of the tab order', async () => {
      const lastMonth = startOfMonth(subMonths(new Date(), 1));
      respond(lastMonth);
      await mount({
        currentMonth: lastMonth,
        booking: {
          ...idle,
          selectedDate: new Date(2000, 0, 1),
          arrivalDate: availabilityFor(lastMonth)[0]
        }
      });
      const past = container.querySelector('.bu-day.bu-past') as HTMLElement;
      expect(past.tabIndex).toBe(-1);
      expect(past.getAttribute('aria-disabled')).toBe('true');
      past.click();
      past.dispatchEvent(new MouseEvent('mouseenter'));
      expect(onDayClick).not.toHaveBeenCalled();
      expect(onHover).not.toHaveBeenCalled();
    });

    it('does not report hovers before an arrival is chosen', async () => {
      await mount();
      cell('2030-06-10').dispatchEvent(new MouseEvent('mouseenter'));
      cell('2030-06-10').dispatchEvent(new MouseEvent('mouseleave'));
      expect(onHover).not.toHaveBeenCalled();
      expect(onUnhover).not.toHaveBeenCalled();
    });

    describe('while a departure is being chosen', () => {
      const arrival = availabilityFor(JUNE_2030).find(
        (d) => d.date === '2030-06-03'
      )!;
      const choosing: BookingType = {
        ...idle,
        selectedDate: new Date(2030, 5, 3),
        arrivalDate: arrival
      };

      it('previews the stay on hover and clears it on leave', async () => {
        await mount({ booking: choosing });
        cell('2030-06-10').dispatchEvent(new MouseEvent('mouseenter'));
        expect(onHover).toHaveBeenCalledWith(new Date(2030, 5, 10), true);
        cell('2030-06-04').dispatchEvent(new MouseEvent('mouseenter'));
        expect(onHover).toHaveBeenLastCalledWith(new Date(2030, 5, 4), false);
        cell('2030-06-04').dispatchEvent(new MouseEvent('mouseleave'));
        expect(onUnhover).toHaveBeenCalledTimes(1);
      });

      it('repaints the hover preview in place, with a minimum-stay tip', async () => {
        const view = await mount({ booking: choosing });
        const hovered = cell('2030-06-04');
        expect(hovered.classList.contains('selected')).toBe(false);
        expect(cell('2030-06-03').classList.contains('bu-stay-start')).toBe(
          true
        );

        view.update(
          props({
            booking: {
              ...choosing,
              hoverDate: new Date(2030, 5, 4),
              hoverValid: false
            }
          })
        );
        expect(cell('2030-06-04')).toBe(hovered);
        expect(hovered.classList.contains('bu-preview-invalid')).toBe(true);
        expect(hovered.getAttribute('data-bu-tip')).toBe('At least 3 nights');
        expect(mockedFetchAvailability).toHaveBeenCalledTimes(1);

        view.update(
          props({
            booking: {
              ...choosing,
              hoverDate: new Date(2030, 5, 25),
              hoverValid: false
            }
          })
        );
        expect(hovered.hasAttribute('data-bu-tip')).toBe(false);
        expect(
          cell('2030-06-25').classList.contains('bu-preview-invalid')
        ).toBe(true);
        expect(cell('2030-06-25').hasAttribute('data-bu-tip')).toBe(false);
      });

      it('keeps a focused day focused while the choice changes', async () => {
        const view = await mount({ booking: choosing });
        const target = cell('2030-06-10');
        target.focus();
        view.update(
          props({
            booking: {
              ...choosing,
              departureDate: { ...arrival, date: '2030-06-10' }
            }
          })
        );
        expect(document.activeElement).toBe(target);
        expect(target.classList.contains('bu-stay-end')).toBe(true);
      });

      it('reaches the latest handlers after an update', async () => {
        const later = jest.fn();
        const view = await mount();
        view.update(props({ booking: choosing, onHover: later }));
        cell('2030-06-10').dispatchEvent(new MouseEvent('mouseenter'));
        expect(later).toHaveBeenCalled();
        expect(onHover).not.toHaveBeenCalled();
      });
    });
  });

  describe('navigation', () => {
    const future = addMonths(startOfMonth(new Date()), 3);
    const prev = () =>
      container.querySelector(
        '[aria-label="Previous month"]'
      ) as HTMLButtonElement;
    const next = () =>
      container.querySelector('[aria-label="Next month"]') as HTMLButtonElement;
    const headerOf = (button: Element) =>
      Array.from(container.querySelectorAll('.bu-month-header')).indexOf(
        button.parentElement as Element
      );

    beforeEach(() => respond(future, 4));

    it('puts previous on the first month and next on the last of the row', async () => {
      await mount({ currentMonth: future, numberOfMonths: 2, onChangeMonth });
      expect(headerOf(prev())).toBe(0);
      expect(headerOf(next())).toBe(1);
      expect(prev().disabled).toBe(false);
      expect(prev().querySelector('svg')).not.toBeNull();
      expect(next().querySelector('svg')).not.toBeNull();
      expect(container.querySelectorAll('.bu-month-nav-spacer')).toHaveLength(
        2
      );

      prev().click();
      expect(onChangeMonth).toHaveBeenCalledWith(subMonths(future, 2));
      next().click();
      expect(onChangeMonth).toHaveBeenCalledWith(addMonths(future, 2));
    });

    it('moves next to the last month of the measured first row', async () => {
      await mount({ currentMonth: future, numberOfMonths: 4, onChangeMonth });
      expect(headerOf(next())).toBe(1);
      expect(
        container.querySelectorAll('[aria-label="Next month"]')
      ).toHaveLength(1);

      mockRemeasure?.(1);
      expect(headerOf(next())).toBe(0);
      mockRemeasure?.(3);
      expect(headerOf(next())).toBe(2);
      mockRemeasure?.(3);
      expect(headerOf(next())).toBe(2);
      // Unmeasurable (nothing laid out) counts as one month.
      mockRemeasure?.(0);
      expect(headerOf(next())).toBe(0);
      expect(
        container.querySelectorAll('[aria-label="Next month"]')
      ).toHaveLength(1);
      expect(container.querySelectorAll('.bu-month-nav-spacer')).toHaveLength(
        6
      );
    });

    it('puts next on the last month when there are fewer than a row', async () => {
      mockMeasuredFirstRow = 3;
      await mount({ currentMonth: future, numberOfMonths: 2, onChangeMonth });
      expect(headerOf(next())).toBe(1);
    });

    it('disables paging back from the current month', async () => {
      respond(new Date());
      await mount({ currentMonth: new Date(), onChangeMonth });
      expect(prev().disabled).toBe(true);
    });

    it('keeps the current months, dimmed and inert, while paging', async () => {
      const view = await mount({
        currentMonth: future,
        numberOfMonths: 2,
        onChangeMonth
      });
      const grid = container.querySelector('.bu-months') as HTMLElement;
      const day = container.querySelector('[role="button"]') as HTMLElement;
      const pending = deferred<never>();
      mockedFetchAvailability.mockReturnValueOnce(pending.promise);

      const paged = addMonths(future, 2);
      view.update(
        props({ currentMonth: paged, numberOfMonths: 2, onChangeMonth })
      );
      expect(mockedFetchAvailability).toHaveBeenCalledTimes(2);
      expect(container.querySelector('.bu-months')).toBe(grid);
      expect(grid.getAttribute('aria-busy')).toBe('true');
      // No spinner replaces the grid.
      expect(container.children).toHaveLength(1);
      day.click();
      day.dispatchEvent(new MouseEvent('mouseenter'));
      expect(onDayClick).not.toHaveBeenCalled();
      expect(onHover).not.toHaveBeenCalled();
      expect(mockStopObserving).not.toHaveBeenCalled();

      pending.resolve({
        name: 'House',
        last_minute_days: 0,
        availabilities: availabilityFor(paged, 2),
        discounts: []
      } as never);
      await settle();
      const fresh = container.querySelector('.bu-months') as HTMLElement;
      expect(fresh).not.toBe(grid);
      expect(fresh.hasAttribute('aria-busy')).toBe(false);
      expect(mockStopObserving).toHaveBeenCalledTimes(1);
      expect(container.querySelector('.bu-month-title')?.textContent).toBe(
        FormatIntl(paged, MONTH_FORMAT)
      );
      (container.querySelector('[role="button"]') as HTMLElement).click();
      expect(onDayClick).toHaveBeenCalledTimes(1);
    });

    it('does not page back past the current month from the dimmed grid', async () => {
      const now = startOfMonth(new Date());
      respond(now, 4);
      const view = await mount({
        currentMonth: addMonths(now, 2),
        numberOfMonths: 2,
        onChangeMonth
      });
      const stalePrev = prev();
      mockedFetchAvailability.mockReturnValueOnce(new Promise(() => undefined));

      stalePrev.click();
      expect(onChangeMonth).toHaveBeenCalledWith(now);
      // The parent pages to the current month; the old grid stays dimmed.
      view.update(
        props({ currentMonth: now, numberOfMonths: 2, onChangeMonth })
      );
      expect(prev()).toBe(stalePrev);
      expect(stalePrev.disabled).toBe(false);

      stalePrev.click();
      expect(onChangeMonth).toHaveBeenCalledTimes(1);
    });

    it('shows the error when the paged months cannot be drawn', async () => {
      const view = await mount({ currentMonth: future, onChangeMonth });
      mockedFetchAvailability.mockResolvedValueOnce({
        name: 'House',
        last_minute_days: 0,
        availabilities: null,
        discounts: []
      } as never);
      view.update(props({ currentMonth: addMonths(future, 1), onChangeMonth }));
      await settle();
      expect(container.innerHTML).toBe('<div>Error</div>');
      expect(mockStopObserving).toHaveBeenCalledTimes(1);
    });

    it('shows the error when paging fails', async () => {
      const view = await mount({ currentMonth: future, onChangeMonth });
      mockedFetchAvailability.mockRejectedValueOnce(new Error('down'));
      view.update(props({ currentMonth: addMonths(future, 1), onChangeMonth }));
      await settle();
      expect(container.innerHTML).toBe('<div>Error</div>');
      expect(mockStopObserving).toHaveBeenCalledTimes(1);
    });

    it('keeps focus on the paging button across the swap', async () => {
      const view = await mount({
        currentMonth: future,
        numberOfMonths: 2,
        onChangeMonth
      });
      next().focus();
      view.update(
        props({
          currentMonth: addMonths(future, 2),
          numberOfMonths: 2,
          onChangeMonth
        })
      );
      await settle();
      expect(document.activeElement).toBe(next());

      prev().focus();
      view.update(
        props({ currentMonth: future, numberOfMonths: 2, onChangeMonth })
      );
      await settle();
      expect(document.activeElement).toBe(prev());
    });

    it('moves focus to next when previous is disabled after paging back', async () => {
      const now = startOfMonth(new Date());
      respond(now, 4);
      const view = await mount({
        currentMonth: addMonths(now, 1),
        numberOfMonths: 1,
        onChangeMonth
      });
      prev().focus();
      view.update(
        props({ currentMonth: now, numberOfMonths: 1, onChangeMonth })
      );
      await settle();
      expect(prev().disabled).toBe(true);
      expect(document.activeElement).toBe(next());
    });

    it('leaves focus alone when no paging button had it', async () => {
      const view = await mount({ currentMonth: future, onChangeMonth });
      (container.querySelector('[role="button"]') as HTMLElement).focus();
      view.update(props({ currentMonth: addMonths(future, 1), onChangeMonth }));
      await settle();
      expect(document.activeElement).toBe(document.body);
    });

    it('rebuilds without refetching when the layout changes', async () => {
      const view = await mount({ currentMonth: future, numberOfMonths: 2 });
      const first = container.querySelector('.bu-months');
      view.update(
        props({ currentMonth: future, numberOfMonths: 2, onChangeMonth })
      );
      expect(container.querySelector('.bu-months')).not.toBe(first);
      expect(next()).not.toBeNull();

      const withNav = container.querySelector('.bu-months');
      view.update(
        props({
          currentMonth: future,
          numberOfMonths: 2,
          numberOfMonthsInARow: 3,
          onChangeMonth
        })
      );
      expect(container.querySelector('.bu-months')).not.toBe(withNav);

      const perRow3 = container.querySelector('.bu-months');
      view.update(
        props({
          currentMonth: future,
          numberOfMonths: 2,
          numberOfMonthsInARow: 3,
          onChangeMonth,
          house: { ...house }
        })
      );
      expect(container.querySelector('.bu-months')).not.toBe(perRow3);
      expect(mockedFetchAvailability).toHaveBeenCalledTimes(1);
    });
  });

  it('shows the error when the first response cannot be drawn', async () => {
    mockedFetchAvailability.mockResolvedValue({
      name: 'House',
      last_minute_days: 0,
      availabilities: availabilityFor(JUNE_2030),
      discounts: null
    } as never);
    await mount();
    expect(container.innerHTML).toBe('<div>Error</div>');
  });

  it('draws nothing, without failing, when the portal shows no months', async () => {
    await mount({ numberOfMonths: 0, onChangeMonth });
    expect(container.querySelector('.bu-months')?.children).toHaveLength(0);
    expect(container.querySelector('button')).toBeNull();
    expect(() => mockRemeasure?.(2)).not.toThrow();
  });

  it('ignores updates while loading and drops late responses', async () => {
    const first = deferred<never>();
    const second = deferred<never>();
    mockedFetchAvailability
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const view = mountMonths(container, props());
    view.update(props({ booking: { ...idle } }));
    expect(mockedFetchAvailability).toHaveBeenCalledTimes(1);

    view.update(props({ currentMonth: addMonths(JUNE_2030, 1) }));
    first.resolve({
      name: 'House',
      last_minute_days: 0,
      availabilities: [],
      discounts: []
    } as never);
    view.destroy();
    second.reject(new Error('late'));
    await settle();
    expect(container.childNodes).toHaveLength(0);
  });

  it('stops measuring and empties the container when destroyed', async () => {
    const view = await mount({ onChangeMonth });
    view.destroy();
    expect(mockStopObserving).toHaveBeenCalledTimes(1);
    expect(container.childNodes).toHaveLength(0);
  });
});
