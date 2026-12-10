export const COOKIE_NAME = "app_session_id";
export const ONE_YEAR_MS = 1000 * 60 * 60 * 24 * 365;
export const AXIOS_TIMEOUT_MS = 30_000;
export const UNAUTHED_ERR_MSG = "Please login (10001)";
export const NOT_ADMIN_ERR_MSG = "You do not have required permission (10002)";

/** Account preference: UI language (matches i18n locale codes) */
export const USER_PREFERENCE_UI_LOCALES = ["zh-TW", "en"] as const;
export type UserPreferenceUiLocale =
  (typeof USER_PREFERENCE_UI_LOCALES)[number];

/** Account preference: display currency (ISO 4217, no conversion) */
export const USER_PREFERENCE_CURRENCIES = ["CAD", "TWD", "USD", "AUD"] as const;
export type UserPreferenceCurrency =
  (typeof USER_PREFERENCE_CURRENCIES)[number];

export const DEFAULT_USER_PREFERENCE_UI_LOCALE: UserPreferenceUiLocale =
  "zh-TW";
export const DEFAULT_USER_PREFERENCE_CURRENCY: UserPreferenceCurrency = "CAD";
