import {
  currencyChoice,
  initialCurrency,
  normalizeCurrencies
} from '../../_lib/currencies';
import { houseViewEntry, TrackEvent } from '../../_lib/Tracking';
import { firstHouseView } from '../../_lib/track_once';
import { whenChanged } from '../../_lib/when_changed';
import type { BookingFormProps } from './bookingFormView';
import { mountBookingPage, type BookingPageProps } from './bookingPageView';
import {
  calendarReducer,
  initialBooking,
  type CalendarAction
} from './CalendarParts/calendarState';
import {
  mountCalendarScreen,
  type CalendarScreenProps
} from './calendarScreenView';
import type { PlainView } from './formParts/keyedView';

export type CalendarPageProps = Pick<BookingFormProps, 'portalSite' | 'config'>;

function trackHouseView({ config }: CalendarPageProps): void {
  const { objectCode, portalCode, locale } = config;
  if (!firstHouseView(objectCode)) return;
  TrackEvent({
    house_code: objectCode,
    portal_code: portalCode,
    locale,
    interaction_type: 'house_view',
    interaction_info: { entry: houseViewEntry() }
  });
}

/**
 * The page of one accommodation: its calendar, and the booking form once the
 * visitor starts booking the chosen dates. The dates and the currency are kept
 * here, so they are still there after going back to the calendar.
 */
export function mountCalendarPage(
  container: HTMLElement,
  initial: CalendarPageProps
): PlainView<CalendarPageProps> {
  let props = initial;
  let booking = initialBooking;
  // Other settings come with a new page, so these do not change.
  const currencies = normalizeCurrencies(initial.portalSite.currencies);
  let currency = currencyChoice(
    currencies,
    initialCurrency(currencies),
    selectCurrency
  );
  let calendar: PlainView<CalendarScreenProps> | null = null;
  let form: PlainView<BookingPageProps> | null = null;
  const whenScreenChanged = whenChanged();

  function selectCurrency(selected: string): void {
    currency = currencyChoice(currencies, selected, selectCurrency);
    draw();
  }

  function dispatch(action: CalendarAction): void {
    const next = calendarReducer(booking, action);
    if (next === booking) return;
    booking = next;
    draw();
  }

  const calendarProps = (): CalendarScreenProps => ({
    ...props,
    currency,
    booking,
    dispatch
  });

  const formProps = (): BookingPageProps => ({
    ...props,
    currency: currency.currency,
    booking,
    dispatch,
    pitch: null
  });

  function close(): void {
    calendar?.destroy();
    form?.destroy();
    calendar = null;
    form = null;
  }

  function draw(): void {
    whenScreenChanged([booking.bookingStarted], () => {
      close();
      if (booking.bookingStarted) {
        form = mountBookingPage(container, formProps());
      } else {
        calendar = mountCalendarScreen(container, calendarProps());
      }
    });
    calendar?.update(calendarProps());
    form?.update(formProps());
  }

  draw();
  trackHouseView(props);

  return {
    update(next) {
      props = next;
      draw();
      trackHouseView(props);
    },
    destroy: close
  };
}
