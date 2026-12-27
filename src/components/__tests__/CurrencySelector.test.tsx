import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import CurrencySelector from '../CurrencySelector';
import { useCurrencyChoice } from '../useCurrencyChoice';
import type { SettingsCurrencies } from '../../_lib/currencies';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const multiCurrency: SettingsCurrencies = {
  multi_currency: true,
  default: 'EUR',
  allowed: ['EUR', 'USD']
};

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

function Selector({
  currencies
}: {
  currencies?: SettingsCurrencies;
}): React.JSX.Element {
  const choice = useCurrencyChoice(currencies);
  return (
    <>
      <CurrencySelector {...choice} />
      <span data-testid="current">{choice.currency ?? 'none'}</span>
      <button type="button" onClick={() => choice.setCurrency('GBP')}>
        pick a currency that is not allowed
      </button>
    </>
  );
}

function renderSelector(currencies?: SettingsCurrencies) {
  act(() => {
    root.render(<Selector currencies={currencies} />);
  });
}

function select(): HTMLSelectElement | null {
  return container.querySelector('select');
}

function current(): string | undefined {
  return (
    container.querySelector('[data-testid="current"]')?.textContent ?? undefined
  );
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  act(() => {
    root = createRoot(container);
  });
  window.localStorage.clear();
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  window.localStorage.clear();
});

describe('CurrencySelector', () => {
  it('renders nothing when the settings carry no currency configuration', () => {
    renderSelector(undefined);

    expect(select()).toBeNull();
    expect(current()).toBe('none');
  });

  it('renders nothing when multi-currency is off', () => {
    renderSelector({
      multi_currency: false,
      default: 'EUR',
      allowed: ['EUR', 'USD']
    });

    expect(select()).toBeNull();
    expect(current()).toBe('none');
  });

  it('renders nothing when only one currency is allowed', () => {
    renderSelector({ multi_currency: true, default: 'EUR', allowed: ['EUR'] });

    expect(select()).toBeNull();
  });

  it('offers every allowed currency, defaulting to the portal default', () => {
    renderSelector(multiCurrency);

    const options = Array.from(container.querySelectorAll('option'));
    expect(options.map((option) => option.value)).toEqual(['EUR', 'USD']);
    expect(select()?.value).toBe('EUR');
    expect(current()).toBe('EUR');
  });

  it('changes the selected currency and persists it', () => {
    renderSelector(multiCurrency);

    act(() => {
      const element = select()!;
      element.value = 'USD';
      element.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(current()).toBe('USD');
    expect(window.localStorage.getItem('bukazuCurrency')).toBe('USD');
  });

  it('restores a stored currency that is still allowed', () => {
    window.localStorage.setItem('bukazuCurrency', 'USD');

    renderSelector(multiCurrency);

    expect(current()).toBe('USD');
  });

  it('falls back to the default when the stored currency is not allowed', () => {
    window.localStorage.setItem('bukazuCurrency', 'GBP');

    renderSelector(multiCurrency);

    expect(current()).toBe('EUR');
  });

  it('ignores a selection outside the allowed list', () => {
    renderSelector(multiCurrency);

    act(() => {
      container.querySelector('button')!.click();
    });

    expect(current()).toBe('EUR');
    expect(window.localStorage.getItem('bukazuCurrency')).toBeNull();
  });
});
