import React from 'react';
import { HouseType, BookingFormConfigurationType } from '../../../types';
import type { FormState } from './formState';
import { mountGuests } from './guestsView';
import PlainViewHost from './PlainViewHost';

interface Props {
  bookingFormConfiguration: BookingFormConfigurationType;
  house: HouseType;
  form: FormState;
}

/** React host for the plain-TS guest selects (`mountGuests`). */
function Guests({
  bookingFormConfiguration,
  house,
  form
}: Props): React.JSX.Element {
  return (
    <PlainViewHost
      mount={mountGuests}
      props={{ house, configuration: bookingFormConfiguration, form }}
    />
  );
}

export default Guests;
