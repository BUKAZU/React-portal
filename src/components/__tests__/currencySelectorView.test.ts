import { createCurrencySelector } from '../currencySelectorView';

beforeEach(() => {
  (window as { __localeId__?: string }).__localeId__ = 'en';
});

describe('createCurrencySelector', () => {
  const base = {
    currency: 'USD',
    setCurrency: jest.fn(),
    allowed: ['EUR', 'USD'],
    multiCurrency: true
  };

  it('renders nothing on a single-currency portal', () => {
    expect(
      createCurrencySelector({ ...base, multiCurrency: false })
    ).toBeNull();
    expect(createCurrencySelector({ ...base, allowed: ['EUR'] })).toBeNull();
  });

  it('lists the allowed currencies and reports a choice', () => {
    const setCurrency = jest.fn();
    const node = createCurrencySelector({
      ...base,
      setCurrency
    }) as HTMLElement;
    const select = node.querySelector('select') as HTMLSelectElement;
    expect(node.className).toBe('bu-currency-selector');
    expect(node.querySelector('label')?.getAttribute('for')).toBe(
      'bu-currency'
    );
    expect(select.id).toBe('bu-currency');
    expect(Array.from(select.options, (option) => option.value)).toEqual([
      'EUR',
      'USD'
    ]);
    expect(select.value).toBe('USD');

    select.value = 'EUR';
    select.dispatchEvent(new Event('change'));
    expect(setCurrency).toHaveBeenCalledWith('EUR');
  });

  it('starts on the first currency when none is selected', () => {
    const node = createCurrencySelector({
      ...base,
      currency: undefined
    }) as HTMLElement;
    expect(node.querySelector('select')?.value).toBe('EUR');
  });
});
