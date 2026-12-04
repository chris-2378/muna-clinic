/**
 * Type-safe translations: t('patients.search.title') is checked at compile
 * time against messages/en.json (the reference file), so a typo in a key
 * fails `tsc` instead of showing a raw key to staff.
 */
import type en from '../../messages/en.json';
import type { Locale } from './locale';

declare module 'next-intl' {
  interface AppConfig {
    Locale: Locale;
    Messages: typeof en;
  }
}
