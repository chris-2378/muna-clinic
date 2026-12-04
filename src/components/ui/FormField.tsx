'use client';

import { OctagonAlert } from 'lucide-react';
import { useId } from 'react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { ICON_STROKE } from './icons';

/** Props FormField passes to its control so label, hint and error are linked. */
export interface FieldControlProps {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
  'aria-required'?: true;
}

export interface FormFieldProps {
  label: ReactNode;
  /** Render prop: spread the props onto Input/Select, e.g. {(field) => <Input {...field} />}. */
  children: (control: FieldControlProps) => ReactNode;
  hint?: ReactNode;
  /** Already-translated error message. */
  error?: string;
  required?: boolean;
  /** Translated "(optional)" text, shown for optional fields. */
  optionalText?: string;
  /** Use a fixed id instead of a generated one (e.g. to focus the first invalid field). */
  id?: string;
  className?: string;
}

/** Label above the field, hint under the label, error (icon + text) under the field. */
export function FormField({
  label,
  children,
  hint,
  error,
  required = false,
  optionalText,
  id,
  className,
}: FormFieldProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const hintId = `${controlId}-hint`;
  const errorId = `${controlId}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={controlId} className="text-base font-semibold text-ink">
        {label}
        {required && (
          <span aria-hidden="true" className="ml-0.5 text-danger">
            *
          </span>
        )}
        {!required && optionalText && <span className="ml-1.5 font-normal text-ink-muted">{optionalText}</span>}
      </label>

      {hint && (
        <p id={hintId} className="text-base text-ink-muted">
          {hint}
        </p>
      )}

      {children({
        id: controlId,
        'aria-describedby': describedBy || undefined,
        'aria-invalid': error ? true : undefined,
        'aria-required': required ? true : undefined,
      })}

      {error && (
        <p id={errorId} className="flex items-start gap-1.5 text-base font-medium text-danger">
          <OctagonAlert aria-hidden="true" strokeWidth={ICON_STROKE} className="mt-0.5 h-5 w-5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
