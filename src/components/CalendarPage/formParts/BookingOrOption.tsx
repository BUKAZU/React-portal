import React from 'react';
import { HouseType } from '../../../types';
import { mountBookingOrOption } from './bookingOrOptionView';
import type { FormState } from './formState';
import PlainViewHost from './PlainViewHost';

interface Props {
  house: HouseType;
  form: FormState;
}

/** React host for the plain-TS choice (`mountBookingOrOption`). */
function BookingOrOption({ house, form }: Props): React.JSX.Element {
  return <PlainViewHost mount={mountBookingOrOption} props={{ house, form }} />;
}

export default BookingOrOption;
