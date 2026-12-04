'use client';

/**
 * Login form (FR-9.1, FR-9.7, W3). Visible labels above both fields (never
 * placeholders as labels), a show/hide password toggle, field errors under the
 * fields and sign-in errors in a banner that screen readers announce.
 * No motion here: it is a work screen.
 */
import { Eye, EyeOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { AlertBanner, Button, FormField, ICON_STROKE, Input } from '@/components/ui';
import { signIn } from './actions';
import type { SignInErrorCode } from './types';

const EMAIL_ID = 'login-email';
const PASSWORD_ID = 'login-password';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type FieldErrorKey = 'emailRequired' | 'emailInvalid' | 'passwordRequired';

const SIGN_IN_ERROR_KEYS = {
  invalid_credentials: 'login.invalidCredentials',
  account_deactivated: 'login.accountDeactivated',
  network: 'common.errorNetwork',
  unavailable: 'login.unavailable',
} as const satisfies Record<SignInErrorCode, string>;

export function LoginForm({ redirectTo = '/dashboard' }: { redirectTo?: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: FieldErrorKey; password?: FieldErrorKey }>({});
  const [signInError, setSignInError] = useState<SignInErrorCode | null>(null);
  const [pending, setPending] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSignInError(null);

    const trimmed = email.trim();
    const next: { email?: FieldErrorKey; password?: FieldErrorKey } = {};
    if (trimmed === '') next.email = 'emailRequired';
    else if (!EMAIL_PATTERN.test(trimmed)) next.email = 'emailInvalid';
    if (password === '') next.password = 'passwordRequired';
    setErrors(next);

    if (next.email || next.password) {
      document.getElementById(next.email ? EMAIL_ID : PASSWORD_ID)?.focus();
      return;
    }

    setPending(true);
    try {
      const result = await signIn(trimmed, password);
      if (result.status === 'ok') {
        router.replace(redirectTo);
        router.refresh();
        return;
      }
      setSignInError(result.code);
      setPassword('');
      document.getElementById(PASSWORD_ID)?.focus();
    } catch {
      setSignInError('network');
    } finally {
      setPending(false);
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
      {signInError && (
        <AlertBanner variant="danger">{t(SIGN_IN_ERROR_KEYS[signInError])}</AlertBanner>
      )}

      <FormField id={EMAIL_ID} label={t('login.email')} required error={errors.email && t(`login.${errors.email}`)}>
        {(field) => (
          <Input
            {...field}
            type="email"
            name="email"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        )}
      </FormField>

      <FormField
        id={PASSWORD_ID}
        label={t('login.password')}
        required
        error={errors.password && t(`login.${errors.password}`)}
      >
        {(field) => (
          <div className="relative">
            <Input
              {...field}
              type={showPassword ? 'text' : 'password'}
              name="password"
              autoComplete="current-password"
              autoCapitalize="none"
              spellCheck={false}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="pr-14"
            />
            <button
              type="button"
              onClick={() => setShowPassword((shown) => !shown)}
              aria-label={showPassword ? t('login.hidePassword') : t('login.showPassword')}
              aria-controls={PASSWORD_ID}
              className="absolute right-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-forest hover:bg-mint"
            >
              {showPassword ? (
                <EyeOff aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
              ) : (
                <Eye aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
              )}
            </button>
          </div>
        )}
      </FormField>

      <Button type="submit" size="lg" fullWidth loading={pending}>
        {pending ? t('login.submitting') : t('login.submit')}
      </Button>

      <p className="text-ink-muted">{t('login.noAccount')}</p>
    </form>
  );
}
