import { t } from '../../intl';
import { el } from '../../_lib/dom';
import {
  differenceInCalendarDays,
  FormatIntl,
  LONG_DATE_FORMAT,
  Parse_EN_US,
  startOfMonth
} from '../../_lib/date_helper';
import { arrowIcon, calendarIcon, editIcon } from '../icons/plain';
import { calendarReducer } from './CalendarParts/CalendarContext';
import {
  createLegend,
  mountMonths,
  type MonthsProps
} from './CalendarParts/calendarView';
import type { BookingType } from './calender_types';
import type { BuDate, HouseType } from '../../types';

type Dates = Pick<BookingType, 'arrivalDate' | 'departureDate'>;

function longDate(date: Date): string {
  return FormatIntl(date, LONG_DATE_FORMAT);
}

/** The title and hint of the assistance line for the dates chosen so far. */
function assistanceContent(
  houseType: string,
  { arrivalDate, departureDate }: Dates
): HTMLElement[] {
  const title = (text: string) =>
    el('span', { class: 'bu-assistance-title' }, text);
  const hint = (text: string) =>
    el('span', { class: 'bu-assistance-hint' }, text);

  if (arrivalDate?.date && departureDate?.date) {
    const arrival = Parse_EN_US(arrivalDate.date);
    const departure = Parse_EN_US(departureDate.date);
    return [
      title(`${longDate(arrival)} → ${longDate(departure)}`),
      hint(t('nights', { count: differenceInCalendarDays(departure, arrival) }))
    ];
  }
  if (arrivalDate?.date) {
    return [
      title(t(`${houseType}.pick_your_departure_in_the_calendar`)),
      hint(
        `${t(`${houseType}.you_picked_arrival_date`)} ${longDate(
          Parse_EN_US(arrivalDate.date)
        )} · ${t('minimum_nights', { minimum: arrivalDate.min_nights })}`
      )
    ];
  }
  return [title(t(`${houseType}.pick_your_arrivaldate_in_the_calendar`))];
}

export interface AssistanceLine {
  node: HTMLElement;
  /** Changes the text in place, so screen readers announce the new status. */
  update: (houseType: string, dates: Dates) => void;
}

/**
 * One line above the months: what to do next, with the chosen dates as the
 * muted hint. It is a live status, so it is one element whose text changes.
 */
export function createAssistanceLine(
  houseType: string,
  dates: Dates
): AssistanceLine {
  const node = el('div', { class: 'bu-assistance', role: 'status' });
  let shown: string | null = null;
  const update = (type: string, next: Dates): void => {
    // Hovering re-renders on every move; only a real change is announced.
    const key = [type, next.arrivalDate?.date, next.departureDate?.date].join(
      '|'
    );
    if (key === shown) return;
    shown = key;
    node.replaceChildren(...assistanceContent(type, next));
  };
  update(houseType, dates);
  return { node, update };
}

/**
 * The chosen stay as a strip of pills above the booking form: arrival,
 * departure, nights and persons. The date pills and "Change dates" reopen the
 * calendar. Null while a date is missing.
 */
export function createDateStrip(
  houseType: string,
  { arrivalDate, departureDate }: Dates,
  persons: number,
  onChange: () => void
): HTMLElement | null {
  if (!arrivalDate || !departureDate) return null;

  const arrival = Parse_EN_US(arrivalDate.date);
  const departure = Parse_EN_US(departureDate.date);
  const datePill = (label: string, date: Date): HTMLElement => {
    const pill = el(
      'button',
      { type: 'button', class: 'bu-date-pill' },
      calendarIcon(),
      el(
        'span',
        { class: 'bu-date-pill-text' },
        el('span', { class: 'bu-date-pill-label' }, label),
        el('span', { class: 'bu-date-pill-value' }, longDate(date))
      )
    );
    pill.addEventListener('click', onChange);
    return pill;
  };
  const change = el(
    'button',
    { type: 'button', class: 'bu-link-button bu-date-strip-change' },
    editIcon(),
    t('change_dates')
  );
  change.addEventListener('click', onChange);

  return el(
    'div',
    { class: 'bu-date-strip' },
    el(
      'div',
      { class: 'bu-date-strip-dates' },
      datePill(t(`${houseType}.arrival`), arrival),
      el(
        'span',
        { class: 'bu-date-strip-arrow', 'aria-hidden': 'true' },
        arrowIcon(18)
      ),
      datePill(t(`${houseType}.departure`), departure),
      el(
        'span',
        { class: 'bu-pill' },
        t('nights', {
          count: differenceInCalendarDays(departure, arrival)
        })
      ),
      el('span', { class: 'bu-pill' }, `${persons} ${t('persons')}`)
    ),
    change
  );
}

