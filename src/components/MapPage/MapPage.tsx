import React, { useEffect, useReducer, useRef, useState } from 'react';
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
import type { CurrencyChoice } from '../../_lib/currencies';
import type { BuDate, PortalConfig } from '../../types';
import {
  mountMapView,
  type MapChoice,
  type MapView,
  type PitchSelection
} from './mapView';

interface Props {
  portalSite: AppPortalSite;
  config: PortalConfig;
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

/** The booking form, until the visitor goes back to the map. */
function PitchBooking({
  portalSite,
  config,
  currency: { currency },
  selection,
  onBack
}: Props & {
  selection: PitchSelection;
  onBack: () => void;
}): React.JSX.Element | null {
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
        config: { ...config, objectCode },
        currency,
        booking,
        dispatch,
        pitch: { instanceId, name }
      }}
    />
  );
}

/** Thin React wrapper joining the plain map to the booking form. */
function MapPage({
  portalSite,
  config,
  currency: choice
}: Props): React.JSX.Element {
  const { portalCode, objectCode, apiUrl, locale } = config;
  const { currency } = choice;
  const [selection, setSelection] = useState<PitchSelection | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const view = useRef<MapView | null>(null);

  // What was chosen on the map, and for which one; another language keeps it.
  const site = JSON.stringify([apiUrl, portalCode, objectCode]);
  const kept = useRef<{ site: string; choice: MapChoice } | null>(null);

  useEffect(() => {
    const mounted = mountMapView(containerRef.current!, {
      config: { apiUrl, portalCode, locale },
      objectCode,
      onBook: setSelection,
      choice: kept.current?.site === site ? kept.current.choice : undefined
    });
    view.current = mounted;
    return () => {
      kept.current = { site, choice: mounted.getChoice() };
      mounted.destroy();
    };
  }, [apiUrl, portalCode, locale, objectCode]);

  useEffect(() => {
    setSelection(null);
  }, [site]);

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
        <CurrencySelector {...choice} />
        <div className="bu-map" ref={containerRef} />
      </div>
      {selection && (
        <PitchBooking
          portalSite={portalSite}
          config={config}
          currency={choice}
          selection={selection}
          onBack={back}
        />
      )}
    </>
  );
}

export default MapPage;
