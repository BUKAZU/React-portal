import type { BookingFormConfigurationType } from '../../../../types';
import type { FormState } from '../formState';
import { mountGuests, type GuestsProps } from '../guestsView';

const configuration: BookingFormConfigurationType = {
  adults_from_age: 18,
  babies_allowed: true,
  babies_till_age: 2,
  children_allowed: true,
  children_from_age: 3,
  children_till_age: 17,
  language_selector_visible: false,
  redirect_urls: { nl: '', en: '', de: '', fr: '', es: '', it: '' },
  show_discount_code: false,
  show_months_amount: 2,
  show_months_in_a_row_amount: 2
};

const form = (adults: number, setFieldValue = jest.fn()): FormState => ({
  values: { adults, children: 1, babies: 0 } as unknown as FormState['values'],
  errors: {},
  touched: {},
  setFieldValue
});

function mount(patch: Partial<GuestsProps> = {}) {
  const container = document.createElement('div');
  const props = {
    house: { persons: 4 },
    configuration,
    form: form(2),
    ...patch
  };
  const view = mountGuests(container, props);
  const selects = () => Array.from(container.querySelectorAll('select'));
  return { container, props, view, selects };
}

beforeEach(() => {
  window.__localeId__ = 'en';
});

describe('mountGuests', () => {
  it('shows the guests of the form and reports a change', () => {
    const setFieldValue = jest.fn();
    const { selects } = mount({ form: form(2, setFieldValue) });
    expect(selects().map(({ name, value }) => [name, value])).toEqual([
      ['adults', '2'],
      ['children', '1'],
      ['babies', '0']
    ]);
    const [adults] = selects();
    adults.value = '3';
    adults.dispatchEvent(new Event('change'));
    expect(setFieldValue).toHaveBeenCalledWith('adults', '3');
  });

  it('only asks for the guests that are allowed', () => {
    const { selects } = mount({
      configuration: {
        ...configuration,
        children_allowed: false,
        babies_allowed: false
      }
    });
    expect(selects().map(({ name }) => name)).toEqual(['adults']);
  });

  it('updates in place and builds again for another house size', () => {
    const { props, view, selects } = mount();
    const [adults] = selects();
    view.update({ ...props, form: form(4) });
    expect(selects()[0]).toBe(adults);
    expect(adults.value).toBe('4');

    view.update({ ...props, house: { persons: 6 } });
    expect(selects().map(({ options }) => options.length)).toEqual([7, 6, 6]);
  });
});
