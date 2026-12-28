import { t } from '../intl';
import { el } from '../_lib/dom';
import type { CurrencyChoice } from '../_lib/currencies';
import {
  mountKeyedView,
  type BuiltView,
  type PlainView
} from './CalendarPage/formParts/keyedView';

function buildSelector(
  latest: () => CurrencyChoice
): BuiltView<CurrencyChoice> {
  const { allowed, multiCurrency } = latest();
  if (!multiCurrency || allowed.length <= 1) {
    return { nodes: [], sync: () => undefined };
  }

  const select = el(
    'select',
    { id: 'bu-currency' },
    ...allowed.map((code) => el('option', { value: code }, code))
  );
  select.addEventListener('change', () => latest().setCurrency(select.value));

  return {
    nodes: [
      el(
        'div',
        { class: 'bu-currency-selector' },
        el('label', { for: 'bu-currency' }, t('currency')),
        select
      )
    ],
    sync({ currency }) {
      if (currency) select.value = currency;
    }
  };
}

/**
 * Dropdown for the visitor's display and booking currency. Shows nothing on a
 * single-currency portal, so it can be mounted unconditionally.
 */
export function mountCurrencySelector(
  container: HTMLElement,
  initial: CurrencyChoice
): PlainView<CurrencyChoice> {
  return mountKeyedView(
    container,
    initial,
    ({ allowed, multiCurrency }) => [multiCurrency, allowed, t('currency')],
    buildSelector
  );
}
