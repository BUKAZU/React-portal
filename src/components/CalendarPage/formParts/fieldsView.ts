import { t } from '../../../intl';
import { el } from '../../../_lib/dom';
import { createPersonsArray } from './BookingHelpers';
import { readField, type FormState } from './formState';

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
type SyncForm = (form: FormState) => void;

export interface FieldView {
  node: HTMLElement;
  /** Shows the field's current value and error. */
  sync: SyncForm;
}

/**
 * Ties a control to a form field: edits go to the form, and the returned
 * function shows the form's value. The control is only written to when it
 * differs, so the cursor stays where it is while typing.
 */
export function bindControl(
  control: Control,
  name: string,
  form: () => FormState
): SyncForm {
  let known = '';
  const report = (): void => {
    // Browsers send both events for one edit; the second one adds nothing.
    if (control.value === known) return;
    known = control.value;
    form().setFieldValue(name, known);
  };
  control.addEventListener('input', report);
  control.addEventListener('change', report);

  return (state) => {
    known = String(readField(state, name).value);
    if (control.value !== known) control.value = known;
    // A value that is not on offer shows the first option.
    if (control instanceof HTMLSelectElement && control.selectedIndex < 0) {
      control.selectedIndex = 0;
    }
  };
}

/** An error at the end of `parent`, only there while it has a text. */
export function createErrorLine(
  parent: HTMLElement
): (error: string | false | undefined) => void {
  const line = el('div', { class: 'error-message bu-error-message' });
  return (error) => {
    if (!error) {
      line.remove();
      return;
    }
    if (line.textContent !== error) line.textContent = error;
    if (!line.parentNode) parent.append(line);
  };
}

/** A select with the numbers 0 to `count`. */
export function createCountSelect(
  attributes: Record<string, string>,
  count: number
): HTMLSelectElement {
  return el(
    'select',
    attributes,
    ...createPersonsArray(count).map((option) =>
      el('option', { value: String(option) }, String(option))
    )
  );
}

/** A labelled 0 to `count` select with an explanation below it. */
export function createNumberField(
  {
    name,
    count,
    description
  }: { name: string; count: number; description: string },
  form: () => FormState
): FieldView {
  const select = createCountSelect({ id: name, name }, count);
  const node = el(
    'div',
    { class: 'form-row inline', id: `bukazu_form_${name}` },
    el('label', { for: name }, t(name)),
    select,
    el('div', { class: 'age-description' }, description)
  );
  const showValue = bindControl(select, name, form);
  const showError = createErrorLine(node);

  return {
    node,
    sync(state) {
      showValue(state);
      const { touched, error } = readField(state, name);
      showError(touched && error);
    }
  };
}

/** A labelled date input; the label is the translation of the field's name. */
export function createDateField(
  {
    name,
    required = false,
    description = ''
  }: { name: string; required?: boolean; description?: string },
  form: () => FormState
): FieldView {
  const input = el('input', {
    type: 'date',
    class: 'bukazu-date-picker',
    id: name,
    name,
    required
  });
  const node = el(
    'div',
    { class: 'form-row', id: `bukazu_form_${name}` },
    el('label', { for: name }, t(name)),
    input,
    el('span', { class: 'bu-input-description' }, description)
  );
  const showValue = bindControl(input, name, form);
  const showError = createErrorLine(node);

  return {
    node,
    sync(state) {
      showValue(state);
      const { touched, error } = readField(state, name);
      showError(touched && error);
    }
  };
}
