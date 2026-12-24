import { subYears, isAfter } from '../../../_lib/date_helper';
import { HouseType } from '../../../types';
import { PossibleValues } from './form_types';

export function createPersonsArray(persons: number): number[] {
  return Array.from({ length: persons + 1 }, (_, index) => index);
}

/** Older names a portal may use for the phone field; the API only knows `phone`. */
const PHONE_ALIASES = ['telephone', 'phonenumber'];

/** Gives the phone field the name that its label, errors and payload use. */
export function normalizeBookingField<T extends { id: string }>(field: T): T {
  return PHONE_ALIASES.includes(field.id) ? { ...field, id: 'phone' } : field;
}

export function initializeBookingFields(
  bookingFields: Array<{ id: string }>
): Record<string, string> {
  const initialFields: Record<string, string> = {};

  bookingFields.forEach((field) => {
    initialFields[field.id] = '';
  });

  return initialFields;
}

function getPathSegments(path: string): string[] {
  return path
    .replace(/\[(\w+)\]/g, '.$1')
    .replace(/^\./, '')
    .split('.');
}

export function byString(o: unknown, path: string): unknown {
  const segments = getPathSegments(path);
  let value = o;

  for (const segment of segments) {
    if (
      value !== null &&
      typeof value === 'object' &&
      segment in (value as Record<string, unknown>)
    ) {
      value = (value as Record<string, unknown>)[segment];
    } else {
      return undefined;
    }
  }

  return value;
}

export function setByString<T extends Record<string, unknown>>(
  source: T,
  path: string,
  value: unknown
): T {
  const segments = getPathSegments(path);
  const result: Record<string, unknown> = { ...source };
  let currentResult: Record<string, unknown> = result;
  let currentSource: unknown = source;

  segments.forEach((segment, index) => {
    const isLeaf = index === segments.length - 1;

    if (isLeaf) {
      currentResult[segment] = value;
      return;
    }

    const sourceBranch =
      currentSource !== null && typeof currentSource === 'object'
        ? (currentSource as Record<string, unknown>)[segment]
        : undefined;

    const nextBranch =
      sourceBranch !== null &&
      typeof sourceBranch === 'object' &&
      !Array.isArray(sourceBranch)
        ? { ...(sourceBranch as Record<string, unknown>) }
        : {};

    currentResult[segment] = nextBranch;
    currentResult = nextBranch;
    currentSource = sourceBranch;
  });

  return result as T;
}

export function calculatePersons(
  house: HouseType,
  values: Pick<PossibleValues, 'adults' | 'children' | 'babies'>
): number {
  let babies = Number(values.babies) - Number(house.babies_extra);

  if (babies < 0) {
    babies = 0;
  }

  return Number(values.children) + Number(values.adults) + babies;
}

/**
 * The group insurance is for more than 4 families or more than 9 travel
 * companions, so a party of fewer than 5 people can never qualify. Whether a
 * larger party does depends on its families, which the form does not know.
 */
export function canTakeGroupInsurance(
  values: Pick<PossibleValues, 'adults' | 'children' | 'babies'>
): boolean {
  return (
    Number(values.adults) + Number(values.children) + Number(values.babies) > 4
  );
}

export function validateAge(value: string): boolean {
  const dob = new Date(value);
  const minAge = subYears(new Date(), 18);

  if (isAfter(dob, minAge)) {
    return true;
  }

  return false;
}
