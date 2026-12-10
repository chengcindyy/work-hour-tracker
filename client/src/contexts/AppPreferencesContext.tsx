import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { trpc } from "@/lib/trpc";
import { DEFAULT_DISPLAY_CURRENCY, formatAppCurrency } from "@/lib/money";
import type { AppLocale } from "@/i18n/config";
import { DEFAULT_USER_TIME_ZONE, type UserTimeZone } from "@shared/timeZones";

type ApplyPayload = {
  uiLocale: AppLocale;
  currencyCode: string;
  timeZone: UserTimeZone;
};

type AppPreferencesContextValue = {
  currencyCode: string;
  timeZone: UserTimeZone;
  formatMoney: (value: number) => string;
  applyFromServer: (p: ApplyPayload) => void;
};

const AppPreferencesContext = createContext<AppPreferencesContextValue | null>(
  null
);

function normalizeLocale(raw: string): AppLocale {
  return raw === "en" ? "en" : "zh-TW";
}

export function AppPreferencesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { i18n } = useTranslation();
  const { data: user } = trpc.auth.me.useQuery();
  const prefsQuery = trpc.userPreferences.get.useQuery(undefined, {
    enabled: Boolean(user),
    staleTime: 60_000,
  });

  const [currencyCode, setCurrencyCode] = useState<string>(
    DEFAULT_DISPLAY_CURRENCY
  );
  const [timeZone, setTimeZone] = useState<UserTimeZone>(
    DEFAULT_USER_TIME_ZONE
  );

  const applyFromServer = useCallback(
    (p: ApplyPayload) => {
      void i18n.changeLanguage(p.uiLocale);
      setCurrencyCode(p.currencyCode);
      setTimeZone(p.timeZone);
    },
    [i18n]
  );

  useEffect(() => {
    if (!user) {
      setCurrencyCode(DEFAULT_DISPLAY_CURRENCY);
      setTimeZone(DEFAULT_USER_TIME_ZONE);
      return;
    }
    if (!prefsQuery.data) {
      return;
    }
    applyFromServer({
      uiLocale: normalizeLocale(prefsQuery.data.uiLocale),
      currencyCode: prefsQuery.data.currencyCode,
      timeZone: prefsQuery.data.timeZone,
    });
  }, [user, prefsQuery.data, applyFromServer]);

  const formatMoney = useCallback(
    (value: number) => formatAppCurrency(value, i18n.language, currencyCode),
    [currencyCode, i18n.language]
  );

  const value = useMemo(
    () => ({
      currencyCode,
      timeZone,
      formatMoney,
      applyFromServer,
    }),
    [applyFromServer, currencyCode, formatMoney, timeZone]
  );

  return (
    <AppPreferencesContext.Provider value={value}>
      {children}
    </AppPreferencesContext.Provider>
  );
}

export function useAppPreferences(): AppPreferencesContextValue {
  const ctx = useContext(AppPreferencesContext);
  if (!ctx) {
    throw new Error(
      "useAppPreferences must be used within AppPreferencesProvider"
    );
  }
  return ctx;
}
