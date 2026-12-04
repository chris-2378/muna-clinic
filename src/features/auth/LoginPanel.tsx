'use client';

import { useTranslations } from 'next-intl';
import { LanguageSwitch } from '@/components/shell/LanguageSwitch';
import { AlertBanner } from '@/components/ui';
import { cn } from '@/lib/cn';
import { LoginForm } from './LoginForm';
import { MockRolePicker } from './MockRolePicker';

/** Why the user landed on /login (?reason=...). */
export type LoginNotice = 'idle' | 'signedOut' | null;

export interface LoginPanelProps {
  redirectTo: string;
  notice: LoginNotice;
  /** Decided on the server by isMockAuthEnabled(); never true in production. */
  mockAuth: boolean;
  className?: string;
}

/** Right part of /login (45% on desktop; below the hero on tablet portrait). */
export function LoginPanel({ redirectTo, notice, mockAuth, className }: LoginPanelProps) {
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
        <LoginForm redirectTo={redirectTo} />
        {mockAuth && <MockRolePicker redirectTo={redirectTo} />}
      </div>
    </div>
  );
}
