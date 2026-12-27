import React, { useContext } from 'react';
import { AppContext } from '../AppContext';
import { useCurrency } from '../CurrencyContext';
import type { AppPortalSite } from '../loadPortalSite';
import { mountBookingPage } from './bookingPageView';
import {
  CalendarContext,
  CalendarContextDispatch,
  type CalendarAction
} from './CalendarParts/CalendarContext';
import PlainViewHost from './formParts/PlainViewHost';
import { PitchContext } from './PitchContext';

interface Props {
  portalSite: AppPortalSite;
}

/** React host for the plain-TS booking form (`mountBookingPage`). */
function BookingForm({ portalSite }: Props): React.JSX.Element {
  const { apiUrl, locale, portalCode, objectCode } = useContext(AppContext);
  const { currency } = useCurrency();

  return (
    <PlainViewHost
      mount={mountBookingPage}
      props={{
        portalSite,
        config: { apiUrl, locale, portalCode, objectCode },
        currency,
        booking: useContext(CalendarContext),
        dispatch: useContext(CalendarContextDispatch) as (
          action: CalendarAction
        ) => void,
        pitch: useContext(PitchContext)
      }}
    />
  );
}

export default BookingForm;
