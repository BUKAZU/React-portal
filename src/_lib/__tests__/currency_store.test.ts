import { createCurrencyStore } from '../currency_store';
import type { SettingsCurrencies } from '../currencies';

const currencies: SettingsCurrencies = {
  multi_currency: true,
  default: 'EUR',
  allowed: ['EUR', 'USD']
};
const onChange = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  window.localStorage.clear();
});
afterEach(() => window.localStorage.clear());

describe('createCurrencyStore', () => {
  it('offers no choice without a currency configuration', () => {
    expect(createCurrencyStore(onChange)()).toMatchObject({
      currency: undefined,
      multiCurrency: false
    });
  });

  it('starts with the default of the portal', () => {
    expect(createCurrencyStore(onChange)(currencies)).toMatchObject({
      currency: 'EUR',
      allowed: ['EUR', 'USD'],
      multiCurrency: true
    });
  });

  it.each([
    ['restores a stored currency that is still allowed', 'USD', 'USD'],
    ['ignores a stored currency that is not allowed', 'GBP', 'EUR']
  ])('%s', (_name, stored, expected) => {
    window.localStorage.setItem('bukazuCurrency', stored);

    expect(createCurrencyStore(onChange)(currencies).currency).toBe(expected);
  });

  it('keeps and stores another choice, also under new settings', () => {
    const currencyOf = createCurrencyStore(onChange);
    currencyOf(currencies).setCurrency('USD');

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(currencyOf(currencies).currency).toBe('USD');
    expect(window.localStorage.getItem('bukazuCurrency')).toBe('USD');

    window.localStorage.clear();
    expect(currencyOf({ ...currencies }).currency).toBe('USD');
  });

  it('ignores a currency that is not allowed', () => {
    const currencyOf = createCurrencyStore(onChange);
    currencyOf(currencies).setCurrency('GBP');

    expect(onChange).not.toHaveBeenCalled();
    expect(currencyOf(currencies).currency).toBe('EUR');
    expect(window.localStorage.getItem('bukazuCurrency')).toBeNull();
  });

  it('gives the same object until something changes', () => {
    const currencyOf = createCurrencyStore(onChange);
    const choice = currencyOf(currencies);
    choice.setCurrency('EUR');

    expect(onChange).not.toHaveBeenCalled();
    expect(currencyOf(currencies)).toBe(choice);
    choice.setCurrency('USD');
    expect(currencyOf(currencies)).not.toBe(choice);
  });
});
