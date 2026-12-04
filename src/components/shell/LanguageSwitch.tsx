'use client';

/**
 * EN / FR switch (SRS L-1, 6.8, decision 3). updateMyLanguage saves the choice
 * in the NEXT_LOCALE cookie (works before login) and, when signed in, in
 * profiles.language. If only the profile save fails, the language still
 * changes on this device and a short message says so.
 */
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { cn } from '@/lib/cn';
import { updateMyLanguage } from '@/i18n/actions';
import { LOCALES } from '@/i18n/locale';
import type { Locale } from '@/i18n/locale';

/**
 * compact = "EN" / "FR" labels (phone headers). The full language name stays
 * the accessible name, so screen readers still hear "English" / "Français".
 */
export function LanguageSwitch({ className, compact = false }: { className?: string; compact?: boolean }) {
  const t = useTranslations('shell');
  const current = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [profileNotSaved, setProfileNotSaved] = useState(false);

  const choose = (locale: Locale) => {
    if (locale === current) return;
    startTransition(async () => {
      try {
        const result = await updateMyLanguage(locale);
        setProfileNotSaved(result.status === 'error');
      } catch {
        setProfileNotSaved(true);
      }
      router.refresh();
    });
  };

  return (
    <div className={cn('flex flex-col items-end gap-1', className)}>
      <div role="group" aria-label={t('language')} aria-busy={pending || undefined} className="inline-flex rounded-full bg-mist p-1">
        {LOCALES.map((locale) => {
          const active = locale === current;
          return (
            <button
              key={locale}
              type="button"
              lang={locale}
              aria-pressed={active}
              onClick={() => choose(locale)}
              className={cn(
                'min-h-11 rounded-full text-base font-semibold transition-colors duration-100',
                compact ? 'min-w-11 px-2.5' : 'px-4',
                active ? 'bg-forest text-white' : 'text-forest hover:bg-mint',
              )}
            >
              {compact ? (
                <>
                  <span aria-hidden="true">{locale.toUpperCase()}</span>
                  <span className="sr-only">{locale === 'en' ? t('english') : t('french')}</span>
                </>
              ) : locale === 'en' ? (
                t('english')
              ) : (
                t('french')
              )}
            </button>
          );
        })}
      </div>
      {profileNotSaved && (
        <p role="status" className="max-w-xs text-right text-sm text-ink">
          {t('languageSaveFailed')}
        </p>
      )}
    </div>
  );
}
