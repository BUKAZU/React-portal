import React from 'react';
import {
  mountBookingFields,
  type BookingFieldsPortalSite
} from './bookingFieldsView';
import type { FormState } from './formState';
import { SingleBookingFieldType } from './form_types';
import PlainViewHost from './PlainViewHost';

interface Props {
  bookingFields: SingleBookingFieldType[];
  PortalSite: BookingFieldsPortalSite;
  form: FormState;
}

/** React host for the plain-TS personal details (`mountBookingFields`). */
function OptionalBookingFields({
  bookingFields,
  PortalSite,
  form
}: Props): React.JSX.Element {
  return (
    <PlainViewHost
      mount={mountBookingFields}
      props={{
        bookingFields,
        portalSite: PortalSite,
        form
      }}
    />
  );
}

export default OptionalBookingFields;
