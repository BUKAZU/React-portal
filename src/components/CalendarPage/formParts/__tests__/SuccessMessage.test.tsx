import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import SuccessMessage from '../SuccessMessage';
import { PitchContext, type Pitch } from '../../PitchContext';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function hint(pitch: Pitch | null): string | null {
  const container = document.createElement('div');
  const root = createRoot(container);
  act(() =>
    root.render(
      <PitchContext.Provider value={pitch}>
        <SuccessMessage />
      </PitchContext.Provider>
    )
  );
  const text = container.querySelector('.bu-success-hint')!.textContent;
  act(() => root.unmount());
  return text;
}

describe('SuccessMessage', () => {
  it('announces the return to the calendar', () => {
    expect(hint(null)).toBe('You will return to the calendar in a moment.');
  });

  it('announces the return to the map for a pitch', () => {
    expect(hint({ instanceId: 3, name: 'Pitch 3' })).toBe(
      'You will return to the map in a moment.'
    );
  });
});
