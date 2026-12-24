import React, { useContext, useEffect, useRef } from 'react';
import { mountPlainNode } from '../../../_lib/plain_mount';
import { AppContext } from '../../AppContext';
import { createCancelInsuranceText } from './messagesView';

/** React host for the plain-TS explanation (`createCancelInsuranceText`). */
function CancelInsuranceText(): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const { locale } = useContext(AppContext);

  useEffect(
    () =>
      mountPlainNode(ref.current as HTMLDivElement, () =>
        createCancelInsuranceText(locale)
      ),
    [locale]
  );

  return <div ref={ref} style={{ display: 'contents' }} />;
}

export default CancelInsuranceText;
