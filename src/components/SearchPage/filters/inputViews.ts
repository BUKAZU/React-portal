import { el } from '../../../_lib/dom';
import type { PlainView } from '../../CalendarPage/formParts/keyedView';
import { commitControl, type CommitControl } from './commitControl';
import type { FieldProps } from './filter_types';

function mountInput(
  container: HTMLElement,
  initial: FieldProps,
  type: 'text' | 'number' | 'date',
  extend: (
    input: HTMLInputElement,
    control: CommitControl
  ) => ((props: FieldProps) => void) | void
): PlainView<FieldProps> {
  let props = initial;
  const { id } = initial.field;
  const input = el('input', { id, name: id, type });
  const control = commitControl(input, ['blur'], (value) =>
    props.onChange(id, value)
  );
  const syncMore = extend(input, control);

  function sync(): void {
    syncMore?.(props);
    control.show(props.value);
  }

  sync();
  container.replaceChildren(input);

  return {
    update(next) {
      props = next;
      sync();
    },
    destroy() {
      container.replaceChildren();
    }
  };
}

export function mountTextFilter(
  container: HTMLElement,
  props: FieldProps
): PlainView<FieldProps> {
  return mountInput(container, props, 'text', () => undefined);
}

export function mountNumberFilter(
  container: HTMLElement,
  props: FieldProps
): PlainView<FieldProps> {
  return mountInput(container, props, 'number', (input) => {
    input.min = '0';
    return ({ field, PortalSite }) => {
      const max =
        PortalSite[field.id === 'persons_min' ? 'max_persons' : field.id];
      if (max === undefined || max === null) input.removeAttribute('max');
      else input.max = String(max);
    };
  });
}

/**
 * Browsers update a date input's value while its picker is still open (e.g.
 * when paging to another month). Committing that value moves the field into
 * the active-filter pills, removing the input and closing the picker, so it is
 * only committed once the visitor leaves the field or hits Enter.
 */
export function mountDateFilter(
  container: HTMLElement,
  props: FieldProps
): PlainView<FieldProps> {
  return mountInput(container, props, 'date', (input, { commit }) => {
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') commit();
    });
  });
}
