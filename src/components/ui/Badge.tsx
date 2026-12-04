import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { ICON_STROKE, STATUS_ICONS } from './icons';

export type BadgeVariant = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export interface BadgeProps {
  variant?: BadgeVariant;
  /** The badge text (translated). Required: colour alone never carries meaning (NFR-6). */
  children: ReactNode;
  /** Show the status icon. On by default for every variant except neutral. */
  showIcon?: boolean;
  className?: string;
}

// Success = forest on mint (brand). Other states: dark ink text on a soft tint,
// with the status colour on the border and icon. That keeps text contrast high
// on any background, including sand.
const VARIANT_CLASSES: Record<BadgeVariant, { badge: string; icon: string }> = {
  success: { badge: 'border-forest bg-mint text-forest', icon: 'text-forest' },
  warning: { badge: 'border-warning bg-warning-soft text-ink', icon: 'text-warning' },
  danger: { badge: 'border-danger bg-danger-soft text-ink', icon: 'text-danger' },
  info: { badge: 'border-info bg-info-soft text-ink', icon: 'text-info' },
  neutral: { badge: 'border-line bg-mist text-ink-muted', icon: 'text-ink-muted' },
};

/** Small status pill. */
export function Badge({ variant = 'neutral', children, showIcon, className }: BadgeProps) {
  const classes = VARIANT_CLASSES[variant];
  const Icon = variant === 'neutral' ? null : STATUS_ICONS[variant];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-0.5 text-sm font-semibold',
        classes.badge,
        className,
      )}
    >
      {Icon && showIcon !== false && (
        <Icon aria-hidden="true" strokeWidth={ICON_STROKE} className={cn('h-4 w-4', classes.icon)} />
      )}
      {children}
    </span>
  );
}
