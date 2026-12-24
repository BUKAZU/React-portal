import React from 'react';
import { HouseType, BookingFormConfigurationType } from '../../../types';
import { useBookingFormContext } from '../BookingFormContext';
import { mountGuests } from './guestsView';
import PlainViewHost from './PlainViewHost';

interface Props {
  bookingFormConfiguration: BookingFormConfigurationType;
  house: HouseType;
}

/** React host for the plain-TS guest selects (`mountGuests`). */
function Guests({ bookingFormConfiguration, house }: Props): React.JSX.Element {
  const form = useBookingFormContext();

  return (
    <PlainViewHost
      mount={mountGuests}
      props={{ house, configuration: bookingFormConfiguration, form }}
    />
  );
}

export default Guests;
