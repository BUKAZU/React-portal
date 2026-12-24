import {
  subYears,
  addYears,
  formatDateKey
} from '../../../../_lib/date_helper';
import {
  createPersonsArray,
  initializeBookingFields,
  normalizeBookingField,
  isBookableCost,
  matchCosts,
  byString,
  validateAge,
  setByString,
  calculatePersons
} from '../BookingHelpers';

describe('createPersonsArray', () => {
  it('should create an array from 0 to persons (inclusive)', () => {
    expect(createPersonsArray(3)).toStrictEqual([0, 1, 2, 3]);
  });

  it('should return [0] for 0 persons', () => {
    expect(createPersonsArray(0)).toStrictEqual([0]);
  });

  it('should create a correct array for a larger number', () => {
    const result = createPersonsArray(5);
    expect(result).toHaveLength(6);
    expect(result[0]).toBe(0);
    expect(result[5]).toBe(5);
  });
});

describe('normalizeBookingField', () => {
  it.each(['telephone', 'phonenumber'])('renames "%s" to "phone"', (id) => {
    expect(normalizeBookingField({ id, required: true })).toEqual({
      id: 'phone',
      required: true
    });
  });

  it.each(['phone', 'phone_mobile', 'email'])('leaves "%s" alone', (id) => {
    const field = { id };
    expect(normalizeBookingField(field)).toBe(field);
  });
});

describe('initializeBookingFields', () => {
  it('should create an object with empty string values for each field id', () => {
    const bookingFields = [
      { id: 'first_name' },
      { id: 'last_name' },
      { id: 'email' }
    ];
    const result = initializeBookingFields(bookingFields);
    expect(result).toEqual({
      first_name: '',
      last_name: '',
      email: ''
    });
  });

  it('should return an empty object for an empty array', () => {
    expect(initializeBookingFields([])).toEqual({});
  });

  it('should handle a single booking field', () => {
    const result = initializeBookingFields([{ id: 'phone' }]);
    expect(result).toEqual({ phone: '' });
  });
});

describe('byString', () => {
  it('should retrieve a top-level property', () => {
    const obj = { name: 'Alice' };
    expect(byString(obj, 'name')).toBe('Alice');
  });

  it('should retrieve a nested property using dot notation', () => {
    const obj = { user: { address: { city: 'Amsterdam' } } };
    expect(byString(obj, 'user.address.city')).toBe('Amsterdam');
  });

  it('should retrieve a property using bracket notation', () => {
    const obj = { items: ['a', 'b', 'c'] };
    expect(byString(obj, 'items[1]')).toBe('b');
  });

  it('should return undefined for a missing property', () => {
    const obj = { name: 'Alice' };
    expect(byString(obj, 'missing')).toBeUndefined();
  });

  it('should return undefined for a missing nested property', () => {
    const obj = { user: { name: 'Alice' } };
    expect(byString(obj, 'user.address.city')).toBeUndefined();
  });
});

describe('setByString', () => {
  it('should set a top-level property without mutating the source object', () => {
    const source = { first_name: '' };
    const result = setByString(source, 'first_name', 'Alice');

    expect(result).toEqual({ first_name: 'Alice' });
    expect(source).toEqual({ first_name: '' });
  });

  it('should set a nested property using dot notation', () => {
    const result = setByString(
      { extra_fields: {} },
      'extra_fields.date_of_birth',
      '2000-01-01'
    );

    expect(result).toEqual({
      extra_fields: { date_of_birth: '2000-01-01' }
    });
  });

  it('should create the branches that do not exist yet', () => {
    expect(setByString({}, 'a.b.c', 1)).toEqual({ a: { b: { c: 1 } } });
  });

  it('should replace a branch that is not an object', () => {
    expect(setByString({ touched: true, list: [1] }, 'list.first', 2)).toEqual({
      touched: true,
      list: { first: 2 }
    });
  });

  it('should set a nested property using bracket notation', () => {
    const result = setByString({ costs: {} }, 'costs[42]', '1');

    expect(result).toEqual({
      costs: { '42': '1' }
    });
  });
});

describe('calculatePersons', () => {
  const house = {
    babies_extra: 1
  } as any;

  it('should include adults, children and chargeable babies', () => {
    expect(
      calculatePersons(house, { adults: 2, children: 1, babies: 2 } as any)
    ).toBe(4);
  });

  it('should not allow babies_extra to reduce the total below zero babies', () => {
    expect(
      calculatePersons(house, { adults: 2, children: 1, babies: 0 } as any)
    ).toBe(3);
  });
});

describe('validateAge', () => {
  it('should return true for someone under 18 years old', () => {
    const tenYearsAgo = formatDateKey(subYears(new Date(), 10));
    expect(validateAge(tenYearsAgo)).toBe(true);
  });

  it('should return false for someone exactly 18 years old', () => {
    const eighteenYearsAgo = formatDateKey(subYears(new Date(), 18));
    expect(validateAge(eighteenYearsAgo)).toBe(false);
  });

  it('should return false for someone over 18 years old', () => {
    const twentyYearsAgo = formatDateKey(subYears(new Date(), 20));
    expect(validateAge(twentyYearsAgo)).toBe(false);
  });

  it('should return true for a date in the future (not yet born / very young)', () => {
    const futureDate = formatDateKey(addYears(new Date(), 1));
    expect(validateAge(futureDate)).toBe(true);
  });
});

describe('isBookableCost', () => {
  it.each([
    ['once', 1, true],
    ['once', 0, false],
    ['none', 1, false],
    ['total', 1, false]
  ])('method "%s" with %i available: %s', (method, max_available, expected) => {
    expect(isBookableCost({ method, max_available })).toBe(expected);
  });
});

describe('matchCosts', () => {
  const cost = (id: string, max_available = 5, method = 'once') => ({
    id,
    method,
    max_available
  });

  it('starts every extra at 0', () => {
    expect(matchCosts({}, [cost('1'), cost('2')])).toEqual({ 1: '0', 2: '0' });
  });

  it('drops extras that are gone and keeps the other choices', () => {
    expect(matchCosts({ 1: '2', 2: '3' }, [cost('2'), cost('3')])).toEqual({
      2: '3',
      3: '0'
    });
  });

  it('lowers a quantity to what is available', () => {
    expect(matchCosts({ 1: '4' }, [cost('1', 2)])).toEqual({ 1: '2' });
  });

  it('resets an extra the guest can no longer change', () => {
    expect(matchCosts({ 1: '1' }, [cost('1', 5, 'none')])).toEqual({ 1: '0' });
  });

  it('returns the same object when nothing changes', () => {
    const chosen = { 1: '2' };
    expect(matchCosts(chosen, [cost('1')])).toBe(chosen);
  });
});
