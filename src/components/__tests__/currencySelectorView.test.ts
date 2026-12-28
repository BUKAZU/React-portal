import type { CurrencyChoice } from '../../_lib/currencies';
import { mountCurrencySelector } from '../currencySelectorView';

let container: HTMLElement;

beforeEach(() => {
  (window as { __localeId__?: string }).__localeId__ = 'en';
  container = document.body.appendChild(document.createElement('div'));
});

afterEach(() => container.remove());

describe('mountCurrencySelector', () => {
  const choice = (changes: Partial<CurrencyChoice> = {}): CurrencyChoice => ({
    currency: 'USD',
    setCurrency: jest.fn(),
    allowed: ['EUR', 'USD'],
    multiCurrency: true,
    ...changes
  });
  const select = () => container.querySelector('select') as HTMLSelectElement;

  it.each([
    ['multi-currency is off', { multiCurrency: false }],
    ['only one currency is allowed', { allowed: ['EUR'] }]
  ])('shows nothing when %s', (_name, changes) => {
    mountCurrencySelector(container, choice(changes));
    expect(container.innerHTML).toBe('');
  });

  it('lists the allowed currencies and reports a choice', () => {
    const setCurrency = jest.fn();
    mountCurrencySelector(container, choice({ setCurrency }));

    expect(container.querySelector('.bu-currency-selector')).not.toBeNull();
    expect(container.querySelector('label')!.htmlFor).toBe('bu-currency');
    expect(select().id).toBe('bu-currency');
    expect(Array.from(select().options, (option) => option.value)).toEqual([
      'EUR',
      'USD'
    ]);
    expect(select().value).toBe('USD');

    select().value = 'EUR';
    select().dispatchEvent(new Event('change'));
    expect(setCurrency).toHaveBeenCalledWith('EUR');
  });

  it('starts on the first currency when none is selected', () => {
    mountCurrencySelector(container, choice({ currency: undefined }));
    expect(select().value).toBe('EUR');
  });

  it('keeps the focused select when the currency changes', () => {
    const view = mountCurrencySelector(container, choice());
    const before = select();
    before.focus();
    const setCurrency = jest.fn();
    view.update(choice({ currency: 'EUR', setCurrency }));

    expect(select()).toBe(before);
    expect(document.activeElement).toBe(before);
    expect(before.value).toBe('EUR');

    before.dispatchEvent(new Event('change'));
    expect(setCurrency).toHaveBeenCalledWith('EUR');
  });

  it('follows the allowed currencies and cleans up', () => {
    const view = mountCurrencySelector(container, choice());
    view.update(choice({ allowed: ['USD', 'CHF'] }));
    expect(Array.from(select().options, (option) => option.value)).toEqual([
      'USD',
      'CHF'
    ]);

    view.destroy();
    expect(container.innerHTML).toBe('');
  });
});
