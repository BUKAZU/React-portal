import React, { useState } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import Discount from '../discount';
import { AppContext } from '../../../AppContext';
import { CurrencyContext } from '../../../CurrencyContext';
import { fetchDiscountCode } from '../../../../_lib/discount_code';
import { BookingFormContext } from '../../BookingFormContext';
import { setByString } from '../BookingHelpers';
import { BookingFormConfigurationType } from '../../../../types';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('../../../../_lib/discount_code', () => ({
  ...jest.requireActual('../../../../_lib/discount_code'),
  fetchDiscountCode: jest.fn(() => new Promise(() => undefined))
}));

const baseHouse = {
  id: 1,
  code: 'TEST',
  name: 'Test House',
  house_type: 'house',
  persons: 4,
  bedrooms: 2,
  bathrooms: 1,
  minimum_week_price: 500,
  max_nights: 14,
  babies_extra: 0,
  city: 'Amsterdam',
  province: 'NH',
  country_name: 'Netherlands',
  description: ''
};

const baseConfig: BookingFormConfigurationType = {
  adults_from_age: 18,
  babies_allowed: false,
  babies_till_age: 2,
  children_allowed: false,
  children_from_age: 3,
  children_till_age: 17,
  language_selector_visible: false,
  redirect_urls: { nl: '', en: '', de: '', fr: '', es: '', it: '' },
  show_discount_code: false,
  show_months_amount: 2,
  show_months_in_a_row_amount: 2
};

const baseValues = {
  arrivalDate: {} as any,
  departureDate: {} as any,
  is_option: 'false' as const,
  costs: {},
  adults: 2,
  children: 0,
  babies: 0,
  persons: 2,
  discount: 0,
  country: 'nl',
  cancel_insurance: '0' as const,
  discount_code: '',
  extra_fields: {}
};

function DiscountHarness({
  house,
  bookingFormConfiguration,
  errors,
  initialValues = baseValues
}: {
  house: typeof baseHouse;
  bookingFormConfiguration: BookingFormConfigurationType;
  errors: Record<string, string | undefined>;
  initialValues?: typeof baseValues;
}) {
  const [values, setValues] = useState(initialValues);
  const [touched, setTouched] = useState({});

  return (
    <BookingFormContext.Provider
      value={{
        values,
        errors,
        touched,
        isSubmitting: false,
        setFieldValue: (name, value) => {
          setValues((currentValues) => setByString(currentValues, name, value));
        },
        setFieldTouched: (name, value = true) => {
          setTouched((currentTouched) =>
            setByString(currentTouched, name, value)
          );
        }
      }}
    >
      <Discount
        errors={errors}
        house={house as any}
        bookingFormConfiguration={bookingFormConfiguration}
        values={values as any}
      />
    </BookingFormContext.Provider>
  );
}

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

function renderDiscount(
  housePatch: Partial<typeof baseHouse> = {},
  configPatch: Partial<BookingFormConfigurationType> = {},
  errors: Record<string, string | undefined> = {},
  { open = true, initialValues = baseValues } = {}
) {
  const house = { ...baseHouse, ...housePatch };
  const bookingFormConfiguration = { ...baseConfig, ...configPatch };
  act(() => {
    root.render(
      <DiscountHarness
        house={house}
        bookingFormConfiguration={bookingFormConfiguration}
        errors={errors}
        initialValues={initialValues}
      />
    );
  });
  // The fields are folded away behind "Have a discount code?" by default.
  const toggle = container.querySelector('.bu-discount-toggle');
  if (open && toggle && toggle.getAttribute('aria-expanded') === 'false') {
    act(() => {
      (toggle as HTMLElement).click();
    });
  }
}

describe('Discount – folded by default', () => {
  it('shows only the heading and the "Have a discount code?" link', () => {
    renderDiscount({ discounts: '10,20' }, {}, {}, { open: false });
    const toggle = container.querySelector('.bu-discount-toggle');
    expect(toggle?.textContent).toBe('Have a discount code?');
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelector('select')).toBeNull();
    expect(container.querySelector('h2')?.textContent).toBe('Discount');
  });

  it('opens and folds again from the link', () => {
    renderDiscount({ discounts: '10,20' });
    const toggle = container.querySelector(
      '.bu-discount-toggle'
    ) as HTMLElement;
    expect(toggle.textContent).toBe('Hide');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(container.querySelector('select')).not.toBeNull();
    act(() => {
      toggle.click();
    });
    expect(container.querySelector('select')).toBeNull();
  });

  it('starts open when a discount is already chosen', () => {
    renderDiscount(
      { discounts: '10,20' },
      {},
      {},
      {
        open: false,
        initialValues: { ...baseValues, discount: 10 }
      }
    );
    expect(container.querySelector('select')).not.toBeNull();
  });

  it('starts open when a discount code is already entered', () => {
    renderDiscount(
      { discounts: undefined },
      { show_discount_code: true },
      {},
      {
        open: false,
        initialValues: { ...baseValues, discount_code: 'SUMMER' }
      }
    );
    expect(
      container.querySelector('input[name="discount_code"]')
    ).not.toBeNull();
  });
});

