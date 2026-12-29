import { mountDiscount } from '../discountView';
import {
  createViewHost,
  renderWithForm,
  type ViewHost
} from '../../../../__mocks__/viewHost';
import { fetchDiscountCode } from '../../../../_lib/discount_code';
import { BookingFormConfigurationType, HouseType } from '../../../../types';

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

let container: HTMLDivElement;
let host: ViewHost<Parameters<typeof mountDiscount>[1]>;

beforeEach(() => {
  (window as any).__localeId__ = 'en';
  container = document.createElement('div');
  document.body.appendChild(container);
  host = createViewHost(container, mountDiscount);
});

afterEach(() => {
  delete (window as any).__localeId__;
  host.unmount();
  container.remove();
});

function renderDiscount(
  housePatch: Partial<HouseType> = {},
  configPatch: Partial<BookingFormConfigurationType> = {},
  errors: Record<string, string | undefined> = {},
  { open = true, initialValues = baseValues } = {}
) {
  renderWithForm(host, { values: initialValues, errors }, (form) => ({
    house: { ...baseHouse, ...housePatch } as any,
    showDiscountCode: { ...baseConfig, ...configPatch }.show_discount_code,
    form,
    request: {
      apiUrl: 'https://api.bukazu.com/graphql',
      locale: 'nl' as const,
      portalCode: 'PORTAL1',
      objectCode: 'TEST',
      currency: 'GBP'
    }
  }));
  // The fields are folded away behind "Have a discount code?" by default.
  const toggle = container.querySelector('.bu-discount-toggle');
  if (open && toggle && toggle.getAttribute('aria-expanded') === 'false') {
    (toggle as HTMLElement).click();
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
    toggle.click();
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
    select.value = '20';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    reason.value = 'Regular guest';
    reason.dispatchEvent(new Event('input', { bubbles: true }));
    expect(select.value).toBe('20');
    expect(container.querySelector('#discount_reason')).toBe(reason);
    expect(document.activeElement).toBe(reason);
    expect(reason.value).toBe('Regular guest');
  });
});

describe('Discount – looking a code up', () => {
  it('passes the portal, the house and the currency on', () => {
    renderDiscount(
      {},
      { show_discount_code: true },
      {},
      { initialValues: { ...baseValues, discount_code: 'SUMMER' } }
    );
    container
      .querySelector('#discount_code')!
      .dispatchEvent(new FocusEvent('blur'));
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
