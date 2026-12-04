import type { ComponentPropsWithRef } from 'react';
import { cn } from '@/lib/cn';

export interface InputProps extends ComponentPropsWithRef<'input'> {
  /** Error state. Also turned on by aria-invalid (as set by FormField). */
  invalid?: boolean;
  /** IBM Plex Mono, for values staff must read exactly (phone, Muna ID, quantities). */
  mono?: boolean;
}

/** shared by Input and Select */
export function fieldClasses(isInvalid: boolean): string {
  return cn(
    'block min-h-12 w-full rounded-xl bg-white px-4 py-2 text-base text-ink',
    'placeholder:text-ink-muted disabled:cursor-not-allowed disabled:bg-mist',
    'focus:border-forest',
    // The error state uses a thicker border as well as colour (NFR-6)
    isInvalid ? 'border-2 border-danger' : 'border border-line-strong',
  );
}

export function isAriaInvalid(value: unknown): boolean {
  return value === true || value === 'true';
}

/** Text-like input. Use inside FormField so it gets a label, hint and error. */
export function Input({ invalid, mono = false, className, ...props }: InputProps) {
  const isInvalid = invalid ?? isAriaInvalid(props['aria-invalid']);
  return (
    <input
      aria-invalid={isInvalid || undefined}
      className={cn(fieldClasses(isInvalid), mono && 'font-mono', className)}
      {...props}
    />
  );
}
