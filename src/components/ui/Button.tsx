import { LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import type { ComponentProps, ComponentPropsWithRef } from 'react';
import { cn } from '@/lib/cn';
import { ICON_STROKE } from './icons';

/**
 * primary   = forest, white text (main action)
 * accent    = lime, forest text (key call-to-action, e.g. "Register patient"; one per screen)
 * secondary = mint, forest text
 * danger    = red, white text (destructive only)
 * ghost     = no background (low-emphasis, e.g. "Cancel")
 * glass     = frosted white, forest text (landing page over colour and art)
 */
export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'danger' | 'ghost' | 'glass';
export type ButtonSize = 'md' | 'lg';

export interface ButtonProps extends ComponentPropsWithRef<'button'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner, disables the button and sets aria-busy. Keep the label as text. */
  loading?: boolean;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-forest text-white hover:bg-forest-dark',
  accent: 'bg-lime text-forest hover:brightness-95',
  secondary: 'bg-mint text-forest hover:brightness-95',
  danger: 'bg-danger text-white hover:brightness-90',
  ghost: 'bg-transparent text-forest hover:bg-mint',
  glass: 'glass text-forest hover:bg-white',
};

// min-h-11 = 44px touch target (NFR-5); buttons are 16px text minimum
const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: 'min-h-11 px-5 text-base',
  lg: 'min-h-13 px-7 text-lg',
};

/** The pill classes, shared by Button and ButtonLink. */
export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', fullWidth = false): string {
  return cn(
    'inline-flex min-w-11 items-center justify-center gap-2 rounded-full font-semibold',
    'transition-[transform,background-color,filter] duration-100 ease-out active:scale-[0.97]',
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    fullWidth && 'w-full',
  );
}

export interface ButtonLinkProps extends ComponentProps<typeof Link> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

/** A link that looks like a Button (navigation, e.g. "Register new patient"). */
export function ButtonLink({ variant = 'primary', size = 'md', fullWidth = false, className, ...props }: ButtonLinkProps) {
  return <Link className={cn(buttonClasses(variant, size, fullWidth), className)} {...props} />;
}

/** Pill button. Pressing scales it to 0.97 (CSS, under 100 ms; off with reduced motion). */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled,
  type = 'button',
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled === true || loading}
      aria-busy={loading || undefined}
      className={cn(
        buttonClasses(variant, size, fullWidth),
        'disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100',
        className,
      )}
      {...props}
    >
      {loading && <LoaderCircle className="h-5 w-5 animate-spin" strokeWidth={ICON_STROKE} aria-hidden="true" />}
      {children}
    </button>
  );
}
