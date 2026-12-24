import React, { useContext } from 'react';
import { HouseType } from '../../../types';
import { AppContext } from '../../AppContext';
import { useBookingFormContext } from '../BookingFormContext';
import { PossibleValues } from './form_types';
import { mountInsurances } from './insurancesView';
import PlainViewHost from './PlainViewHost';

type Props = {
  house: HouseType;
  values: PossibleValues;
};

/** React host for the plain-TS insurance section (`mountInsurances`). */
export function Insurances({ house, values }: Props): React.JSX.Element {
  const { locale } = useContext(AppContext);
  const form = useBookingFormContext();

  return (
    <PlainViewHost
      mount={mountInsurances}
      props={{ house, locale, form: { ...form, values } }}
    />
  );
}
