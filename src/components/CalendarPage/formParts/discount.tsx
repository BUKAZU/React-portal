import React, { useContext } from 'react';
import { BookingFormConfigurationType, HouseType } from '../../../types';
import { AppContext } from '../../AppContext';
import { useCurrency } from '../../CurrencyContext';
import { mountDiscount } from './discountView';
import type { FormState } from './formState';
import PlainViewHost from './PlainViewHost';

interface Props {
  house: HouseType;
  bookingFormConfiguration: BookingFormConfigurationType;
  form: FormState;
}

/** React host for the plain-TS discount section (`mountDiscount`). */
function Discount({
  house,
  bookingFormConfiguration,
  form
}: Props): React.JSX.Element {
  const { apiUrl, locale, portalCode } = useContext(AppContext);
  const { currency } = useCurrency();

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
        form
      }}
    />
  );
}

export default Discount;
