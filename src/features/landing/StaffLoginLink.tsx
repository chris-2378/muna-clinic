import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { ButtonLink } from '@/components/ui';
import type { ButtonSize, ButtonVariant } from '@/components/ui';
import { getCurrentUser } from '@/features/auth/session';
import { HOME_PATH, LOGIN_PATH } from '@/lib/auth/routes';

interface StaffLoginLinkProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
}

/**
 * "Staff login" -> /login, or "Go to dashboard" when already signed in.
 * The session read streams in behind Suspense; until then it shows "Staff login".
 */
export function StaffLoginLink(props: StaffLoginLinkProps) {
  return (
    <Suspense fallback={<StaffLink {...props} signedIn={false} />}>
      <SessionAwareLink {...props} />
    </Suspense>
  );
}

async function SessionAwareLink(props: StaffLoginLinkProps) {
  const user = await getCurrentUser();
  return <StaffLink {...props} signedIn={user !== null} />;
}

async function StaffLink({ variant = 'primary', size = 'md', fullWidth = false, className, signedIn }: StaffLoginLinkProps & { signedIn: boolean }) {
  const t = await getTranslations('landing.cta');
  return (
    <ButtonLink href={signedIn ? HOME_PATH : LOGIN_PATH} variant={variant} size={size} fullWidth={fullWidth} className={className}>
      {signedIn ? t('goToDashboard') : t('staffLogin')}
    </ButtonLink>
  );
}