describe('Discount – renders nothing', () => {
  it('returns null when house has no discounts and showDiscountCode is false', () => {
    renderDiscount({ discounts: undefined });
    expect(container.querySelector('.form-section')).toBeNull();
  });

  it('returns null when discounts is "0" and showDiscountCode is false', () => {
    renderDiscount({ discounts: '0' });
    expect(container.querySelector('.form-section')).toBeNull();
  });
});

describe('Discount – discount select branch', () => {
  it('renders the form-section container when house has discounts', () => {
    renderDiscount({ discounts: '10,20' });
    expect(container.querySelector('.form-section')).not.toBeNull();
  });

  it('renders a select element with one <option> per discount value and one for none', () => {
    renderDiscount({ discounts: '10,20,30' });
    const options = container.querySelectorAll('select option');
    expect(options).toHaveLength(4);
  });

  it('renders the correct option text including the % sign', () => {
    renderDiscount({ discounts: '15' });
    const options = container.querySelectorAll('select option');
    expect(Array.from(options, (option) => option.textContent)).toEqual([
      '0%',
      '15%'
    ]);
  });

  it('renders a discount_reason input', () => {
    renderDiscount({ discounts: '10' });
    const input = container.querySelector('input[name="discount_reason"]');
    expect(input).not.toBeNull();
  });

  it('shows the discount_reason error message when an error is present', () => {
    renderDiscount(
      { discounts: '10' },
      {},
      {
        discount_reason: 'Reason is required.'
      }
    );
    const errorDiv = container.querySelector('.error-message');
    expect(errorDiv).not.toBeNull();
    expect(errorDiv?.textContent).toBe('Reason is required.');
  });

  it('does not show a discount_reason error when there is no error', () => {
    renderDiscount({ discounts: '10' });
    expect(container.querySelector('.error-message')).toBeNull();
  });

  it('renders discounts_info text when provided', () => {
    renderDiscount({ discounts: '10', discounts_info: 'Special rates apply.' });
    expect(container.textContent).toContain('Special rates apply.');
  });
});

describe('Discount – DiscountCode branch', () => {
  it('renders the discount code input when showDiscountCode is true', () => {
    renderDiscount({ discounts: undefined }, { show_discount_code: true });
    expect(
      container.querySelector('input[name="discount_code"]')
    ).not.toBeNull();
  });

  it('renders both discount select and DiscountCode when both conditions are met', () => {
    renderDiscount({ discounts: '10' }, { show_discount_code: true });
    expect(container.querySelector('select')).not.toBeNull();
    expect(
      container.querySelector('input[name="discount_code"]')
    ).not.toBeNull();
  });
});

describe('Discount – editing', () => {
  it('keeps the reason input in place while the form changes', () => {
    renderDiscount({ discounts: '0,10,20' });
    const select = container.querySelector<HTMLSelectElement>('#discount')!;
    const reason =
      container.querySelector<HTMLInputElement>('#discount_reason')!;
    reason.focus();
    act(() => {
      select.value = '20';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    act(() => {
      reason.value = 'Regular guest';
      reason.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(select.value).toBe('20');
    expect(container.querySelector('#discount_reason')).toBe(reason);
    expect(document.activeElement).toBe(reason);
    expect(reason.value).toBe('Regular guest');
  });
});

describe('Discount – looking a code up', () => {
  it('passes the portal, the house and the currency on', () => {
    act(() => {
      root.render(
        <AppContext.Provider
          value={{
            apiUrl: 'https://api.bukazu.com/graphql',
            locale: 'nl',
            portalCode: 'PORTAL1',
            objectCode: 'OTHER'
          }}
        >
          <CurrencyContext.Provider
            value={{
              currency: 'GBP',
              setCurrency: () => undefined,
              allowed: ['EUR', 'GBP'],
              multiCurrency: true
            }}
          >
            <DiscountHarness
              house={baseHouse}
              bookingFormConfiguration={{
                ...baseConfig,
                show_discount_code: true
              }}
              errors={{}}
              initialValues={{ ...baseValues, discount_code: 'SUMMER' }}
            />
          </CurrencyContext.Provider>
        </AppContext.Provider>
      );
    });
    act(() => {
      container
        .querySelector('#discount_code')!
        .dispatchEvent(new FocusEvent('blur'));
    });
    expect(fetchDiscountCode).toHaveBeenCalledWith({
      apiUrl: 'https://api.bukazu.com/graphql',
      locale: 'nl',
      portalCode: 'PORTAL1',
      objectCode: 'TEST',
      currency: 'GBP',
      code: 'SUMMER'
    });
  });
});
