'use client';

/**
 * DEVELOPMENT-ONLY role picker for /login. The login page renders it only when
 * isMockAuthEnabled() is true on the server, and the Server Action it calls
 * refuses on its own when mock auth is off (fails closed).
 */
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { AlertBanner, Button } from '@/components/ui';
import { ROLES } from '@/lib/roles';
import type { Role } from '@/lib/roles';
import { signInAsTestRole } from './actions';

export function MockRolePicker({ redirectTo }: { redirectTo: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [pendingRole, setPendingRole] = useState<Role | null>(null);
  const [failed, setFailed] = useState(false);
  const [, startTransition] = useTransition();

  const choose = (role: Role) => {
    setFailed(false);
    setPendingRole(role);
    startTransition(async () => {
      const result = await signInAsTestRole(role);
      if (result.status === 'ok') {
        router.replace(redirectTo);
        router.refresh();
        return;
      }
      setFailed(true);
      setPendingRole(null);
    });
  };

  return (
    <section
      aria-labelledby="mock-role-picker-title"
      className="rounded-2xl border-2 border-dashed border-line-strong bg-mist p-4"
    >
      <h2 id="mock-role-picker-title" className="font-semibold text-ink">
        {t('login.mock.title')}
      </h2>
      <p className="mt-1 text-ink-muted">{t('login.mock.hint')}</p>
      {failed && (
        <AlertBanner variant="danger" className="mt-3">
          {t('login.unavailable')}
        </AlertBanner>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2">
        {ROLES.map((role) => (
          <Button
            key={role}
            variant="secondary"
            loading={pendingRole === role}
            disabled={pendingRole !== null}
            aria-label={t('login.mock.signInAs', { role: t(`roles.${role}`) })}
            onClick={() => choose(role)}
          >
            {t(`roles.${role}`)}
          </Button>
        ))}
      </div>
    </section>
  );
}
