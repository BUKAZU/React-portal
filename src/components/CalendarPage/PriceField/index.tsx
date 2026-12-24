import React, { useContext, useEffect, useRef } from 'react';
import { HouseType } from '../../../types';
import { AppContext } from '../../AppContext';
import { useCurrency } from '../../CurrencyContext';
import {
  CalendarContext,
  CalendarContextDispatch
} from '../CalendarParts/CalendarContext';
import { mountStayBar, type StayBar, type StayBarProps } from './priceView';

interface Props {
  house: HouseType;
}

/**
 * React host for the plain-TS stay bar (`priceView.ts`). It passes the
 * calendar state, the app config and the currency in, and the bar's actions
 * back to the calendar reducer.
 */
function PriceField({ house }: Props): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const bar = useRef<StayBar | null>(null);
  const { arrivalDate, departureDate } = useContext(CalendarContext);
  const dispatch = useContext(CalendarContextDispatch);
  const { portalCode, objectCode, locale, apiUrl } = useContext(AppContext);
  const currency = useCurrency();

  const props: StayBarProps = {
    house,
    arrivalDate,
    departureDate,
    config: { apiUrl, locale, portalCode, objectCode },
    currency,
    onReset: () => dispatch({ type: 'reset' }),
    onStart: (persons) => dispatch({ type: 'start', persons })
  };
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    const mounted = mountStayBar(ref.current as HTMLDivElement, latest.current);
    bar.current = mounted;
    return () => {
      mounted.destroy();
      bar.current = null;
    };
  }, []);

  // Redraw only when something the bar shows changes; hovering the calendar
  // re-renders this component without changing any of these.
  useEffect(() => {
    bar.current?.update(latest.current);
  }, [
    house,
    arrivalDate,
    departureDate,
    apiUrl,
    locale,
    portalCode,
    objectCode,
    currency,
    dispatch
  ]);

  return <div ref={ref} style={{ display: 'contents' }} />;
}

export default PriceField;
