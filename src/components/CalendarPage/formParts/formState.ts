import { byString } from './BookingHelpers';
import type { PossibleValues } from './form_types';

export type BookingFormErrors = Record<string, string | undefined>;
export interface BookingFormTouched {
  [key: string]: boolean | BookingFormTouched | undefined;
}

/** What the plain-TS form parts need from the booking form. */
export interface FormState {
  values: PossibleValues;
  errors: BookingFormErrors;
  touched: BookingFormTouched;
  setFieldValue: (name: string, value: unknown) => void;
}

export interface FieldState {
  value: unknown;
  error: string | undefined;
  touched: boolean;
}

/**
 * One field of the form. `name` may be a path (`costs[3]`,
 * `extra_fields.date_of_birth`); errors and touched flags are found under the
 * literal name as well as under the path.
 */
export function readField(
  { values, errors, touched }: Omit<FormState, 'setFieldValue'>,
  name: string
): FieldState {
  const error = [errors[name], byString(errors, name)].find(
    (candidate) => typeof candidate === 'string'
  ) as string | undefined;
  const isTouched = [touched[name], byString(touched, name)].find(
    (candidate) => typeof candidate === 'boolean'
  ) as boolean | undefined;

  return {
    value: byString(values, name) ?? '',
    error,
    touched: isTouched ?? false
  };
}
