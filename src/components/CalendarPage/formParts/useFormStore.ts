import { useLayoutEffect, useState } from 'react';
import type { FormState } from './formState';
import type { FormStore } from './formStore';

/**
 * The state of the form store for the React form, which it goes away with.
 * `useSyncExternalStore` does not exist in the older React versions the
 * package supports.
 */
export function useFormStore(store: FormStore): FormState {
  const [state, setState] = useState(store.getState);

  useLayoutEffect(() => {
    const read = (): void => setState(store.getState());
    // It may have changed between the render and this effect.
    read();
    return store.subscribe(read);
  }, [store]);

  return state;
}
