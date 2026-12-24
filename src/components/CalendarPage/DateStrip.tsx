import React, { useContext, useEffect, useRef } from 'react';
import { mountPlainNode } from '../../_lib/plain_mount';
import { CalendarContext } from './CalendarParts/CalendarContext';
import { createDateStrip } from './datesView';

interface Props {
  house: { house_type: string };
  persons: number;
  /** Opens the calendar to change the dates. */
  onChange: () => void;
}

/** React host for the plain-TS date strip (`createDateStrip`). */
function DateStrip({ house, persons, onChange }: Props): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const { arrivalDate, departureDate } = useContext(CalendarContext);

  useEffect(
    () =>
      mountPlainNode(
        ref.current as HTMLDivElement,
        () =>
          createDateStrip(
            house.house_type,
            { arrivalDate, departureDate },
            persons,
            onChange
          ) ?? document.createDocumentFragment()
      ),
    [house.house_type, arrivalDate, departureDate, persons, onChange]
  );

  return <div ref={ref} style={{ display: 'contents' }} />;
}

export default DateStrip;
