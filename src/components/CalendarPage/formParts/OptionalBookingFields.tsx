import React from 'react';
import { useBookingFormContext } from '../BookingFormContext';
import {
  mountBookingFields,
  type BookingFieldsPortalSite
} from './bookingFieldsView';
import type { BookingFormErrors, BookingFormTouched } from './formState';
import { PossibleValues, SingleBookingFieldType } from './form_types';
import PlainViewHost from './PlainViewHost';

interface Props {
  bookingFields: SingleBookingFieldType[];
  errors: BookingFormErrors;
  touched: BookingFormTouched;
  PortalSite: BookingFieldsPortalSite;
  values: PossibleValues;
}

/** React host for the plain-TS personal details (`mountBookingFields`). */
function OptionalBookingFields({
  bookingFields,
  errors,
  touched,
  PortalSite,
  values
}: Props): React.JSX.Element {
  const { setFieldValue } = useBookingFormContext();

  return (
    <PlainViewHost
      mount={mountBookingFields}
      props={{
        bookingFields,
        portalSite: PortalSite,
        form: { values, errors, touched, setFieldValue }
      }}
    />
  );
}

export default OptionalBookingFields;
