import React, { useContext, useEffect, useRef } from 'react';
import { HouseType } from '../../../types';
import { AppContext } from '../../AppContext';
import { CalendarContext, CalendarContextDispatch } from './CalendarContext';
import { mountMonths, type MonthsProps, type MonthsView } from './calendarView';

interface Props {
  house: HouseType;
  numberOfMonths: number;
  numberOfMonthsInARow: number;
  currentMonth: Date;
  /** Pages the visible range; omitted when the calendar is not navigable. */
  changeMonth?: (month: Date) => void;
}

/**
 * React host for the plain-TS months grid (`calendarView.ts`). It passes the
 * calendar state in and the visitor's clicks and hovers back to the calendar
 * reducer.
 */
function Months({
  numberOfMonthsInARow,
  currentMonth,
  numberOfMonths,
  house,
  changeMonth
}: Props): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const view = useRef<MonthsView | null>(null);
  const { portalCode, objectCode, locale, apiUrl } = useContext(AppContext);
  const booking = useContext(CalendarContext);
  const dispatch = useContext(CalendarContextDispatch);

  const props: MonthsProps = {
    house,
    numberOfMonths,
    numberOfMonthsInARow,
    currentMonth,
    config: { apiUrl, locale, portalCode, objectCode },
    booking,
    onChangeMonth: changeMonth,
    onDayClick: (day) => dispatch({ type: 'clicked', day, house }),
    onHover: (date, valid) => dispatch({ type: 'hover', date, valid }),
    onUnhover: () => dispatch({ type: 'unhover' })
  };
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    const mounted = mountMonths(ref.current as HTMLDivElement, latest.current);
    view.current = mounted;
    return () => {
      mounted.destroy();
      view.current = null;
    };
  }, []);

  useEffect(() => {
    view.current?.update(latest.current);
  }, [
    house,
    numberOfMonths,
    numberOfMonthsInARow,
    currentMonth,
    apiUrl,
    locale,
    portalCode,
    objectCode,
    booking,
    changeMonth,
    dispatch
  ]);

  return <div ref={ref} style={{ display: 'contents' }} />;
}

export default Months;
