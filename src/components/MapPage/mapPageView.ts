import type { CurrencyChoice } from '../../_lib/currencies';
import { differenceInCalendarDays, Parse_EN_US } from '../../_lib/date_helper';
import { el, setText } from '../../_lib/dom';
import { reportError } from '../../_lib/sentry';
import { whenChanged } from '../../_lib/when_changed';
import { t } from '../../intl';
import type { BuDate, PortalConfig } from '../../types';
import {
  mountBookingPage,
  type BookingPageProps
} from '../CalendarPage/bookingPageView';
import {
  calendarReducer,
  initialBooking,
  type CalendarAction
} from '../CalendarPage/CalendarParts/calendarState';
import type { BookingType } from '../CalendarPage/calender_types';
import type { PlainView } from '../CalendarPage/formParts/keyedView';
import { mountCurrencySelector } from '../currencySelectorView';
import type { AppPortalSite } from '../loadPortalSite';
import { mountMapView, type MapView, type PitchSelection } from './mapView';

export interface MapPageProps {
  portalSite: AppPortalSite;
  config: PortalConfig;
  /** Shared with the other pages of the portal, such as the calendar. */
  currency: CurrencyChoice;
}

function stayDate(date: string, nights: number, arrival: boolean): BuDate {
  return {
    date,
    arrival,
    departure: !arrival,
    min_nights: nights,
    max_nights: nights,
    special_offer: 0
  };
}

/** The stay picked on the map, as if it was picked in the calendar. */
function pickedStay({
  arrival,
  departure,
  persons
}: PitchSelection): BookingType {
  const selectedDate = Parse_EN_US(arrival);
  const nights = differenceInCalendarDays(Parse_EN_US(departure), selectedDate);
  return {
    ...initialBooking,
    selectedDate,
    arrivalDate: stayDate(arrival, nights, true),
    departureDate: stayDate(departure, nights, false),
    persons,
    bookingStarted: true
  };
}

/** The booking form of the picked pitch, until the visitor goes back. */
function mountPitchBooking(
  container: HTMLElement,
  initial: MapPageProps,
  selection: PitchSelection,
  onBack: () => void
): PlainView<MapPageProps> {
  const { objectCode, instanceId, name } = selection;
  let props = initial;
  let booking = pickedStay(selection);

  function dispatch(action: CalendarAction): void {
    booking = calendarReducer(booking, action);
    if (booking.bookingStarted) form.update(formProps());
    else onBack();
  }

  const formProps = (): BookingPageProps => ({
    portalSite: props.portalSite,
    config: { ...props.config, objectCode },
    currency: props.currency.currency,
    booking,
    dispatch,
    pitch: { instanceId, name }
  });

  const form = mountBookingPage(container, formProps());

  return {
    update(next) {
      props = next;
      form.update(formProps());
    },
    destroy: form.destroy
  };
}

/**
 * The page of a campground: its map, and the booking form once the visitor
 * picked a pitch. The map is only hidden meanwhile, so the chosen dates are
 * still there after going back.
 */
export function mountMapPage(
  container: HTMLElement,
  initial: MapPageProps
): PlainView<MapPageProps> {
  let props = initial;
  let map: MapView | null = null;
  let booking: PlainView<MapPageProps> | null = null;
  const whenSiteChanged = whenChanged();
  const whenMapChanged = whenChanged();

  const currencyHost = el('div', { style: 'display: contents' });
  const mapHost = el('div', { class: 'bu-map' });
  const mapScreen = el('div', {}, currencyHost, mapHost);
  const bookingHost = el('div', { style: 'display: contents' });
  /** Shown below the map when the booking form did not open. */
  const bookingError = el('p', {
    class: 'bukazu-error-message',
    role: 'alert'
  });

  function closeBooking(): void {
    booking?.destroy();
    booking = null;
    // Also takes away the message of a form that did not open.
    bookingHost.replaceChildren();
    mapScreen.hidden = false;
  }

  function book(selection: PitchSelection): void {
    closeBooking();
    try {
      booking = mountPitchBooking(bookingHost, props, selection, () => {
        closeBooking();
        // The pitch may be taken by now.
        map?.refresh();
      });
      mapScreen.hidden = true;
    } catch (error) {
      // No error boundary sees an error from a click, so the map stays.
      reportError(error as Error);
      bookingHost.replaceChildren(bookingError);
    }
  }

  function sync(): void {
    const { apiUrl, portalCode, objectCode, locale } = props.config;
    // Another language keeps the booking, another map does not.
    whenSiteChanged([apiUrl, portalCode, objectCode], closeBooking);
    // The texts of the map are translated when it is built.
    whenMapChanged([apiUrl, portalCode, objectCode, locale], () => {
      setText(bookingError, t('something_went_wrong_please_try_again'));
      map?.destroy();
      map = mountMapView(mapHost, {
        config: { apiUrl, portalCode, locale },
        objectCode,
        onBook: book
      });
    });
    map?.setCurrency(props.currency.currency);
    booking?.update(props);
  }

  const currencySelector = mountCurrencySelector(currencyHost, props.currency);
  container.replaceChildren(mapScreen, bookingHost);
  sync();

  return {
    update(next) {
      props = next;
      currencySelector.update(props.currency);
      sync();
    },
    destroy() {
      booking?.destroy();
      map?.destroy();
      currencySelector.destroy();
      container.replaceChildren();
    }
  };
}
