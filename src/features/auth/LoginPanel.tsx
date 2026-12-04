'use client';

import { useTranslations } from 'next-intl';
import { LanguageSwitch } from '@/components/shell/LanguageSwitch';
import { AlertBanner, Button } from '@/components/ui';
import { signInWithGoogle } from './actions';
import { cn } from '@/lib/cn';
import { LoginForm } from './LoginForm';

/** Why the user landed on /login (?reason=...). */
export type LoginNotice = 'idle' | 'signedOut' | 'notInvited' | 'deactivated' | 'googleFailed' | null;

export interface LoginPanelProps {
  redirectTo: string;
  notice: LoginNotice;
  className?: string;
}

/** Right part of /login (45% on desktop; below the hero on tablet portrait). */
export function LoginPanel({ redirectTo, notice, className }: LoginPanelProps) {
  const t = useTranslations();
  return (
    <div className={cn('flex flex-col bg-white px-6 py-5 sm:px-10 lg:px-14 lg:py-10', className)}>
      <div className="flex justify-end">
        <LanguageSwitch />
      </div>
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 py-6">
        <div>
          <h1 className="text-4xl text-forest">{t('login.title')}</h1>
          <p className="mt-2 text-ink-muted">{t('login.subtitle')}</p>
        </div>
        {notice === 'idle' && <AlertBanner variant="info">{t('idle.loggedOut')}</AlertBanner>}
        {notice === 'signedOut' && <AlertBanner variant="success">{t('login.signedOut')}</AlertBanner>}
        {notice === 'notInvited' && <AlertBanner variant="warning">{t('login.notInvited')}</AlertBanner>}
        {notice === 'deactivated' && <AlertBanner variant="danger">{t('login.accountDeactivated')}</AlertBanner>}
        {notice === 'googleFailed' && <AlertBanner variant="danger">{t('login.googleFailed')}</AlertBanner>}
        <form action={signInWithGoogle}>
          <input type="hidden" name="next" value={redirectTo} />
          <Button type="submit" variant="secondary" size="lg" className="w-full">
            <GoogleMark />
            {t('login.google')}
          </Button>
        </form>
        <p className="flex items-center gap-3 text-sm text-ink-muted" aria-hidden="true">
          <span className="h-px flex-1 bg-line" />
          {t('login.or')}
          <span className="h-px flex-1 bg-line" />
        </p>
        <LoginForm redirectTo={redirectTo} />
        <p className="text-sm text-ink-muted">{t('login.inviteOnly')}</p>
      </div>
    </div>
  );
}

/** The Google "G" (brand colours, decorative). */
function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
