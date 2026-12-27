import React, {
  useContext,
  useEffect,
  useReducer,
  useRef,
  useState
} from 'react';
import { AppContext } from '../AppContext';
import { useCurrency } from '../CurrencyContext';
import CurrencySelector from '../CurrencySelector';
import PlainViewHost from '../PlainViewHost';
import { mountBookingPage } from '../CalendarPage/bookingPageView';
import {
  calendarReducer,
  initialBooking
} from '../CalendarPage/CalendarParts/calendarState';
import type { BookingType } from '../CalendarPage/calender_types';
import type { AppPortalSite } from '../loadPortalSite';
import { differenceInCalendarDays, Parse_EN_US } from '../../_lib/date_helper';
import type { BuDate } from '../../types';
import { mountMapView, type MapView, type PitchSelection } from './mapView';

interface Props {
  portalSite: AppPortalSite;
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

/** The booking form, until the visitor goes back to the map. */
function PitchBooking({
  portalSite,
  selection,
  onBack
}: Props & {
  selection: PitchSelection;
  onBack: () => void;
}): React.JSX.Element | null {
  const { apiUrl, locale, portalCode } = useContext(AppContext);
  const { currency } = useCurrency();
  const [booking, dispatch] = useReducer(
    calendarReducer,
    selection,
    pickedStay
  );
  const { bookingStarted } = booking;

  useEffect(() => {
    if (!bookingStarted) onBack();
  }, [bookingStarted, onBack]);

  if (!bookingStarted) return null;
  const { objectCode, instanceId, name } = selection;
  return (
    <PlainViewHost
      mount={mountBookingPage}
      props={{
        portalSite,
        config: { apiUrl, locale, portalCode, objectCode },
        currency,
        booking,
        dispatch,
        pitch: { instanceId, name }
      }}
    />
  );
}

/** Thin React wrapper joining the plain map to the booking form. */
function MapPage({ portalSite }: Props): React.JSX.Element {
  const { portalCode, objectCode, apiUrl, locale } = useContext(AppContext);
  const { currency } = useCurrency();
  const [selection, setSelection] = useState<PitchSelection | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const view = useRef<MapView | null>(null);

  useEffect(() => {
    const mounted = mountMapView(containerRef.current!, {
      config: { apiUrl, portalCode, locale },
      objectCode,
      onBook: setSelection
    });
    view.current = mounted;
    setSelection(null);
    return mounted.destroy;
  }, [apiUrl, portalCode, locale, objectCode]);

  useEffect(() => {
    view.current!.setCurrency(currency);
  }, [apiUrl, portalCode, locale, objectCode, currency]);

  // Stable, so the booking only reports a return once.
  const back = useRef(() => {
    setSelection(null);
    view.current!.refresh();
  }).current;

  return (
    <>
      {/* The map stays mounted so the chosen dates survive a booking. */}
      <div hidden={!!selection}>
        <CurrencySelector />
        <div className="bu-map" ref={containerRef} />
      </div>
      {selection && (
        <PitchBooking
          portalSite={portalSite}
          selection={selection}
          onBack={back}
        />
      )}
    </>
  );
}

export default MapPage;
