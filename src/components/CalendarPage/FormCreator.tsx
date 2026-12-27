import React, { useContext, useState } from 'react';
import { AppContext } from '../AppContext';
import { useCurrency } from '../CurrencyContext';
import type { AppPortalSite } from '../loadPortalSite';
import type { HouseType } from '../../types';
import { createBookingStore, mountBookingForm } from './bookingFormView';
import {
  CalendarContext,
  CalendarContextDispatch,
  type CalendarAction
} from './CalendarParts/CalendarContext';
import PlainViewHost from './formParts/PlainViewHost';
import { PitchContext } from './PitchContext';

interface Props {
  house: HouseType;
  /** The house was fetched for other dates; the right one is on its way. */
  outdated?: boolean;
  PortalSite: AppPortalSite;
}

/** React host for the plain-TS booking form (`mountBookingForm`). */
function FormCreator({
  house,
  outdated = false,
  PortalSite
}: Props): JSX.Element {
  const { apiUrl, locale, portalCode, objectCode } = useContext(AppContext);
  const { currency } = useCurrency();
  const booking = useContext(CalendarContext);
  // Kept here, as another locale mounts the form anew.
  const [store] = useState(() =>
    createBookingStore({ house, portalSite: PortalSite, booking, currency })
  );

  return (
    <PlainViewHost
      mount={mountBookingForm}
      props={{
        store,
        house,
        outdated,
        portalSite: PortalSite,
        config: { apiUrl, locale, portalCode, objectCode },
        currency,
        booking,
        dispatch: useContext(CalendarContextDispatch) as (
          action: CalendarAction
        ) => void,
        pitch: useContext(PitchContext)
      }}
    />
  );
}

export default FormCreator;
