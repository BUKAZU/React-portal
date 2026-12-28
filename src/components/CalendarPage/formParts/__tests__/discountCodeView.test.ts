import {
  DiscountCodeError,
  fetchDiscountCode
} from '../../../../_lib/discount_code';
import { createDiscountCodeField } from '../discountCodeView';
import type { FormState } from '../formState';

jest.mock('../../../../_lib/discount_code', () => {
  const actual = jest.requireActual('../../../../_lib/discount_code');
  return { ...actual, fetchDiscountCode: jest.fn() };
});

const mockFetch = fetchDiscountCode as jest.MockedFunction<
  typeof fetchDiscountCode
>;

let container: HTMLDivElement;

beforeEach(() => {
  window.__localeId__ = 'en';
  container = document.body.appendChild(document.createElement('div'));
  jest.clearAllMocks();
});

afterEach(() => container.remove());

/** The field on a form that keeps the code. */
function renderDiscountCode(entered = '') {
  const form = (code: string): FormState => ({
    values: { discount_code: code } as unknown as FormState['values'],
    errors: {},
    touched: {},
    setFieldValue: (_name, value) => {
      state = form(String(value));
      field.sync(state);
    }
  });
  let state = form(entered);
  const field = createDiscountCodeField(
    () => state,
    () => ({
      apiUrl: 'https://api.bukazu.com/graphql',
      locale: 'nl',
      portalCode: 'PORTAL1',
      objectCode: 'HOUSE1'
    })
  );
  field.sync(state);
  container.append(field.node);
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

function typeCode(code: string) {
  const input = container.querySelector('input') as HTMLInputElement;
  input.value = code;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return input;
}

/** Type a code into the input and blur it, which is what triggers the lookup. */
async function enterCode(code: string) {
  typeCode(code).dispatchEvent(new FocusEvent('blur'));
  await settle();
}

describe('createDiscountCodeField – basic rendering', () => {
  it('renders the "Discount code" label', () => {
    renderDiscountCode();
    const label = container.querySelector('label[for="discount_code"]');
    expect(label?.textContent).toBe('Discount code');
  });

  it('renders a text input for the discount code', () => {
    renderDiscountCode();
    expect(container.querySelector('input')).not.toBeNull();
  });

  it('renders inside a form-row inline container', () => {
    renderDiscountCode();
    expect(container.querySelector('.form-row.inline')).not.toBeNull();
  });

  it('shows no result or message before a code is entered', () => {
    renderDiscountCode();
    expect(container.querySelectorAll('.bu_discount_code')).toHaveLength(0);
  });
});

describe('createDiscountCodeField – looking a code up', () => {
  it('looks the code up on blur, with the portal, accommodation and locale', async () => {
    mockFetch.mockResolvedValue({
      name: 'SUMMER20',
      use_price: false,
      percentage: 20,
      price: null,
      currency: 'EUR'
    });
    renderDiscountCode();

    await enterCode('SUMMER20');

    expect(mockFetch).toHaveBeenCalledWith({
      apiUrl: 'https://api.bukazu.com/graphql',
      locale: 'nl',
      portalCode: 'PORTAL1',
      objectCode: 'HOUSE1',
      code: 'SUMMER20'
    });
  });

  it('does not look anything up while typing', async () => {
    renderDiscountCode();
    typeCode('SUMM');
    await settle();

    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('does not look up an empty code', async () => {
    renderDiscountCode();

    await enterCode('   ');

    expect(mockFetch).not.toHaveBeenCalled();
    expect(container.querySelectorAll('.bu_discount_code')).toHaveLength(0);
  });

  it('shows the loading text while the lookup is in flight', async () => {
    let resolveLookup: (value: any) => void = () => undefined;
    mockFetch.mockReturnValue(
      new Promise((resolve) => {
        resolveLookup = resolve;
      })
    );
    renderDiscountCode();

    await enterCode('SUMMER20');
    expect(container.querySelector('.bu_discount_code')?.textContent).toBe(
      'Loading...'
    );

    resolveLookup({
      name: 'SUMMER20',
      use_price: false,
      percentage: 20,
      price: null,
      currency: 'EUR'
    });
    await settle();
    expect(container.textContent).toContain('SUMMER20');
  });
});

describe('createDiscountCodeField – success state', () => {
  it('shows the discount name and percentage when use_price is false', async () => {
    mockFetch.mockResolvedValue({
      name: 'SAVE20',
      use_price: false,
      percentage: 20,
      price: null,
      currency: 'EUR'
    });
    renderDiscountCode();

    await enterCode('SAVE20');

    expect(container.textContent).toContain('SAVE20');
    expect(container.textContent).toContain('20%');
  });

  it('formats the price in the currency of the response when use_price is true', async () => {
    mockFetch.mockResolvedValue({
      name: 'FLATDEAL',
      use_price: true,
      percentage: null,
      price: 50,
      currency: 'EUR'
    });
    renderDiscountCode();

    await enterCode('FLATDEAL');

    expect(container.textContent).toContain('FLATDEAL');
    expect(container.textContent).toContain('€50.00');
  });

  it('uses a non-euro currency when the portal is priced in one', async () => {
    mockFetch.mockResolvedValue({
      name: 'FLATDEAL',
      use_price: true,
      percentage: null,
      price: 50,
      currency: 'GBP'
    });
    renderDiscountCode();

    await enterCode('FLATDEAL');

    expect(container.textContent).toContain('£50.00');
    expect(container.textContent).not.toContain('€');
  });

  it('clears an earlier result when the field is emptied', async () => {
    mockFetch.mockResolvedValue({
      name: 'SAVE20',
      use_price: false,
      percentage: 20,
      price: null,
      currency: 'EUR'
    });
    renderDiscountCode();
    await enterCode('SAVE20');
    expect(container.textContent).toContain('SAVE20');

    await enterCode('');

    expect(container.querySelectorAll('.bu_discount_code')).toHaveLength(0);
  });
});

describe('createDiscountCodeField – failure states', () => {
  it('shows "No discount found with entered code" on a 404', async () => {
    mockFetch.mockRejectedValue(new DiscountCodeError(404));
    renderDiscountCode();

    await enterCode('NOPE');

    expect(container.querySelector('.bu_discount_code')?.textContent).toBe(
      'No discount found with entered code'
    );
  });

  it('shows the generic error message on a server error', async () => {
    mockFetch.mockRejectedValue(new DiscountCodeError(500));
    renderDiscountCode();

    await enterCode('SUMMER20');

    expect(container.querySelector('.bu_discount_code')?.textContent).toBe(
      'Oops, something went wrong, please try again later.'
    );
  });

  it('shows the generic error message when the request never reaches the API', async () => {
    mockFetch.mockRejectedValue(new Error('Network failure'));
    renderDiscountCode();

    await enterCode('SUMMER20');

    expect(container.querySelector('.bu_discount_code')?.textContent).toBe(
      'Oops, something went wrong, please try again later.'
    );
  });

  it('drops a stale response that lands after a newer one', async () => {
    let resolveFirst: (value: any) => void = () => undefined;
    mockFetch.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveFirst = resolve;
      })
    );
    mockFetch.mockResolvedValueOnce({
      name: 'SECOND',
      use_price: false,
      percentage: 10,
      price: null,
      currency: 'EUR'
    });
    renderDiscountCode();

    await enterCode('FIRST');
    await enterCode('SECOND');
    expect(container.textContent).toContain('SECOND');

    resolveFirst({
      name: 'FIRST',
      use_price: false,
      percentage: 50,
      price: null,
      currency: 'EUR'
    });
    await settle();

    expect(container.textContent).toContain('SECOND');
    expect(container.textContent).not.toContain('FIRST');
  });

  it('drops a stale failure that lands after a newer code', async () => {
    let rejectFirst: (error: Error) => void = () => undefined;
    mockFetch.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        rejectFirst = reject;
      })
    );
    renderDiscountCode();

    await enterCode('FIRST');
    await enterCode('');
    rejectFirst(new DiscountCodeError(404));
    await settle();

    expect(container.querySelector('.bu_discount_code')).toBeNull();
  });
});

describe('createDiscountCodeField – incomplete results', () => {
  it.each([true, false])(
    'shows only the name without an amount (use_price: %s)',
    async (use_price) => {
      mockFetch.mockResolvedValue({
        name: 'EMPTY',
        use_price,
        percentage: null,
        price: null,
        currency: 'EUR'
      });
      renderDiscountCode();

      await enterCode('EMPTY');

      expect(container.querySelector('.bu_discount_code')?.textContent).toBe(
        'EMPTY'
      );
    }
  );
});

describe('createDiscountCodeField with a code from an earlier view', () => {
  it('looks it up right away', async () => {
    renderDiscountCode('SUMMER');
    await settle();

    expect(container.querySelector('.bu_discount_code')).not.toBeNull();
  });
});
