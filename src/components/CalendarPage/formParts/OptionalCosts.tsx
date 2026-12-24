import React from 'react';
import type { FormState } from './formState';
import { mountOptionalCosts, type OptionalCost } from './optionalCostsView';
import PlainViewHost from './PlainViewHost';

interface Props {
  costs: OptionalCost[];
  /** ISO 4217 currency code the amounts are expressed in (EUR when unknown). */
  currency?: string;
  form: FormState;
}

/** React host for the plain-TS extras (`mountOptionalCosts`). */
function OptionalCosts({
  costs,
  currency = 'EUR',
  form
}: Props): React.JSX.Element {
  return (
    <PlainViewHost
      mount={mountOptionalCosts}
      props={{ costs, currency, form }}
    />
  );
}

export default OptionalCosts;
