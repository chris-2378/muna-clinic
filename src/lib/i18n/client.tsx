"use client";

import { createContext, useContext, useMemo } from "react";
import { createTranslator, getMessages, type Locale, type Translate } from "@/lib/i18n/messages";

const I18nContext = createContext<{ locale: Locale; t: Translate } | null>(null);

/** Provides the signed-in user's language (profile) or the login cookie's. */
export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const value = useMemo(() => ({ locale, t: createTranslator(getMessages(locale)) }), [locale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) return { locale: "en" as Locale, t: createTranslator(getMessages("en")) };
  return ctx;
}
