'use client';

/**
 * Staff account forms (Admin). After creating an account or resetting a
 * password, the sign-in link, email and temporary password are shown ONCE,
 * with a copy button, for the Admin to send to the person. They are not
 * stored anywhere by Muna.
 */
import { Copy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { ActionForm } from '@/components/forms/ActionForm';
import type { ActionFormProps } from '@/components/forms/ActionForm';
import { Button, ICON_STROKE } from '@/components/ui';

type Translate = (key: string, values?: Record<string, string | number>) => string;

function CredentialsBox({ data }: { data: Record<string, string | number | boolean | null> }) {
  const t = useTranslations() as unknown as Translate;
  const [copied, setCopied] = useState(false);
  const email = typeof data.email === 'string' ? data.email : null;
  const password = String(data.password ?? '');
  const url = String(data.login_url ?? '');
  const message = [
    t('staff.messageGreeting'),
    `${t('staff.messageLink')}: ${url}`,
    ...(email ? [`${t('staff.messageEmail')}: ${email}`] : []),
    `${t('staff.messagePassword')}: ${password}`,
    t('staff.messageGoogle'),
    t('staff.messageChange'),
  ].join('\n');

  return (
    <div className="flex flex-col gap-3 rounded-2xl border-2 border-forest bg-white p-4">
      <p className="font-bold text-forest">{t('staff.sendTitle')}</p>
      <pre className="whitespace-pre-wrap break-words rounded-xl bg-mist p-3 font-mono text-sm text-ink">{message}</pre>
      <p className="text-sm text-ink-muted">{t('staff.sendHint')}</p>
      <Button
        type="button"
        variant="secondary"
        className="self-start"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(message);
            setCopied(true);
          } catch {
            setCopied(false);
          }
        }}
      >
        <Copy aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
        {copied ? t('staff.copied') : t('staff.copy')}
      </Button>
    </div>
  );
}

export function CredentialsForm({
  action,
  submitLabel,
  submitVariant,
  confirmText,
  inline,
  resetOnSuccess,
  children,
}: Pick<ActionFormProps, 'action' | 'submitLabel' | 'submitVariant' | 'confirmText' | 'inline' | 'resetOnSuccess'> & {
  children?: ReactNode;
}) {
  return (
    <ActionForm
      action={action}
      submitLabel={submitLabel}
      submitVariant={submitVariant}
      confirmText={confirmText}
      inline={inline}
      resetOnSuccess={resetOnSuccess}
      renderSuccess={(data) => (data.password ? <CredentialsBox data={data} /> : null)}
    >
      {children}
    </ActionForm>
  );
}