export interface DatePopoverProps {
  house: HouseType;
  numberOfMonths: number;
  numberOfMonthsInARow: number;
  config: MonthsProps['config'];
  /** The form's stay; the popover starts from it. */
  booking: BookingType;
  onClose: () => void;
  /** Hands the newly chosen dates to the form. */
  onApply: (arrivalDate: BuDate, departureDate: BuDate) => void;
}

export interface DatePopover {
  /** Takes new settings; the dates chosen inside are kept. */
  update: (props: DatePopoverProps) => void;
  destroy: () => void;
}

/**
 * Reopens the calendar under the date strip. It works on its own copy of the
 * dates, so the form keeps its stay until "Done" applies the new one.
 * Clicking outside or pressing Escape closes it without changes.
 */
export function mountDatePopover(
  container: HTMLElement,
  initial: DatePopoverProps
): DatePopover {
  let props = initial;
  let booking: BookingType = {
    ...initial.booking,
    hoverDate: null,
    hoverValid: false,
    bookingStarted: true
  };
  let currentMonth = startOfMonth(booking.selectedDate ?? new Date());

  const dispatch = (action: Parameters<typeof calendarReducer>[1]): void => {
    booking = calendarReducer(booking, action);
    render();
  };

  const assistance = createAssistanceLine(props.house.house_type, booking);
  const monthsSlot = el('div', { style: 'display: contents;' });
  const legendSlot = el('div', { style: 'display: contents;' });
  const close = el(
    'button',
    { type: 'button', class: 'bu-button-ghost' },
    t('close')
  );
  const done = el(
    'button',
    { type: 'button', class: 'bu-button-primary' },
    t('done')
  );
  const backdrop = el('button', {
    type: 'button',
    class: 'bu-popover-backdrop',
    'aria-label': t('close')
  });

  close.addEventListener('click', () => props.onClose());
  backdrop.addEventListener('click', () => props.onClose());
  done.addEventListener('click', () => {
    const { arrivalDate, departureDate } = booking;
    if (!arrivalDate || !departureDate) return;
    props.onApply(arrivalDate, departureDate);
    props.onClose();
  });
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') props.onClose();
  };
  document.addEventListener('keydown', onKey);

  container.replaceChildren(
    backdrop,
    el(
      'div',
      {
        class: 'bu-popover',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': t('change_dates')
      },
      assistance.node,
      monthsSlot,
      el(
        'div',
        { class: 'bu-popover-footer' },
        legendSlot,
        el('div', { class: 'bu-popover-actions' }, close, done)
      )
    )
  );

  function monthsProps(): MonthsProps {
    return {
      house: props.house,
      numberOfMonths: props.numberOfMonths,
      numberOfMonthsInARow: props.numberOfMonthsInARow,
      currentMonth,
      config: props.config,
      booking,
      onChangeMonth: (month) => {
        currentMonth = month;
        render();
      },
      onDayClick: (day) =>
        dispatch({ type: 'clicked', day, house: props.house }),
      onHover: (date, valid) => dispatch({ type: 'hover', date, valid }),
      onUnhover: () => dispatch({ type: 'unhover' })
    };
  }

  const months = mountMonths(monthsSlot, monthsProps());
  let legendType: string | null = null;

  function render(): void {
    const type = props.house.house_type;
    assistance.update(type, booking);
    if (type !== legendType) {
      legendType = type;
      legendSlot.replaceChildren(createLegend(type));
    }
    done.disabled = !booking.arrivalDate || !booking.departureDate;
    months.update(monthsProps());
  }

  render();

  return {
    update(next) {
      props = next;
      render();
    },
    destroy() {
      document.removeEventListener('keydown', onKey);
      months.destroy();
      container.replaceChildren();
    }
  };
}
