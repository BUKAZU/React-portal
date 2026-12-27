import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useCurrencyChoice } from '../useCurrencyChoice';
import type { CurrencyChoice, SettingsCurrencies } from '../../_lib/currencies';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const currencies: SettingsCurrencies = {
  multi_currency: true,
  default: 'EUR',
  allowed: ['EUR', 'USD']
};

let root: Root;
let choice: CurrencyChoice;

function Host(props: { currencies?: SettingsCurrencies }): null {
  choice = useCurrencyChoice(props.currencies);
  return null;
}

function render(settings?: SettingsCurrencies) {
  act(() => root.render(<Host currencies={settings} />));
}

beforeEach(() => {
  window.localStorage.clear();
  root = createRoot(document.createElement('div'));
});

afterEach(() => {
  act(() => root.unmount());
  window.localStorage.clear();
});

describe('useCurrencyChoice', () => {
  it('offers no choice without a currency configuration', () => {
    render();

    expect(choice).toMatchObject({ currency: undefined, multiCurrency: false });
  });

  it('starts with the default of the portal', () => {
    render(currencies);

    expect(choice).toMatchObject({
      currency: 'EUR',
      allowed: ['EUR', 'USD'],
      multiCurrency: true
    });
  });

  it('restores a stored currency that is still allowed', () => {
    window.localStorage.setItem('bukazuCurrency', 'USD');
    render(currencies);

    expect(choice.currency).toBe('USD');
  });

  it('falls back to the default when the stored currency is not allowed', () => {
    window.localStorage.setItem('bukazuCurrency', 'GBP');
    render(currencies);

    expect(choice.currency).toBe('EUR');
  });

  it('keeps and stores another choice', () => {
    render(currencies);
    act(() => choice.setCurrency('USD'));
    expect(choice.currency).toBe('USD');

    render(currencies);
    expect(choice.currency).toBe('USD');
    expect(window.localStorage.getItem('bukazuCurrency')).toBe('USD');
  });

  it('ignores a currency that is not allowed', () => {
    render(currencies);
    act(() => choice.setCurrency('GBP'));

    expect(choice.currency).toBe('EUR');
    expect(window.localStorage.getItem('bukazuCurrency')).toBeNull();
  });
});
