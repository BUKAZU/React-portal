export interface CommitControl {
  /** Reports the control's value, unless that is the last known one. */
  commit: () => void;
  /** Shows the value from the props; only a new one replaces what is entered. */
  show: (value: string) => void;
}

/**
 * Ties a control to a filter: its value is reported on the given events, once
 * per value. A chosen filter leaves the panel, and browsers may send a blur
 * for a focused control that is removed; that one must not report again.
 */
export function commitControl(
  control: HTMLInputElement | HTMLSelectElement,
  events: ('blur' | 'change')[],
  onCommit: (value: string) => void
): CommitControl {
  let shown: string | null = null;
  let known = '';

  const commit = (): void => {
    if (control.value === known) return;
    known = control.value;
    onCommit(known);
  };
  events.forEach((event) => control.addEventListener(event, commit));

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
