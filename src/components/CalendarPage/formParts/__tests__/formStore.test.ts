import type { BuDate, HouseType } from '../../../../types';
import type { SingleBookingFieldType } from '../form_types';
import { createFormStore, type FormStart } from '../formStore';

const day = (date: string): BuDate => ({ date }) as BuDate;
const extra = (id: string, max_available = 5) => ({
  id,
  method: 'once',
  max_available
});
const houseWith = (
  costs: unknown[] = [],
  patch: Partial<HouseType> = {}
): HouseType =>
  ({
    persons: 6,
    babies_extra: 1,
    booking_price: { optional_house_costs: costs },
    ...patch
  }) as unknown as HouseType;
const field = (id: string, required = true): SingleBookingFieldType => ({
  id,
  label: id,
  type: 'text',
  required
});

const arrivalDate = day('2027-07-01');
const departureDate = day('2027-07-08');

const create = (patch: Partial<FormStart> = {}) =>
  createFormStore({
    house: houseWith(),
    bookingFields: [],
    arrivalDate,
    departureDate,
    persons: 2,
    ...patch
  });

beforeEach(() => {
  window.__localeId__ = 'en';
});

afterEach(() => {
  delete window.__localeId__;
});

describe('createFormStore', () => {
  it('starts with the stay, empty fields and no extras', () => {
    const store = create({
      house: houseWith([extra('7')]),
      bookingFields: [field('email', false)]
    });

    expect(store.getState()).toMatchObject({
      values: {
        arrivalDate,
        departureDate,
        adults: 2,
        persons: 2,
        costs: { 7: '0' },
        email: ''
      },
      errors: {},
      touched: {}
    });
    expect(store.isEdited()).toBe(false);
  });

  it('starts with as many persons as fit', () => {
    const { values } = create({ persons: 9 }).getState();

    expect(values).toMatchObject({ adults: 6, persons: 6 });
  });

  it('gives a new state and calls the listeners after a change', () => {
    const store = create({ bookingFields: [field('email')] });
    const before = store.getState();
    const listener = jest.fn();
    const unsubscribe = store.subscribe(listener);
    expect(before.errors.email).toBeDefined();

    before.setFieldValue('email', 'guest@example.com');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getState()).not.toBe(before);
    expect(store.getState().values.email).toBe('guest@example.com');
    expect(store.getState().errors.email).toBeUndefined();
    expect(before.values.email).toBe('');
    expect(store.isEdited()).toBe(true);

    unsubscribe();
    before.setFieldValue('email', '');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('does not call a listener that was removed by an earlier one', () => {
    const store = create();
    const removed = jest.fn();
    let unsubscribe = (): void => undefined;
    store.subscribe(() => unsubscribe());
    unsubscribe = store.subscribe(removed);

    store.getState().setFieldValue('children', '2');
    expect(removed).not.toHaveBeenCalled();
  });

  it('counts the party again when one of its fields changes', () => {
    const store = create();
    const { setFieldValue } = store.getState();
    setFieldValue('children', '2');
    setFieldValue('babies', '2');

    // One baby does not count (babies_extra).
    expect(store.getState().values.persons).toBe(5);
  });

  it('takes new dates and ignores the ones it has', () => {
    const store = create();
    const listener = jest.fn();
    store.subscribe(listener);

    store.setDates(arrivalDate, departureDate);
    expect(listener).not.toHaveBeenCalled();

    const later = day('2027-07-10');
    store.setDates(arrivalDate, later);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getState().values.departureDate).toBe(later);
    expect(store.isEdited()).toBe(false);
  });

  it('ignores the house and fields it has', () => {
    const house = houseWith([extra('7')]);
    const bookingFields = [field('email')];
    const store = create({ house, bookingFields });
    const { values } = store.getState();
    const listener = jest.fn();
    store.subscribe(listener);

    store.setSubject({ house, bookingFields });
    expect(listener).not.toHaveBeenCalled();

    // Other fields are checked, but the values stay what they are.
    store.setSubject({ house, bookingFields: [] });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getState().errors).toEqual({});
    expect(store.getState().values).toBe(values);
  });

  it('matches the extras and checks the values for another house', () => {
    const store = create({ house: houseWith([extra('7'), extra('8')]) });
    store.getState().setFieldValue('costs[7]', '2');
    store.getState().setFieldValue('costs[8]', '4');

    store.setSubject({
      house: houseWith([extra('8', 3)], { persons: 1 }),
      bookingFields: [field('email')]
    });
    const { values, errors } = store.getState();
    expect(values.costs).toEqual({ 8: '3' });
    expect(Object.keys(errors)).toEqual(['email', 'max_persons']);

    // The price is only fetched again when the extras really changed.
    store.setSubject({ house: houseWith([extra('8', 3)]), bookingFields: [] });
    expect(store.getState().values.costs).toBe(values.costs);
    expect(store.getState().errors).toEqual({});
  });

  it('drops choices that another house does not offer', () => {
    const offer = {
      allow_option: true,
      cancel_insurance: true,
      discounts: '5, 10'
    } as unknown as Partial<HouseType>;
    const store = create({ house: houseWith([], offer) });
    const { setFieldValue } = store.getState();
    setFieldValue('is_option', 'true');
    setFieldValue('cancel_insurance', '1');
    setFieldValue('discount', '10');
    setFieldValue('discount_reason', 'Regular');
    const chosen = store.getState().values;

    store.setSubject({ house: houseWith([], offer), bookingFields: [] });
    expect(store.getState().values).toBe(chosen);

    store.setSubject({
      house: houseWith([], { ...offer, discounts: '5' }),
      bookingFields: []
    });
    expect(store.getState().values).toMatchObject({
      is_option: 'true',
      cancel_insurance: '1',
      discount: 0,
      discount_reason: ''
    });

    store.setSubject({ house: houseWith(), bookingFields: [] });
    expect(store.getState().values).toMatchObject({
      is_option: 'false',
      cancel_insurance: '0'
    });
  });

  it('keeps an API error until its field is edited', () => {
    const store = create();
    store.setServerErrors({ phone: 'invalid', email: 'invalid' });
    store.getState().setFieldValue('phone', '0612345678');

    expect(store.getState().errors.phone).toBeUndefined();
    expect(store.getState().errors.email).toBe('invalid');
  });

  it('clears an API error on a field of the portal itself', () => {
    const store = create();
    store.setServerErrors({ '42': 'invalid', '43': 'invalid' });
    store.getState().setFieldValue('extra_fields.booking_field_42', 'better');

    expect(store.getState().errors).toEqual({ '43': 'invalid' });
  });

  it('counts the party again for another house', () => {
    const store = create();
    store.getState().setFieldValue('babies', '1');
    expect(store.getState().values.persons).toBe(2);

    store.setSubject({
      house: houseWith([], { babies_extra: 0 }),
      bookingFields: []
    });
    expect(store.getState().values.persons).toBe(3);
  });

  it('lets the guest send the form again after an API error', () => {
    const store = create();
    store.setServerErrors({ email: 'invalid' });

    expect(store.validate()).toEqual({});
  });

  it('shows the errors of the fields that apply', () => {
    const store = create({ bookingFields: [field('email'), field('42')] });
    expect(Object.keys(store.validate()).sort()).toEqual(['42', 'email']);
    expect(store.getState().touched).toEqual({
      adults: true,
      children: true,
      babies: true,
      cancel_insurance: true,
      email: true,
      extra_fields: { booking_field_42: true }
    });
  });

  it.each(['1', '2'])(
    'shows the errors of the discount and insurance %s',
    (insurance) => {
      const store = create();
      const { setFieldValue } = store.getState();
      setFieldValue('discount', '10');
      setFieldValue('cancel_insurance', insurance);
      store.validate();

      expect(store.getState().touched).toMatchObject({
        discount_reason: true,
        address: true,
        house_number: true,
        zipcode: true,
        city: true,
        extra_fields: { date_of_birth: true }
      });
    }
  );

  it('remembers input that is kept elsewhere', () => {
    const store = create();
    store.markEdited();

    expect(store.isEdited()).toBe(true);
  });
});
