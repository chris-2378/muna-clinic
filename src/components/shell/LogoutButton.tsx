'use client';

import { LogOut } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button, ICON_STROKE } from '@/components/ui';
import { signOut } from '@/features/auth/actions';

export function LogoutButton() {
  const t = useTranslations('shell');
  const [pending, setPending] = useState(false);

  const logout = async () => {
    setPending(true);
    try {
      await signOut();
    } finally {
      // Full page load so no patient data stays in the browser's memory.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load is required to drop the client router cache of patient pages
      window.location.assign('/login?reason=signedOut');
    }
  };

  return (
    <Button variant="ghost" loading={pending} onClick={() => void logout()}>
      {!pending && <LogOut aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />}
      {pending ? t('loggingOut') : t('logout')}
    </Button>
  );
}
