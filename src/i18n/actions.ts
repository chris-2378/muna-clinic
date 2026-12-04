'use server';

/**
 * updateMyLanguage (decision 3, SRS 6.8): saves the language in the NEXT_LOCALE
 * cookie (works before login) and, when signed in, in profiles.language.
 */
import { saveLanguage } from '@/features/auth/session';
import type { UpdateLanguageResult } from '@/features/auth/types';

export async function updateMyLanguage(locale: string): Promise<UpdateLanguageResult> {
  return saveLanguage(locale);
}
