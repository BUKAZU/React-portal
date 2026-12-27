import React, { createContext, useContext, useMemo, useState } from 'react';
import {
  currencyChoice,
  initialCurrency,
  normalizeCurrencies,
  type CurrencyChoice,
  type SettingsCurrencies
} from '../_lib/currencies';

export const CurrencyContext = createContext<CurrencyChoice>({
  currency: undefined,
  setCurrency: () => undefined,
  allowed: [],
  multiCurrency: false
});

interface Props {
  /** Currency configuration from the portal settings; absent on older backends. */
  currencies?: SettingsCurrencies;
  children: React.ReactNode;
}

export function CurrencyProvider({
  currencies,
  children
}: Props): React.JSX.Element {
  const settings = useMemo(() => normalizeCurrencies(currencies), [currencies]);
  const [selected, setSelected] = useState(() => initialCurrency(settings));
  const value = useMemo(
    () => currencyChoice(settings, selected, setSelected),
    [settings, selected]
  );

  return (
    <CurrencyContext.Provider value={value}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency(): CurrencyChoice {
  return useContext(CurrencyContext);
}
