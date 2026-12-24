import React, { createContext, useContext } from 'react';
import { readField, type FormState } from './formParts/formState';
import { PossibleValues } from './formParts/form_types';

export type {
  BookingFormErrors,
  BookingFormTouched
} from './formParts/formState';

export interface BookingFormContextValue extends FormState {
  isSubmitting: boolean;
  setFieldTouched: (name: string, touched?: boolean) => void;
}

const defaultBookingFormContextValue: BookingFormContextValue = {
  values: {
    arrivalDate: {} as PossibleValues['arrivalDate'],
    departureDate: {} as PossibleValues['departureDate'],
    is_option: 'false',
    costs: {},
    adults: 0,
    children: 0,
    babies: 0,
    persons: 0,
    discount: 0,
    country: '',
    cancel_insurance: '0',
    discount_code: '',
    extra_fields: {}
  },
  errors: {},
  touched: {},
  isSubmitting: false,
  setFieldValue: () => undefined,
  setFieldTouched: () => undefined
};

export const BookingFormContext = createContext<BookingFormContextValue>(
  defaultBookingFormContextValue
);

export function useBookingFormContext(): BookingFormContextValue {
  return useContext(BookingFormContext);
}

export function useBookingField(name: string) {
  const form = useBookingFormContext();

  return {
    ...readField(form, name),
    onBlur: () => undefined,
    onChange: (
      event: React.ChangeEvent<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >
    ) => {
      form.setFieldValue(name, event.target.value);
    }
  };
}
