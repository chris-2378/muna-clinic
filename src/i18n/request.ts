/**
 * next-intl request config, "without i18n routing" (decision 4).
 * W28: French messages are merged on top of English, so any key missing in
 * fr.json falls back to English instead of showing a raw key.
 * `npm run check:translations` lists those missing keys.
 */
import { getRequestConfig } from 'next-intl/server';
import { cookies } from 'next/headers';
import { CLINIC_TIME_ZONE } from '@/lib/dates';
import en from '../../messages/en.json';
import fr from '../../messages/fr.json';
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale } from './locale';

type Messages = { [key: string]: string | Messages };

function isMessages(value: unknown): value is Messages {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Deep merge: values from `override` win; keys it lacks keep the `base` value. */
function mergeMessages(base: Messages, override: Messages): Messages {
  const result: Messages = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const baseValue = base[key];
    result[key] = isMessages(value) && isMessages(baseValue) ? mergeMessages(baseValue, value) : value;
  }
  return result;
}

export default getRequestConfig(async () => {
  const cookieValue = (await cookies()).get(LOCALE_COOKIE)?.value;
  const locale = isLocale(cookieValue) ? cookieValue : DEFAULT_LOCALE;

  // The merged result has exactly en.json's shape, so the cast is safe.
  const messages = locale === 'en' ? en : (mergeMessages(en, fr) as typeof en);

  return {
    locale,
    messages,
    timeZone: CLINIC_TIME_ZONE,
    onError(error) {
      // Missing keys are reported by the check script; never crash a page over a label.
      if (process.env.NODE_ENV !== 'production') console.warn(`[i18n] ${error.message}`);
    },
    getMessageFallback({ namespace, key }) {
      return namespace ? `${namespace}.${key}` : key;
    },
  };
});
