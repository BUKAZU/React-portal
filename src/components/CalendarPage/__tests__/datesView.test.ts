import {
  createAssistanceLine,
  createDateStrip,
  mountDatePopover,
  type DatePopoverProps
} from '../datesView';
import type { MonthsProps } from '../CalendarParts/calendarView';
import type { BookingType } from '../calender_types';
import type { BuDate, HouseType } from '../../../types';

const mockMountMonths = jest.fn();
const mockMonthsUpdate = jest.fn();
const mockMonthsDestroy = jest.fn();
jest.mock('../CalendarParts/calendarView', () => ({
  ...jest.requireActual('../CalendarParts/calendarView'),
  mountMonths: (...args: unknown[]) => mockMountMonths(...args)
}));

beforeEach(() => {
  (window as { __localeId__?: string }).__localeId__ = 'en';
  jest.clearAllMocks();
  mockMountMonths.mockReturnValue({
    update: mockMonthsUpdate,
    destroy: mockMonthsDestroy
  });
});

const day = (date: string, extra: Partial<BuDate> = {}): BuDate => ({
  date,
  arrival: true,
  departure: true,
  min_nights: 7,
  max_nights: 14,
  special_offer: 0,
  ...extra
});
const arrival = day('2030-06-03');
const departure = day('2030-06-10');

describe('createAssistanceLine', () => {
  const text = (dates: Parameters<typeof createAssistanceLine>[1]) =>
    createAssistanceLine('house', dates).node;

  it('asks for an arrival date first', () => {
    const node = text({ arrivalDate: null, departureDate: null });
    expect(node.className).toBe('bu-assistance');
    expect(node.getAttribute('role')).toBe('status');
    expect(node.textContent).toBe('Choose an arrival date');
    expect(node.querySelector('.bu-assistance-hint')).toBeNull();
  });

  it('asks for the departure with the arrival and minimum stay as hint', () => {
    const node = text({ arrivalDate: arrival, departureDate: null });
    expect(node.querySelector('.bu-assistance-title')?.textContent).toBe(
      'Select a departure date'
    );
    const hint = node.querySelector('.bu-assistance-hint')?.textContent;
    expect(hint).toContain('Your arrival date is');
    expect(hint).toContain('June 2030');
    expect(hint).toContain('At least 7 nights');
  });

  it('shows both dates and the nights once the stay is complete', () => {
    const node = text({ arrivalDate: arrival, departureDate: departure });
    expect(node.querySelector('.bu-assistance-title')?.textContent).toContain(
      '→'
    );
    expect(node.querySelector('.bu-assistance-hint')?.textContent).toBe(
      '7 nights'
    );
    expect(node.textContent).not.toContain('Your arrival date is');
    expect(node.textContent).not.toContain('Select a departure date');
  });

  it('changes the text in place, and only when the dates change', () => {
    const line = createAssistanceLine('house', {
      arrivalDate: null,
      departureDate: null
    });
    const title = line.node.firstElementChild;
    line.update('house', { arrivalDate: null, departureDate: null });
    expect(line.node.firstElementChild).toBe(title);

    line.update('house', { arrivalDate: arrival, departureDate: null });
    expect(line.node.textContent).toContain('Select a departure date');
    expect(line.node.firstElementChild).not.toBe(title);
  });
});

describe('createDateStrip', () => {
  it('renders nothing while a date is missing', () => {
    const noop = () => undefined;
    expect(
      createDateStrip(
        'house',
        { arrivalDate: arrival, departureDate: null },
        2,
        noop
      )
    ).toBeNull();
    expect(
      createDateStrip(
        'house',
        { arrivalDate: null, departureDate: departure },
        2,
        noop
      )
    ).toBeNull();
  });

  it('shows both dates, the nights and the persons as pills', () => {
    const strip = createDateStrip(
      'house',
      { arrivalDate: arrival, departureDate: departure },
      4,
      () => undefined
    ) as HTMLElement;
    expect(strip.className).toBe('bu-date-strip');
    const pills = strip.querySelectorAll('.bu-date-pill');
    expect(pills).toHaveLength(2);
    expect(pills[0].querySelector('svg')).not.toBeNull();
    expect(pills[0].querySelector('.bu-date-pill-label')?.textContent).toBe(
      'Arrival'
    );
    expect(
      pills[0].querySelector('.bu-date-pill-value')?.textContent
    ).toContain('June 2030');
    expect(pills[1].textContent).toContain('Departure');
    expect(strip.querySelector('.bu-date-strip-arrow svg')).not.toBeNull();
    const plain = strip.querySelectorAll('.bu-pill');
    expect(plain[0].textContent).toBe('7 nights');
    expect(plain[1].textContent).toBe('4 persons');
  });

  it('reopens the calendar from a date pill and from "Change dates"', () => {
    const onChange = jest.fn();
    const strip = createDateStrip(
      'house',
      { arrivalDate: arrival, departureDate: departure },
      2,
      onChange
    ) as HTMLElement;
    (strip.querySelector('.bu-date-pill') as HTMLElement).click();
    const change = strip.querySelector('.bu-date-strip-change') as HTMLElement;
    change.click();
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(change.textContent).toBe('Change dates');
    expect(change.querySelector('svg')).not.toBeNull();
  });
});

