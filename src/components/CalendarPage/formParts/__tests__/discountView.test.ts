import { fetchDiscountCode } from '../../../../_lib/discount_code';
import { mountDiscount, type DiscountProps } from '../discountView';
import type { FormState } from '../formState';

jest.mock('../../../../_lib/discount_code', () => ({
  ...jest.requireActual('../../../../_lib/discount_code'),
  fetchDiscountCode: jest.fn(() => new Promise(() => undefined))
}));

const request = {
  apiUrl: 'https://api.bukazu.com/graphql',
  locale: 'nl' as const,
  portalCode: 'PORTAL1',
  objectCode: 'HOUSE1',
  currency: 'EUR'
};

function form(
  values: Record<string, unknown> = {},
  patch: Partial<FormState> = {}
): FormState {
  return {
    values: {
      discount: 0,
      discount_code: '',
      ...values
    } as unknown as FormState['values'],
    errors: {},
    touched: {},
    setFieldValue: jest.fn(),
    ...patch
  };
}

function mount(patch: Partial<DiscountProps> = {}) {
  const container = document.createElement('div');
  const props: DiscountProps = {
    house: { discounts: '0,10', discounts_info: 'Ask us' },
    showDiscountCode: true,
    request,
    form: form(),
    ...patch
  };
  const view = mountDiscount(container, props);
  const toggle = () =>
    container.querySelector<HTMLButtonElement>('.bu-discount-toggle')!;
  return { container, props, view, toggle };
}

beforeEach(() => {
  window.__localeId__ = 'en';
  jest.clearAllMocks();
});

describe('mountDiscount', () => {
  it('is empty without discounts or codes', () => {
    const { container } = mount({
      house: { discounts: '0', discounts_info: null },
      showDiscountCode: false
    });
    expect(container.childNodes).toHaveLength(0);
  });

  it.each([
    ['10,20', ['0', '10', '20']],
    ['10, 20', ['0', '10', '20']],
    ['0,10', ['0', '10']],
    ['20,0', ['20', '0']]
  ])('offers no discount and shows it at first for "%s"', (discounts, all) => {
    const { container, toggle } = mount({
      house: { discounts, discounts_info: null }
    });
    toggle().click();
    const select = container.querySelector('select')!;
    expect(Array.from(select.options, ({ value }) => value)).toEqual(all);
    expect(select.value).toBe('0');
  });

  it('keeps the fields while it is folded', () => {
    const { container, toggle } = mount();
    expect(container.querySelector('select')).toBeNull();
    toggle().click();
    const select = container.querySelector('select');
    expect(select).not.toBeNull();
    toggle().click();
    expect(container.querySelector('select')).toBeNull();
    toggle().click();
    expect(container.querySelector('select')).toBe(select);
  });

  it('stays open when the house changes', () => {
    const { container, props, view } = mount({ form: form({ discount: 10 }) });
    view.update({
      ...props,
      house: { discounts: '0,10,20', discounts_info: null }
    });
    expect(container.querySelectorAll('option')).toHaveLength(3);
    expect(container.querySelector('select')?.value).toBe('10');
    expect(container.querySelector('.bu-discount-info')).toBeNull();
  });

  it('shows the error of the reason', () => {
    const { container } = mount({
      form: form({ discount: 10 }, { errors: { discount_reason: 'required' } })
    });
    expect(container.querySelector('.error-message')?.textContent).toBe(
      'required'
    );
  });

  it('looks a code up with the latest request', () => {
    const { container, props, view, toggle } = mount();
    toggle().click();
    view.update({ ...props, request: { ...request, currency: 'GBP' } });
    const input = container.querySelector<HTMLInputElement>('#discount_code')!;
    input.value = 'SUMMER';
    input.dispatchEvent(new FocusEvent('blur'));
    expect(fetchDiscountCode).toHaveBeenCalledWith({
      ...request,
      currency: 'GBP',
      code: 'SUMMER'
    });
  });
});
