export interface CommitControl {
  /** Reports the control's value, if it is valid and not the last known one. */
  commit: () => void;
  /** Shows the value from the props; only a new one replaces what is entered. */
  show: (value: string) => void;
}

/**
 * Ties a control to a filter: its value is reported once the visitor leaves
 * the control, and on every `commit()`, but never twice in a row.
 */
export function commitControl(
  control: HTMLInputElement | HTMLSelectElement,
  onCommit: (value: string) => void
): CommitControl {
  let shown: string | null = null;
  let known = '';

  const commit = (): void => {
    if (control.value === known || !control.validity.valid) return;
    known = control.value;
    onCommit(known);
  };

  // Chrome also sends a blur while it removes a focused control, when the
  // control still counts as connected. A moment later it no longer does, so an
  // unfinished value is not saved when the portal leaves the page.
  control.addEventListener('blur', () =>
    queueMicrotask(() => {
      if (control.isConnected) commit();
    })
  );

  return {
    commit,
    show(value) {
      if (value === shown) return;
      shown = value;
      control.value = value;
      // Read back: a control drops a value it does not accept.
      known = control.value;
    }
  };
}
