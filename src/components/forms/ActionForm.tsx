'use client';

/**
 * A form posting to a Server Action (useActionState). Shows the translated
 * result: errors under "errors.<code>", success under the key the action
 * returns. Works without JavaScript too (progressive enhancement).
 */
import { useTranslations } from 'next-intl';
import { useActionState, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { AlertBanner, Button } from '@/components/ui';
import type { ButtonVariant } from '@/components/ui';
import { IDLE } from '@/lib/actions/form-state';
import type { FormState } from '@/lib/actions/form-state';
import { cn } from '@/lib/cn';

type Translate = (key: string, values?: Record<string, string | number>) => string;

export interface ActionFormProps {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  children?: ReactNode;
  submitLabel?: string;
  submitVariant?: ButtonVariant;
  /** Clear the inputs after a successful submit. */
  resetOnSuccess?: boolean;
  /** Ask before submitting (translated text). */
  confirmText?: string;
  className?: string;
  /** Lay the submit button beside the fields instead of under them. */
  inline?: boolean;
  /** Extra content shown after a success (e.g. a temporary password), from the action's data. */
  renderSuccess?: (data: Record<string, string | number | boolean | null>) => ReactNode;
}

export function ActionForm({
  action,
  children,
  submitLabel,
  submitVariant = 'primary',
  resetOnSuccess = false,
  confirmText,
  className,
  inline = false,
  renderSuccess,
}: ActionFormProps) {
  const t = useTranslations() as unknown as Translate;
  const [state, formAction, pending] = useActionState(action, IDLE);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.status === 'ok' && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form
      ref={ref}
      action={formAction}
      onSubmit={(event) => {
        if (confirmText && !window.confirm(confirmText)) event.preventDefault();
      }}
      className={cn(inline ? 'flex flex-wrap items-end gap-3' : 'flex flex-col gap-4', className)}
    >
      {children}
      {submitLabel && (
        <Button type="submit" variant={submitVariant} loading={pending} className={inline ? '' : 'self-start'}>
          {submitLabel}
        </Button>
      )}
      {state.status === 'error' && (
        <AlertBanner variant="danger" className={inline ? 'basis-full' : undefined}>
          {t(`errors.${state.code}`)}
        </AlertBanner>
      )}
      {state.status === 'ok' && state.key && (
        <AlertBanner variant="success" className={inline ? 'basis-full' : undefined}>
          {t(state.key, state.values)}
        </AlertBanner>
      )}
      {state.status === 'ok' && state.data && renderSuccess?.(state.data)}
    </form>
  );
}

/** One-button form (e.g. "Mark sample taken"): hidden fields + a button. */
export function ActionButton({
  action,
  fields,
  label,
  variant = 'secondary',
  confirmText,
}: {
  action: ActionFormProps['action'];
  fields: Record<string, string>;
  label: string;
  variant?: ButtonVariant;
  confirmText?: string;
}) {
  return (
    <ActionForm action={action} submitLabel={label} submitVariant={variant} confirmText={confirmText} inline>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
    </ActionForm>
  );
}
