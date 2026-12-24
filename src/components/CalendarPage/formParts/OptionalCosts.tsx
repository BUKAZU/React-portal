import React from 'react';
import { useBookingFormContext } from '../BookingFormContext';
import { mountOptionalCosts, type OptionalCost } from './optionalCostsView';
import PlainViewHost from './PlainViewHost';

interface Props {
  costs: OptionalCost[];
  /** ISO 4217 currency code the amounts are expressed in (EUR when unknown). */
  currency?: string;
}

/** React host for the plain-TS extras (`mountOptionalCosts`). */
function OptionalCosts({ costs, currency = 'EUR' }: Props): React.JSX.Element {
  const form = useBookingFormContext();

  return (
    <PlainViewHost
      mount={mountOptionalCosts}
      props={{ costs, currency, form }}
    />
  );
}

export default OptionalCosts;
