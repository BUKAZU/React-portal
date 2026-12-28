import { t } from '../../intl';
import {
  AccommodationDetailError,
  fetchAccommodationDetail
} from '../../_lib/accommodation';
import type { CurrencyChoice } from '../../_lib/currencies';
import { startOfMonth } from '../../_lib/date_helper';
import { el } from '../../_lib/dom';
import { reportError } from '../../_lib/sentry';
import { whenChanged } from '../../_lib/when_changed';
import { createApiError } from '../Error/apiErrorView';
import { loadingIcon } from '../icons/plain';
import type { HouseType } from '../../types';
import type { BookingFormProps } from './bookingFormView';
import {
  createLegend,
  mountMonths,
  type MonthsProps,
  type MonthsView
} from './CalendarParts/calendarView';
import { createAssistanceLine } from './datesView';
import type { PlainView } from './formParts/keyedView';
import { mountStayBar, type StayBarProps } from './PriceField/priceView';

export interface CalendarScreenProps extends Pick<
  BookingFormProps,
  'portalSite' | 'config' | 'booking' | 'dispatch'
> {
  currency: CurrencyChoice;
}

/**
 * The availability calendar with the stay bar pinned under it. The bar is
 * sticky inside the portal (never fixed on the host page), so it shows as soon
 * as the calendar block is in view and rests at its end when scrolled past.
 */
function mountCalendar(
  container: HTMLElement,
  house: HouseType,
  initial: CalendarScreenProps
): PlainView<CalendarScreenProps> {
  let props = initial;
  let currentMonth = startOfMonth(initial.booking.selectedDate ?? new Date());
  const whenStayChanged = whenChanged();

  const monthsProps = (): MonthsProps => {
    const { portalSite, config, booking, dispatch } = props;
    const { show_months_amount, show_months_in_a_row_amount } =
      portalSite.bookingFormConfiguration;
    return {
      house,
      numberOfMonths: show_months_amount,
      numberOfMonthsInARow: show_months_in_a_row_amount,
      currentMonth,
      config,
      booking,
      onChangeMonth: (month) => {
        currentMonth = month;
        sync();
      },
      onDayClick: (day) => dispatch({ type: 'clicked', day, house }),
      onHover: (date, valid) => dispatch({ type: 'hover', date, valid }),
      onUnhover: () => dispatch({ type: 'unhover' })
    };
  };

  const barProps = (): StayBarProps => {
    const { config, currency, booking, dispatch } = props;
    const { arrivalDate, departureDate, persons } = booking;
    return {
      house,
      arrivalDate,
      departureDate,
      persons: booking.chosenPersons ?? persons,
      config,
      currency,
      onReset: () => dispatch({ type: 'reset' }),
      onPersons: (chosen) =>
        dispatch({ type: 'choose_persons', persons: chosen }),
      onStart: (chosen) => dispatch({ type: 'start', persons: chosen })
    };
  };

  const assistance = createAssistanceLine(house.house_type, props.booking);
  const monthsSlot = el('div', { style: 'display: contents;' });
  // `position: sticky` lives on this element.
  const barSlot = el('div', { class: 'price-overview bu-stay-bar-wrap' });
  container.replaceChildren(
    el('div', { class: 'bup-16' }, house.name),
    el(
      'div',
      { class: 'calendar-container bu-calendar-page' },
      el(
        'div',
        { class: 'calendar-section bu-calendar-main' },
        assistance.node,
        monthsSlot,
        createLegend(house.house_type)
      ),
      barSlot
    )
  );
  const bar = mountStayBar(barSlot, barProps());
  let months: MonthsView;
  try {
    months = mountMonths(monthsSlot, monthsProps());
  } catch (reason) {
    // Nobody gets to destroy the bar, which may be asking for a price.
    bar.destroy();
    throw reason;
  }

  function sync(): void {
    const { currency, booking } = props;
    assistance.update(house.house_type, booking);
    months.update(monthsProps());
    // Hovering the calendar changes nothing on the bar.
    whenStayChanged(
      [booking.arrivalDate, booking.departureDate, currency],
      () => bar.update(barProps())
    );
  }

  return {
    update(next) {
      props = next;
      sync();
    },
    destroy() {
      months.destroy();
      bar.destroy();
      container.replaceChildren();
    }
  };
}

/** Asks for the accommodation and shows its calendar. */
export function mountCalendarScreen(
  container: HTMLElement,
  initial: CalendarScreenProps
): PlainView<CalendarScreenProps> {
  let props = initial;
  let request = '';
  /** Only the answer to the latest request counts. */
  let run = 0;
  let calendar: PlainView<CalendarScreenProps> | null = null;

  function show(node: HTMLElement): void {
    calendar?.destroy();
    calendar = null;
    container.replaceChildren(node);
  }

  const frame = (content: HTMLElement): HTMLElement =>
    el('div', { id: 'calendar-container' }, content);

  function fail(reason: unknown): void {
    const error =
      reason instanceof Error
        ? reason
        : new Error(`The accommodation request failed: ${String(reason)}`);
    show(el('div', {}, createApiError(error)));
  }

  function load(): void {
    const mine = ++run;
    show(el('div', {}, loadingIcon()));

    fetchAccommodationDetail(props.config).then(
      (house) => {
        if (mine !== run) return;
        const slot = el('div');
        show(frame(slot));
        try {
          calendar = mountCalendar(slot, house, props);
        } catch (reason) {
          // An answer the calendar cannot be drawn from. No error boundary
          // sees this one, and its message means nothing to the visitor.
          reportError(reason as Error);
          show(
            el(
              'div',
              { class: 'bukazu-error-message' },
              el('h2', {}, t('something_went_wrong_please_try_again'))
            )
          );
        }
      },
      (reason: unknown) => {
        if (mine !== run) return;
        // A 404 means the accommodation is not on this portal site.
        if (reason instanceof AccommodationDetailError && reason.notFound) {
          show(frame(el('div', {}, t('no_house_found'))));
        } else {
          fail(reason);
        }
      }
    );
  }

  function sync(): void {
    const { apiUrl, locale, portalCode, objectCode } = props.config;
    const next = JSON.stringify([apiUrl, locale, portalCode, objectCode]);
    if (next === request) {
      calendar?.update(props);
      return;
    }
    request = next;
    load();
  }
  sync();

  return {
    update(next) {
      props = next;
      sync();
    },
    destroy() {
      run += 1;
      calendar?.destroy();
      calendar = null;
      container.replaceChildren();
    }
  };
}
