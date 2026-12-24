import { t } from '../../../intl';
import { loadCountries, type CountryEntry } from '../../../_lib/countries';
import { el } from '../../../_lib/dom';
import { isInt } from '../../../_lib/utils';
import {
  bindControl,
  createDateField,
  createErrorLine,
  type FieldView
} from './fieldsView';
import { readField, type FormState } from './formState';
import type { PossibleValues, SingleBookingFieldType } from './form_types';
import type { PlainView } from './keyedView';
import RequiredBookingFields from './RequiredBookingFields';

interface BookingFieldDefinition {
  id: string;
  label: string | null;
  field_type: string;
}

/** The portal's own booking fields and its `<field>_label` texts. */
export interface BookingFieldsPortalSite {
  booking_fields?: BookingFieldDefinition[];
  [key: string]: unknown;
}

export interface BookingFieldsProps {
  bookingFields: SingleBookingFieldType[];
  portalSite: BookingFieldsPortalSite;
  form: FormState;
}

const INSURED_FIELDS = ['address', 'house_number', 'zipcode', 'city'];

/** The fields to show: with an insurance the full address is required. */
export function visibleBookingFields(
  bookingFields: SingleBookingFieldType[],
  cancelInsurance: PossibleValues['cancel_insurance']
): SingleBookingFieldType[] {
  if (cancelInsurance !== '1' && cancelInsurance !== '2') return bookingFields;

  const required = RequiredBookingFields.filter(({ id }) =>
    INSURED_FIELDS.includes(id)
  );
  return [
    ...bookingFields.map(
      (field) => required.find(({ id }) => id === field.id) ?? field
    ),
    ...required.filter(
      ({ id }) => !bookingFields.some((field) => field.id === id)
    )
  ];
}

/** Enter in a field must not submit the booking. */
function ignoreEnter(control: HTMLElement): void {
  control.addEventListener('keypress', (event) => {
    if (event.key === 'Enter') event.preventDefault();
  });
}

interface InputFieldOptions {
  /** Path of the value in the form; also the id of the control. */
  name: string;
  label: string;
  type: string;
  required: boolean;
}

/** A labelled control in a row; `errorOf` tells which error to show. */
function createRow(
  control: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
  { name, label, required }: Omit<InputFieldOptions, 'type'>,
  errorOf: (form: FormState) => string | false | undefined,
  form: () => FormState
): FieldView {
  const node = el(
    'div',
    { class: 'form-row' },
    el('label', { for: name }, `${label} `, required && el('span', {}, '*')),
    control
  );
  const showValue = bindControl(control, name, form);
  const showError = createErrorLine(node);

  return {
    node,
    sync(state) {
      showValue(state);
      showError(errorOf(state));
    }
  };
}

function createInputRow(
  options: InputFieldOptions,
  errorOf: (form: FormState) => string | false | undefined,
  form: () => FormState
): FieldView {
  const { name, type, required } = options;
  const attributes = { id: name, name, required };
  const control =
    type === 'textarea'
      ? el('textarea', attributes)
      : el('input', { ...attributes, type });
  ignoreEnter(control);
  return createRow(control, options, errorOf, form);
}

/** The country list; empty and disabled until it is loaded. */
interface Countries {
  list: CountryEntry[];
  loading: boolean;
}

function createCountryRow(
  label: string,
  required: boolean,
  countries: Countries,
  form: () => FormState
): FieldView {
  const select = el('select', { name: 'country', id: 'country', required });
  const row = createRow(
    select,
    { name: 'country', label, required },
    ({ errors }) => errors.country,
    form
  );
  let shown: CountryEntry[] | null = null;

  return {
    node: row.node,
    sync(state) {
      if (shown !== countries.list) {
        shown = countries.list;
        select.replaceChildren(
          el('option', { value: '' }, '—'),
          ...shown.map(({ alpha2, name }) =>
            el('option', { value: alpha2 }, name)
          )
        );
      }
      select.disabled = countries.loading;
      row.sync(state);
    }
  };
}

/** The row of one field; null for a portal field that does not exist. */
function createFieldRow(
  input: SingleBookingFieldType,
  portalSite: BookingFieldsPortalSite,
  countries: Countries,
  form: () => FormState
): FieldView | null {
  const id = input.id === 'telephone' ? 'phonenumber' : input.id;
  const required = !!input.required;

  if (input.type === 'booking_field' || isInt(id)) {
    const definition = portalSite.booking_fields?.find(
      (field) => field.id === id
    );
    if (!definition) return null;

    const name = `extra_fields.booking_field_${definition.id}`;
    return createInputRow(
      {
        name,
        label: definition.label ?? '',
        type: definition.field_type,
        required
      },
      // The error is known by the id, the touched flag by the path.
      (state) =>
        (readField(state, name).touched || !!state.touched[input.id]) &&
        state.errors[input.id],
      form
    );
  }

  const label = String(portalSite[`${id.replace(/\./g, '_')}_label`] ?? '');
  if (id === 'country') {
    return createCountryRow(label, required, countries, form);
  }
  if (input.type === 'date') {
    // The date field is a row itself; the outer one keeps the form's spacing.
    const field = createDateField({ name: id, required }, form);
    return { ...field, node: el('div', { class: 'form-row' }, field.node) };
  }
  return createInputRow(
    { name: id, label, type: input.type ?? 'text', required },
    ({ errors, touched }) => !!touched[id] && errors[id],
    form
  );
}

/**
 * The personal details. Rows are kept as long as their field stays the same,
 * so taking an insurance only touches the address fields.
 */
export function mountBookingFields(
  container: HTMLElement,
  initial: BookingFieldsProps
): PlainView<BookingFieldsProps> {
  let props = initial;
  let rows = new Map<string, FieldView | null>();
  let destroyed = false;
  const countries: Countries = { list: [], loading: true };
  const section = el(
    'div',
    { class: 'form-section bup-16' },
    el('h2', {}, t('personal_details'))
  );
  container.replaceChildren(section);

  const render = (): void => {
    const { bookingFields, portalSite, form } = props;
    const next: typeof rows = new Map();
    visibleBookingFields(bookingFields, form.values.cancel_insurance).forEach(
      (input) => {
        const key = JSON.stringify(input);
        next.set(
          key,
          rows.has(key)
            ? (rows.get(key) as FieldView | null)
            : createFieldRow(input, portalSite, countries, () => props.form)
        );
      }
    );

    rows.forEach((row, key) => {
      if (!next.has(key)) row?.node.remove();
    });
    rows = next;

    // Only rows that are out of place are moved, as moving drops the focus.
    let previous = section.firstElementChild as Element;
    rows.forEach((row) => {
      if (!row) return;
      if (previous.nextElementSibling !== row.node) previous.after(row.node);
      previous = row.node;
      row.sync(form);
    });
  };
  render();

  const showCountries = (list: CountryEntry[]): void => {
    if (destroyed) return;
    countries.list = list;
    countries.loading = false;
    render();
  };
  loadCountries(window.__localeId__ || 'en').then(
    showCountries,
    // If the locale chunk fails to load, leave the list empty.
    () => showCountries([])
  );

  return {
    update(next) {
      // The rows show the portal's labels, so another portal needs new ones.
      if (next.portalSite !== props.portalSite) {
        rows.forEach((row) => row?.node.remove());
        rows = new Map();
      }
      props = next;
      render();
    },
    destroy() {
      destroyed = true;
      container.replaceChildren();
    }
  };
}
