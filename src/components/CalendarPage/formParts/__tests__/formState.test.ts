import { readField } from '../formState';
import type { PossibleValues } from '../form_types';

const values = {
  adults: 2,
  costs: { 3: '1' },
  extra_fields: {}
} as unknown as PossibleValues;

describe('readField', () => {
  it('reads plain and nested values', () => {
    const form = { values, errors: {}, touched: {} };
    expect(readField(form, 'adults')).toEqual({
      value: 2,
      error: undefined,
      touched: false
    });
    expect(readField(form, 'costs[3]').value).toBe('1');
  });

  it('gives an empty string for a missing value', () => {
    const form = { values, errors: {}, touched: {} };
    expect(readField(form, 'extra_fields.date_of_birth').value).toBe('');
  });

  it('finds errors and touched flags under the literal name', () => {
    const name = 'extra_fields.date_of_birth';
    const form = {
      values,
      errors: { [name]: 'too young' },
      touched: { [name]: true }
    };
    expect(readField(form, name)).toEqual({
      value: '',
      error: 'too young',
      touched: true
    });
  });

  it('finds touched flags under the path', () => {
    const form = {
      values,
      errors: {},
      touched: { extra_fields: { date_of_birth: true } }
    };
    expect(readField(form, 'extra_fields.date_of_birth').touched).toBe(true);
    // A branch is not a flag of its own.
    expect(readField(form, 'extra_fields').touched).toBe(false);
  });
});
