/**
 * Decision 4: no locale prefix in URLs. The active language lives in a cookie.
 * Before login: the language switch sets the cookie.
 * After login: updateMyLanguage(locale) saves it to profiles.language and sets the cookie;
 * at login the cookie is set from profiles.language.
 */
export const LOCALES = ['en', 'fr'] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en';

/** next-intl's conventional cookie name. */
export const LOCALE_COOKIE = 'NEXT_LOCALE';

/** One year, so a shared tablet keeps its language between sessions. */
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}
