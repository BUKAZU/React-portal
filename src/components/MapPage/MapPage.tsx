import React, { useContext, useEffect, useRef, useState } from 'react';
import { AppContext } from '../AppContext';
import { useCurrency } from '../CurrencyContext';
import CurrencySelector from '../CurrencySelector';
import BookingForm from '../CalendarPage/BookingForm';
import {
  CalendarContext,
  CalendarProvider
} from '../CalendarPage/CalendarParts/CalendarContext';
import { PitchContext } from '../CalendarPage/PitchContext';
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

/** The booking form, until the visitor goes back to the map. */
function PitchBooking({
  portalSite,
  onBack
}: Props & { onBack: () => void }): React.JSX.Element | null {
  const { bookingStarted } = useContext(CalendarContext);

  useEffect(() => {
    if (!bookingStarted) onBack();
  }, [bookingStarted, onBack]);

  return bookingStarted ? <BookingForm portalSite={portalSite} /> : null;
}

/** Thin React wrapper joining the plain map to the booking form. */
function MapPage({ portalSite }: Props): React.JSX.Element {
  const context = useContext(AppContext);
  const { portalCode, objectCode, apiUrl, locale } = context;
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

  let booking = null;
  if (selection) {
    const arrival = Parse_EN_US(selection.arrival);
    const nights = differenceInCalendarDays(
      Parse_EN_US(selection.departure),
      arrival
    );
    booking = (
      <AppContext.Provider
        value={{ ...context, objectCode: selection.objectCode }}
      >
        <PitchContext.Provider
          value={{ instanceId: selection.instanceId, name: selection.name }}
        >
          <CalendarProvider
            initialState={{
              selectedDate: arrival,
              arrivalDate: stayDate(selection.arrival, nights, true),
              departureDate: stayDate(selection.departure, nights, false),
              persons: selection.persons,
              bookingStarted: true
            }}
          >
            <PitchBooking portalSite={portalSite} onBack={back} />
          </CalendarProvider>
        </PitchContext.Provider>
      </AppContext.Provider>
    );
  }

  return (
    <>
      {/* The map stays mounted so the chosen dates survive a booking. */}
      <div hidden={!!selection}>
        <CurrencySelector />
        <div className="bu-map" ref={containerRef} />
      </div>
      {booking}
    </>
  );
}

export default MapPage;