describe('mountDatePopover', () => {
  const house = {
    house_type: 'house',
    persons: 4,
    max_nights: 14
  } as HouseType;
  const outer: BookingType = {
    selectedDate: new Date(2030, 5, 3),
    arrivalDate: arrival,
    departureDate: departure,
    bookingStarted: true,
    persons: 2
  };
  const onClose = jest.fn();
  const onApply = jest.fn();
  let container: HTMLDivElement;

  function props(extra: Partial<DatePopoverProps> = {}): DatePopoverProps {
    return {
      house,
      numberOfMonths: 2,
      numberOfMonthsInARow: 2,
      config: {
        apiUrl: 'https://api.example.com',
        locale: 'en',
        portalCode: 'portal',
        objectCode: 'house'
      },
      booking: outer,
      onClose,
      onApply,
      ...extra
    };
  }

  const monthsProps = (): MonthsProps =>
    mockMonthsUpdate.mock.calls.at(-1)?.[0] ?? mockMountMonths.mock.calls[0][1];
  const done = () =>
    container.querySelector('.bu-button-primary') as HTMLButtonElement;

  const opened: { destroy: () => void }[] = [];
  const open = (extra: Partial<DatePopoverProps> = {}) => {
    const view = mountDatePopover(container, props(extra));
    opened.push(view);
    return view;
  };

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });
  afterEach(() => {
    // Each popover listens on the document until it is destroyed.
    opened.splice(0).forEach((view) => view.destroy());
    container.remove();
  });

  it('opens on the month of the arrival with the stay and Done enabled', () => {
    open();
    const dialog = container.querySelector('.bu-popover') as HTMLElement;
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-label')).toBe('Change dates');
    expect(
      container
        .querySelector('.bu-popover-backdrop')
        ?.getAttribute('aria-label')
    ).toBe('Close');
    expect(mockMountMonths).toHaveBeenCalledTimes(1);
    expect(monthsProps()).toMatchObject({
      house,
      numberOfMonths: 2,
      numberOfMonthsInARow: 2,
      currentMonth: new Date(2030, 5, 1),
      booking: expect.objectContaining({
        arrivalDate: arrival,
        departureDate: departure,
        bookingStarted: true
      })
    });
    expect(dialog.querySelector('.bu-assistance-hint')?.textContent).toBe(
      '7 nights'
    );
    expect(dialog.querySelectorAll('.bu-legend-item')).toHaveLength(4);
    expect(done().textContent).toBe('Done');
    expect(done().disabled).toBe(false);
  });

  it('opens on the current month when no arrival is chosen yet', () => {
    open({
      booking: {
        ...outer,
        selectedDate: null,
        arrivalDate: null,
        departureDate: null
      }
    });
    expect(monthsProps().currentMonth.getMonth()).toBe(new Date().getMonth());
    expect(done().disabled).toBe(true);
  });

  it('applies the dates chosen inside and closes', () => {
    open();
    const nextArrival = day('2030-07-05');
    const nextDeparture = day('2030-07-12');
    monthsProps().onDayClick(nextArrival);
    expect(done().disabled).toBe(true);
    expect(container.textContent).toContain('Select a departure date');

    monthsProps().onHover(new Date(2030, 6, 12), true);
    expect(monthsProps().booking.hoverDate).toEqual(new Date(2030, 6, 12));
    monthsProps().onUnhover();
    expect(monthsProps().booking.hoverDate).toBeNull();

    monthsProps().onDayClick(nextDeparture);
    expect(done().disabled).toBe(false);
    done().click();
    expect(onApply).toHaveBeenCalledWith(nextArrival, nextDeparture);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('never applies an incomplete stay', () => {
    open();
    monthsProps().onDayClick(day('2030-07-05'));
    done().disabled = false;
    done().click();
    expect(onApply).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('pages its own months', () => {
    open();
    monthsProps().onChangeMonth?.(new Date(2030, 7, 1));
    expect(monthsProps().currentMonth).toEqual(new Date(2030, 7, 1));
  });

  it('closes without changes on Close, the backdrop and Escape', () => {
    open();
    (container.querySelector('.bu-button-ghost') as HTMLElement).click();
    (container.querySelector('.bu-popover-backdrop') as HTMLElement).click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(onClose).toHaveBeenCalledTimes(3);
    expect(onApply).not.toHaveBeenCalled();
  });

  it('takes new settings but keeps the dates chosen inside', () => {
    const view = open();
    monthsProps().onDayClick(day('2030-07-05'));
    const later = jest.fn();
    const legend = container.querySelector('.bu-legend');
    view.update(props({ onClose: later, numberOfMonths: 3 }));
    expect(monthsProps().numberOfMonths).toBe(3);
    expect(monthsProps().booking.arrivalDate?.date).toBe('2030-07-05');
    expect(container.querySelector('.bu-legend')).toBe(legend);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(later).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();

    view.update(props({ house: { ...house, house_type: 'boat' } }));
    expect(container.querySelector('.bu-legend')).not.toBe(legend);
  });

  it('stops listening for Escape and destroys the months when destroyed', () => {
    const view = open();
    view.destroy();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onClose).not.toHaveBeenCalled();
    expect(mockMonthsDestroy).toHaveBeenCalledTimes(1);
    expect(container.childNodes).toHaveLength(0);
  });
});
