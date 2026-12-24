import React, { useContext, useEffect, useRef } from 'react';
import { mountPlainNode } from '../../../_lib/plain_mount';
import { PitchContext } from '../PitchContext';
import { createSuccessMessage } from './messagesView';

/** React host for the plain-TS success message (`createSuccessMessage`). */
function SuccessMessage(): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const toMap = !!useContext(PitchContext);

  useEffect(
    () =>
      mountPlainNode(ref.current as HTMLDivElement, () =>
        createSuccessMessage(toMap)
      ),
    [toMap]
  );

  return <div ref={ref} style={{ display: 'contents' }} />;
}

export default SuccessMessage;
