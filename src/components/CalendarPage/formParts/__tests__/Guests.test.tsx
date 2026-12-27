import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { mountGuests } from '../guestsView';
import PlainViewHost from '../../../PlainViewHost';
import type { FormState } from '../formState';
import type { PossibleValues } from '../form_types';
import { BookingFormConfigurationType, HouseType } from '../../../../types';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const baseHouse: HouseType = {
  id: 1,
  code: 'TEST',
  name: 'Test House',
  house_type: 'house',
  persons: 4,
  max_nights: 14,
  babies_extra: 0,
  allow_option: false,
  cancel_insurance: false,
  discounts: '',
  discounts_info: '',
  image_url: null,
  damage_insurance: false,
  damage_insurance_required: false,
  travel_insurance: false,
  last_minute_days: 0,
  rental_terms: null
} as any;

const emptyForm: FormState = {
  values: { adults: 0, children: 0, babies: 0 } as unknown as PossibleValues,
  errors: {},
  touched: {},
  setFieldValue: () => undefined
};

const baseConfig: BookingFormConfigurationType = {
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

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  (window as any).__localeId__ = 'en';
  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => {
    root = createRoot(container);
  });
});

afterEach(() => {
  delete (window as any).__localeId__;
  act(() => {
    root.unmount();
  });
  container.remove();
});

function renderGuests(configPatch: Partial<BookingFormConfigurationType> = {}) {
  const config = { ...baseConfig, ...configPatch };
  act(() => {
    root.render(
      <PlainViewHost
        mount={mountGuests}
        props={{ configuration: config, house: baseHouse, form: emptyForm }}
      />
    );
  });
}

describe('Guests', () => {
  it('always renders the adults select', () => {
    renderGuests();
    expect(
      container.querySelector('#bukazu_form_adults select')
    ).not.toBeNull();
  });

  it('renders children select when childrenAllowed is true', () => {
    renderGuests({ children_allowed: true });
    expect(
      container.querySelector('#bukazu_form_children select')
    ).not.toBeNull();
  });

  it('does not render children select when childrenAllowed is false', () => {
    renderGuests({ children_allowed: false });
    expect(container.querySelector('#bukazu_form_children select')).toBeNull();
  });

  it('renders babies select when babiesAllowed is true', () => {
    renderGuests({ babies_allowed: true });
    expect(
      container.querySelector('#bukazu_form_babies select')
    ).not.toBeNull();
  });

  it('does not render babies select when babiesAllowed is false', () => {
    renderGuests({ babies_allowed: false });
    expect(container.querySelector('#bukazu_form_babies select')).toBeNull();
  });

  it('explains the ages and offers one child fewer than there are places', () => {
    renderGuests();
    expect(
      Array.from(
        container.querySelectorAll('.age-description'),
        (node) => node.textContent
      )
    ).toEqual([
      expect.stringContaining('18'),
      expect.stringMatching(/3.*17/),
      expect.stringContaining('2')
    ]);
    const counts = Array.from(
      container.querySelectorAll('select'),
      (select) => select.options.length
    );
    expect(counts).toEqual([5, 4, 4]);
  });

  it('reports a choice to the form', () => {
    const setFieldValue = jest.fn();
    act(() => {
      root.render(
        <PlainViewHost
          mount={mountGuests}
          props={{
            configuration: baseConfig,
            house: baseHouse,
            form: {
              values: {
                adults: 2,
                children: 0,
                babies: 0
              } as unknown as PossibleValues,
              errors: {},
              touched: {},
              setFieldValue
            }
          }}
        />
      );
    });
    const adults = container.querySelector<HTMLSelectElement>('#adults')!;
    expect(adults.value).toBe('2');
    adults.value = '3';
    adults.dispatchEvent(new Event('change', { bubbles: true }));
    expect(setFieldValue).toHaveBeenCalledWith('adults', '3');
  });
});
