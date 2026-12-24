import React, { act, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import type { FormState } from '../formState';
import type { FormStore } from '../formStore';
import { useFormStore } from '../useFormStore';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function fakeStore(adults: number) {
  const listeners = new Set<() => void>();
  let state = { values: { adults } } as unknown as FormState;
  const store = {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  } as unknown as FormStore;
  const set = (next: number) => {
    state = { values: { adults: next } } as unknown as FormState;
    listeners.forEach((listener) => listener());
  };
  return { store, set, listeners };
}

function Child({ onLayout }: { onLayout?: () => void }) {
  useLayoutEffect(() => onLayout?.(), []);
  return null;
}

function Reader({
  store,
  onLayout
}: {
  store: FormStore;
  onLayout?: () => void;
}) {
  const { values } = useFormStore(store);
  return (
    <p>
      {values.adults}
      <Child onLayout={onLayout} />
    </p>
  );
}

describe('useFormStore', () => {
  it('follows the store it is given until it unmounts', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    const first = fakeStore(1);
    const second = fakeStore(5);

    // Changed after the render, before the hook listens.
    act(() =>
      root.render(<Reader store={first.store} onLayout={() => first.set(2)} />)
    );
    expect(container.textContent).toBe('2');

    act(() => first.set(3));
    expect(container.textContent).toBe('3');

    act(() => root.render(<Reader store={second.store} />));
    expect(container.textContent).toBe('5');
    expect(first.listeners.size).toBe(0);

    act(() => root.unmount());
    expect(second.listeners.size).toBe(0);
  });
});
