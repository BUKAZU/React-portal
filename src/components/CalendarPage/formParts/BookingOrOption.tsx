import React from 'react';
import { HouseType } from '../../../types';
import { useBookingFormContext } from '../BookingFormContext';
import { mountBookingOrOption } from './bookingOrOptionView';
import PlainViewHost from './PlainViewHost';

/** React host for the plain-TS choice (`mountBookingOrOption`). */
function BookingOrOption({ house }: { house: HouseType }): React.JSX.Element {
  const form = useBookingFormContext();

  return <PlainViewHost mount={mountBookingOrOption} props={{ house, form }} />;
}

export default BookingOrOption;
