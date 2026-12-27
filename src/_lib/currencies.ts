/**
 * Multi-currency support. The settings endpoint exposes which currencies a
 * portal may quote and book in (see `portal_settings.ts`); this module
 * normalizes that configuration for the UI and remembers the visitor's choice.
 */

/** Currency configuration as returned by the settings endpoint. */
export type SettingsCurrencies = {
  /** Whether the portal offers the visitor a choice of currencies. */
  multi_currency: boolean;
  /** The landlord's default ISO 4217 currency code. */
  default: string;
  /** The ISO 4217 currency codes the portal may quote and book in. */
  allowed: string[];
};

const STORAGE_KEY = 'bukazuCurrency';

/**
 * Normalize the settings' currency configuration into a shape the UI can rely
 * on: the field is absent on older backends (treated as single-currency EUR),
 * the default is always part of the allowed list, and duplicates are dropped.
 */
export function normalizeCurrencies(
  input?: Partial<SettingsCurrencies> | null
): SettingsCurrencies {
  const fallback =
    typeof input?.default === 'string' && input.default !== ''
      ? input.default
      : 'EUR';

  const given = Array.isArray(input?.allowed)
    ? input.allowed.filter(
        (code): code is string => typeof code === 'string' && code !== ''
      )
    : [];

  return {
    multi_currency: input?.multi_currency ?? false,
    default: fallback,
    allowed: [...new Set([...given, fallback])]
  };
}

/**
 * The visitor's previously chosen currency, or null when none was stored.
 * Storage can throw in embedded contexts (blocked site data, sandboxed
 * iframes), which counts as "nothing stored".
 */
export function readStoredCurrency(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Remember the visitor's chosen currency; storage failures are ignored. */
export function storeCurrency(currency: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, currency);
  } catch {
    // Storage is a convenience; the selection still lives in component state.
  }
}

/** The currency of the visitor and the way to change it. */
export interface CurrencyChoice {
  /**
   * The visitor's selected ISO 4217 currency code, or undefined when the
   * portal is single-currency — call sites then omit the request param, so
   * requests are identical to a portal without multi-currency support.
   */
  currency: string | undefined;
  /** Select a currency; codes outside the allowed list are ignored. */
  setCurrency: (currency: string) => void;
  /** The ISO 4217 currency codes the portal may quote and book in. */
  allowed: string[];
  /** Whether the portal offers the visitor a choice of currencies. */
  multiCurrency: boolean;
}

/** The currency to start with: the one chosen before, if it is still allowed. */
export function initialCurrency(settings: SettingsCurrencies): string {
  const stored = readStoredCurrency();
  return stored && settings.allowed.includes(stored)
    ? stored
    : settings.default;
}

/** The choice as it is now; `onSelect` gets another currency once chosen. */
export function currencyChoice(
  settings: SettingsCurrencies,
  selected: string,
  onSelect: (currency: string) => void
): CurrencyChoice {
  const multiCurrency = settings.multi_currency && settings.allowed.length > 1;
  return {
    currency: multiCurrency ? selected : undefined,
    setCurrency: (currency) => {
      if (!settings.allowed.includes(currency)) return;
      storeCurrency(currency);
      onSelect(currency);
    },
    allowed: settings.allowed,
    multiCurrency
  };
}
