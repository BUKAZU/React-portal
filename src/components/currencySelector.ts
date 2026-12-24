import { t } from '../intl';
import { el } from '../_lib/dom';
import type { CurrencyContextValue } from './CurrencyContext';

/**
 * Plain-DOM version of `CurrencySelector`: a dropdown for the visitor's
 * currency, or null on a single-currency portal.
 */
export function createCurrencySelector({
  currency,
  setCurrency,
  allowed,
  multiCurrency
}: CurrencyContextValue): HTMLElement | null {
  if (!multiCurrency || allowed.length <= 1) return null;

  const select = el(
    'select',
    { id: 'bu-currency' },
    ...allowed.map((code) => el('option', { value: code }, code))
  );
  if (currency) select.value = currency;
  select.addEventListener('change', () => setCurrency(select.value));

  return el(
    'div',
    { class: 'bu-currency-selector' },
    el('label', { for: 'bu-currency' }, t('currency')),
    select
  );
}
