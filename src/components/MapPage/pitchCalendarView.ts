/**
 * The calendar of the picked pitch. The API knows per accommodation which days
 * are open, not per pitch: when several pitches share one, a day is open while
 * any of them is free. The map then tells whether the picked pitch itself is.
 */
import { t } from '../../intl';
import { fetchAccommodationDetail } from '../../_lib/accommodation';
import type { ApiConfig } from '../../_lib/articles';
import {
  differenceInCalendarDays,
  Parse_EN_US,
  startOfMonth
} from '../../_lib/date_helper';
import { el } from '../../_lib/dom';
import type { BuDate, HouseType } from '../../types';
import {
  calendarReducer,
  initialBooking,
  type CalendarAction
} from '../CalendarPage/CalendarParts/calendarState';
import {
  createLegend,
  mountMonths,
  type MonthsProps,
  type MonthsView
} from '../CalendarPage/CalendarParts/calendarView';
import type { BookingType } from '../CalendarPage/calender_types';
import { createAssistanceLine } from '../CalendarPage/datesView';
import { loadingIcon } from '../icons/plain';

/** yyyy-MM-dd, or empty while not chosen. */
export interface ChosenDates {
  arrival: string;
  departure: string;
}

export interface PitchCalendarOptions {
  config: ApiConfig;
  objectCode: string;
  dates: ChosenDates;
  /** Called for the arrival too, with an empty departure. */
  onChoose: (dates: ChosenDates) => void;
}

export interface PitchCalendar {
  /** The dates were chosen elsewhere, such as in the form above the map. */
  setDates: (dates: ChosenDates) => void;
  destroy: () => void;
}

/** The stay as if it was picked in the calendar; see `calendarReducer`. */
export function stayBooking({ arrival, departure }: ChosenDates): BookingType {
  const selectedDate = Parse_EN_US(arrival);
  const nights = differenceInCalendarDays(Parse_EN_US(departure), selectedDate);
  const day = (date: string, isArrival: boolean): BuDate => ({
    date,
    arrival: isArrival,
    departure: !isArrival,
    min_nights: nights,
    max_nights: nights,
    special_offer: 0
  });
  return {
    ...initialBooking,
    selectedDate,
    arrivalDate: day(arrival, true),
    departureDate: day(departure, false)
  };
}

export function mountPitchCalendar(
  container: HTMLElement,
  { config, objectCode, dates, onChoose }: PitchCalendarOptions
): PitchCalendar {
  let house: HouseType | null = null;
  let months: MonthsView | null = null;
  let assistance: ReturnType<typeof createAssistanceLine> | null = null;
  let destroyed = false;
  let booking = bookingFor(dates);
  let currentMonth = startOfMonth(booking.selectedDate ?? new Date());

  function bookingFor(chosen: ChosenDates): BookingType {
    // An arrival alone is not enough: the calendar has to know its stay rules.
    return chosen.arrival && chosen.departure
      ? stayBooking(chosen)
      : initialBooking;
  }

  const chosenDates = (): ChosenDates => ({
    arrival: booking.arrivalDate?.date ?? '',
    departure: booking.departureDate?.date ?? ''
  });

  function dispatch(action: CalendarAction): void {
    const before = chosenDates();
    booking = calendarReducer(booking, action);
    sync();
    const after = chosenDates();
    if (
      after.arrival !== before.arrival ||
      after.departure !== before.departure
    ) {
      onChoose(after);
    }
  }

  const monthsProps = (shown: HouseType): MonthsProps => ({
    house: shown,
    numberOfMonths: 2,
    numberOfMonthsInARow: 2,
    currentMonth,
    config: { ...config, objectCode },
    booking,
    onChangeMonth: (month) => {
      currentMonth = month;
      sync();
    },
    onDayClick: (day) => {
      // After a whole stay the next click starts a new one.
      if (booking.departureDate && day.arrival) booking = initialBooking;
      dispatch({ type: 'clicked', day, house: shown });
    },
    onHover: (date, valid) => dispatch({ type: 'hover', date, valid }),
    onUnhover: () => dispatch({ type: 'unhover' })
  });

  function sync(): void {
    if (!house) return;
    assistance!.update(house.house_type, booking);
    months!.update(monthsProps(house));
  }

  async function load(): Promise<void> {
    container.replaceChildren(el('div', {}, loadingIcon()));
    try {
      const detail = await fetchAccommodationDetail({ ...config, objectCode });
      if (destroyed) return;
      // Zero is no maximum.
      const loaded = { ...detail, max_nights: detail.max_nights || Infinity };
      const slot = el('div', { style: 'display: contents;' });
      assistance = createAssistanceLine(loaded.house_type, booking);
      container.replaceChildren(
        assistance.node,
        slot,
        createLegend(loaded.house_type)
      );
      months = mountMonths(slot, monthsProps(loaded));
      house = loaded;
    } catch {
      if (destroyed) return;
      container.replaceChildren(
        el(
          'p',
          { class: 'bukazu-error-message' },
          t('something_went_wrong_please_try_again')
        )
      );
    }
  }

  void load();

  return {
    setDates(next) {
      const { arrival, departure } = chosenDates();
      // What was just picked in the calendar itself comes back from the form.
      if (next.arrival === arrival && next.departure === departure) return;
      booking = bookingFor(next);
      if (booking.selectedDate) {
        currentMonth = startOfMonth(booking.selectedDate);
      }
      sync();
    },
    destroy() {
      destroyed = true;
      months?.destroy();
      container.replaceChildren();
    }
  };
}
