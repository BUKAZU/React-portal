import React, { useContext, useEffect, useRef } from 'react';
import { HouseType } from '../../types';
import { AppContext } from '../AppContext';
import {
  CalendarContext,
  CalendarContextDispatch
} from './CalendarParts/CalendarContext';
import {
  mountDatePopover,
  type DatePopover as PopoverView,
  type DatePopoverProps
} from './datesView';

interface Props {
  house: HouseType;
  numberOfMonths: number;
  numberOfMonthsInARow: number;
  onClose: () => void;
}

/**
 * React host for the plain-TS date popover (`mountDatePopover`). The popover
 * starts from the form's stay and hands the new dates to the calendar
 * reducer when the visitor presses "Done".
 */
function DatePopover({
  house,
  numberOfMonths,
  numberOfMonthsInARow,
  onClose
}: Props): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const view = useRef<PopoverView | null>(null);
  const booking = useContext(CalendarContext);
  const dispatch = useContext(CalendarContextDispatch);
  const { portalCode, objectCode, locale, apiUrl } = useContext(AppContext);

  const props: DatePopoverProps = {
    house,
    numberOfMonths,
    numberOfMonthsInARow,
    config: { apiUrl, locale, portalCode, objectCode },
    booking,
    onClose,
    onApply: (arrivalDate, departureDate) =>
      dispatch({ type: 'set_dates', arrivalDate, departureDate })
  };
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    const mounted = mountDatePopover(
      ref.current as HTMLDivElement,
      latest.current
    );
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
    apiUrl,
    locale,
    portalCode,
    objectCode,
    onClose,
    dispatch
  ]);

  return <div ref={ref} style={{ display: 'contents' }} />;
}

export default DatePopover;
