import type { BuDate, HouseType } from '../../../types';
import { isInt } from '../../../_lib/utils';
import { createBookingSession, type BookingSession } from './bookingSession';
import {
  calculatePersons,
  initializeBookingFields,
  matchCosts,
  setByString
} from './BookingHelpers';
import type {
  BookingFormErrors,
  BookingFormTouched,
  FormState
} from './formState';
import type { PossibleValues, SingleBookingFieldType } from './form_types';
import { validateForm } from './Validations';

/** What the form is about; it can change while the guest is filling it in. */
export interface FormSubject {
  /** The accommodation with the price of the chosen stay. */
  house: HouseType;
  bookingFields: SingleBookingFieldType[];
}

export interface FormStart extends FormSubject {
  arrivalDate: BuDate;
  departureDate: BuDate;
  /** The persons chosen on the calendar or the map. */
  persons: number;
}

export interface FormStore {
  /** What else has to outlive the view. */
  readonly session: BookingSession;
  /** The current state; a new object after every change. */
  getState: () => FormState;
  /**
   * Calls the listener after every change, until the result is called; also
   * when that happens while the listeners are being called.
   */
  subscribe: (listener: () => void) => () => void;
  setDates: (arrivalDate: BuDate, departureDate: BuDate) => void;
  /**
   * Takes another house or other fields, and checks the values again. An extra
   * that is no longer on offer would be booked without the guest seeing it, so
   * the choices are matched to what the new house offers.
   */
  setSubject: (subject: FormSubject) => void;
  /** Errors the API returned, by field; empty when there are none. */
  setServerErrors: (errors: BookingFormErrors) => void;
  /**
   * Shows the errors of every field that applies and returns those the guest
   * has to solve first. Errors from the API are left out: sending the form
   * again is the way to find out whether they are solved.
   */
  validate: () => Record<string, string>;
  /** For input that is kept outside the form values. */
  markEdited: () => void;
  /** Whether the guest entered something that leaving the form would lose. */
  isEdited: () => boolean;
}

const PARTY_FIELDS = ['adults', 'children', 'babies'];

function createInitialValues({
  house,
  bookingFields,
  arrivalDate,
  departureDate,
  persons
}: FormStart): PossibleValues {
  // The map offers more persons than a small pitch may hold; the form says so
  // below the stay details.
  const adults = Math.min(persons, house.persons);
  const values = {
    ...initializeBookingFields(bookingFields),
    arrivalDate,
    departureDate,
    is_option: 'false' as const,
    costs: matchCosts({}, house.booking_price!.optional_house_costs),
    adults,
    children: 0,
    babies: 0,
    persons: adults,
    discount: 0,
    country: 'nl',
    cancel_insurance: '0' as const,
    discount_code: '',
    extra_fields: {}
  };

  return { ...values, persons: calculatePersons(house, values) };
}

/** The choices that the house does not offer, set back to none. */
function withdrawnChoices(
  house: HouseType,
  { is_option, cancel_insurance, discount }: PossibleValues
): Partial<PossibleValues> {
  const discounts = (house.discounts || '').split(',').map((d) => d.trim());
  return {
    ...(is_option === 'true' && !house.allow_option && { is_option: 'false' }),
    ...(Number(cancel_insurance) > 0 &&
      !house.cancel_insurance && { cancel_insurance: '0' }),
    ...(Number(discount) > 0 &&
      !discounts.includes(String(discount)) && {
        discount: 0,
        discount_reason: ''
      })
  };
}

/** Every field that applies to these values, marked as touched. */
function touchedFields(
  bookingFields: SingleBookingFieldType[],
  values: PossibleValues
): BookingFormTouched {
  const names = bookingFields.map(({ id }) =>
    isInt(id) ? `extra_fields.booking_field_${id}` : id
  );
  if (Number(values.discount) > 0) names.push('discount_reason');
  if (values.cancel_insurance === '1' || values.cancel_insurance === '2') {
    names.push(
      'address',
      'house_number',
      'zipcode',
      'city',
      'extra_fields.date_of_birth'
    );
  }

  return names.reduce<BookingFormTouched>(
    (touched, name) => setByString(touched, name, true),
    { adults: true, children: true, babies: true, cancel_insurance: true }
  );
}

/** The state of the booking form, without a framework. */
export function createFormStore(start: FormStart): FormStore {
  const listeners = new Set<() => void>();
  let { house, bookingFields }: FormSubject = start;
  let values = createInitialValues(start);
  let touched: BookingFormTouched = {};
  let serverErrors: BookingFormErrors = {};
  let edited = false;

  const setFieldValue = (name: string, value: unknown): void => {
    edited = true;
    // An API error for this field is stale as soon as it is edited. The API
    // knows the portal's own fields by their id only.
    const errorKey = name.replace(/^extra_fields\.booking_field_/, '');
    if (serverErrors[errorKey] !== undefined) {
      serverErrors = { ...serverErrors, [errorKey]: undefined };
    }
    values = setByString(values, name, value);
    if (PARTY_FIELDS.includes(name)) {
      values = { ...values, persons: calculatePersons(house, values) };
    }
    publish();
  };

  const snapshot = (): FormState => ({
    values,
    errors: { ...serverErrors, ...validateForm(values, house, bookingFields) },
    touched,
    setFieldValue
  });
  let state = snapshot();

  function publish(): void {
    state = snapshot();
    [...listeners].forEach((listener) => {
      if (listeners.has(listener)) listener();
    });
  }

  return {
    session: createBookingSession(),
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setDates(arrivalDate, departureDate) {
      if (
        values.arrivalDate === arrivalDate &&
        values.departureDate === departureDate
      ) {
        return;
      }
      values = { ...values, arrivalDate, departureDate };
      publish();
    },
    setSubject(subject) {
      if (subject.house === house && subject.bookingFields === bookingFields) {
        return;
      }
      ({ house, bookingFields } = subject);
      // matchCosts returns the same object when nothing changed, so the price
      // is not fetched again.
      const costs = matchCosts(
        values.costs,
        house.booking_price!.optional_house_costs
      );
      // How many babies count is up to the house.
      const persons = calculatePersons(house, values);
      const withdrawn = withdrawnChoices(house, values);
      if (
        costs !== values.costs ||
        persons !== values.persons ||
        Object.keys(withdrawn).length > 0
      ) {
        values = { ...values, ...withdrawn, costs, persons };
      }
      publish();
    },
    setServerErrors(errors) {
      serverErrors = errors;
      publish();
    },
    validate() {
      touched = touchedFields(bookingFields, values);
      publish();
      return validateForm(values, house, bookingFields);
    },
    markEdited() {
      edited = true;
    },
    isEdited: () => edited
  };
}
