import {
  DEFAULT_USER_PREFERENCE_CURRENCY,
  USER_PREFERENCE_CURRENCIES,
} from "@shared/const";

export const SUPPORTED_DISPLAY_CURRENCIES = USER_PREFERENCE_CURRENCIES;
export const DEFAULT_DISPLAY_CURRENCY = DEFAULT_USER_PREFERENCE_CURRENCY;

/**
 * Format an amount using the UI locale and the account's display currency (no conversion).
 * English UI uses en-CA number formatting; otherwise zh-TW.
 */
export function formatAppCurrency(
  value: number,
  i18nLanguage: string,
  currencyCode: string
): string {
  const loc =
    i18nLanguage === "en" || i18nLanguage.startsWith("en-") ? "en-CA" : "zh-TW";
  const code = (USER_PREFERENCE_CURRENCIES as readonly string[]).includes(
    currencyCode
  )
    ? currencyCode
    : DEFAULT_USER_PREFERENCE_CURRENCY;
  return new Intl.NumberFormat(loc, {
    style: "currency",
    currency: code,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}
