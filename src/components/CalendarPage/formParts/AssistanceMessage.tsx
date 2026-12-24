import React, { useContext, useEffect, useRef } from 'react';
import { HouseType } from '../../../types';
import { CalendarContext } from '../CalendarParts/CalendarContext';
import { createAssistanceLine, type AssistanceLine } from '../datesView';

/** React host for the plain-TS assistance line (`createAssistanceLine`). */
function AssistanceMessage({ house }: { house: HouseType }): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const line = useRef<AssistanceLine | null>(null);
  const { arrivalDate, departureDate } = useContext(CalendarContext);

  useEffect(() => {
    const dates = { arrivalDate, departureDate };
    if (!line.current) {
      line.current = createAssistanceLine(house.house_type, dates);
      (ref.current as HTMLDivElement).append(line.current.node);
    } else {
      line.current.update(house.house_type, dates);
    }
  }, [house.house_type, arrivalDate, departureDate]);

  return <div ref={ref} style={{ display: 'contents' }} />;
}

export default AssistanceMessage;
