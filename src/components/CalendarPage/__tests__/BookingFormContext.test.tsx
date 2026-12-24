import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  useBookingFormContext,
  type BookingFormContextValue
} from '../BookingFormContext';

describe('BookingFormContext', () => {
  it('has an empty form that ignores changes outside a provider', () => {
    let form!: BookingFormContextValue;
    function Reader() {
      form = useBookingFormContext();
      return null;
    }
    renderToStaticMarkup(<Reader />);

    form.setFieldValue('adults', 3);
    form.setFieldTouched('adults');
    expect(form.values.adults).toBe(0);
    expect(form.touched).toEqual({});
  });
});
