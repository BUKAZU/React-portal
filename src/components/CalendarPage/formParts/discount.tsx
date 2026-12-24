import React, { useContext } from 'react';
import { BookingFormConfigurationType, HouseType } from '../../../types';
import { AppContext } from '../../AppContext';
import { useCurrency } from '../../CurrencyContext';
import { useBookingFormContext } from '../BookingFormContext';
import { mountDiscount } from './discountView';
import type { BookingFormErrors } from './formState';
import { PossibleValues } from './form_types';
import PlainViewHost from './PlainViewHost';

interface Props {
  errors: BookingFormErrors;
  house: HouseType;
  bookingFormConfiguration: BookingFormConfigurationType;
  values: PossibleValues;
}

/** React host for the plain-TS discount section (`mountDiscount`). */
function Discount({
  errors,
  house,
  bookingFormConfiguration,
  values
}: Props): React.JSX.Element {
  const { apiUrl, locale, portalCode } = useContext(AppContext);
  const { currency } = useCurrency();
  const form = useBookingFormContext();

  return (
    <PlainViewHost
      mount={mountDiscount}
      props={{
        house,
        showDiscountCode: bookingFormConfiguration.show_discount_code,
        request: {
          apiUrl,
          locale,
          portalCode,
          objectCode: house.code,
          currency
        },
        form: { ...form, errors, values }
      }}
    />
  );
}

export default Discount;
