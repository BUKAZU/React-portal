import React, { useEffect, useRef } from 'react';
import { mountPlainNode } from '../../../_lib/plain_mount';
import { createLegend } from './calendarView';

interface Props {
  house: {
    house_type: string;
  };
}

/** React host for the plain-TS legend (`createLegend`). */
function Legend({ house }: Props): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(
    () =>
      mountPlainNode(ref.current as HTMLDivElement, () =>
        createLegend(house.house_type)
      ),
    [house.house_type]
  );
  return <div ref={ref} style={{ display: 'contents' }} />;
}

export default Legend;
