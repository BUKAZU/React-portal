import { useMemo, useState } from 'react';
import {
  currencyChoice,
  initialCurrency,
  normalizeCurrencies,
  type CurrencyChoice,
  type SettingsCurrencies
} from '../_lib/currencies';

/**
 * Keeps the visitor's currency for as long as the calling component is
 * mounted. Call it once per portal and pass the choice down.
 *
 * @param currencies Currency configuration from the portal settings; absent on
 * older backends.
 */
export function useCurrencyChoice(
  currencies?: SettingsCurrencies
): CurrencyChoice {
  const settings = useMemo(() => normalizeCurrencies(currencies), [currencies]);
  const [selected, setSelected] = useState(() => initialCurrency(settings));
  return useMemo(
    () => currencyChoice(settings, selected, setSelected),
    [settings, selected]
  );
}
