import React, { useContext } from 'react';
import { HouseType } from '../../../types';
import { AppContext } from '../../AppContext';
import type { FormState } from './formState';
import { mountInsurances } from './insurancesView';
import PlainViewHost from './PlainViewHost';

type Props = {
  house: HouseType;
  form: FormState;
};

/** React host for the plain-TS insurance section (`mountInsurances`). */
export function Insurances({ house, form }: Props): React.JSX.Element {
  const { locale } = useContext(AppContext);

  return (
    <PlainViewHost mount={mountInsurances} props={{ house, locale, form }} />
  );
}
