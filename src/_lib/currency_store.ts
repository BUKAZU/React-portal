import {
  currencyChoice,
  initialCurrency,
  normalizeCurrencies,
  type CurrencyChoice,
  type SettingsCurrencies
} from './currencies';

/**
 * Keeps the visitor's currency for the pages of one portal. Gives a function
 * for the choice under the given settings (absent on older backends), which
 * stays the same object until the settings or the currency change.
 *
 * `onChange` is called after the visitor chose another currency.
 */
export function createCurrencyStore(
  onChange: () => void
): (currencies?: SettingsCurrencies) => CurrencyChoice {
  let choice: CurrencyChoice | null = null;
  let source: SettingsCurrencies | undefined;
  let selected: string | null = null;

  return (currencies) => {
    if (choice && source === currencies) return choice;

    source = currencies;
    const settings = normalizeCurrencies(currencies);
    selected ??= initialCurrency(settings);
    choice = currencyChoice(settings, selected, (currency) => {
      if (currency === selected) return;
      selected = currency;
      choice = null;
      onChange();
    });
    return choice;
  };
}
