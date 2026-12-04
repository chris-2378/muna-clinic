import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { StatusVariant } from './icons';
import { ICON_STROKE, STATUS_ICONS } from './icons';

type DismissProps =
  | { onDismiss: () => void; /** Translated label for the close button. */ dismissLabel: string }
  | { onDismiss?: undefined; dismissLabel?: undefined };

export type AlertBannerProps = DismissProps & {
  variant: StatusVariant;
  title?: ReactNode;
  children?: ReactNode;
  /** Optional action, e.g. a "Try again" Button. */
  action?: ReactNode;
  className?: string;
};

const VARIANT_CLASSES: Record<StatusVariant, { box: string; icon: string }> = {
  success: { box: 'border-forest bg-mint', icon: 'text-forest' },
  warning: { box: 'border-warning bg-warning-soft', icon: 'text-warning' },
  danger: { box: 'border-danger bg-danger-soft', icon: 'text-danger' },
  info: { box: 'border-info bg-info-soft', icon: 'text-info' },
};

/**
 * Page-level message (errors, warnings, confirmations). Always an icon and text,
 * in ink so it reads well on every tint. Danger/warning are announced at once
 * (role="alert"); success/info politely (role="status").
 */
export function AlertBanner({
  variant,
  title,
  children,
  action,
  onDismiss,
  dismissLabel,
  className,
}: AlertBannerProps) {
  const classes = VARIANT_CLASSES[variant];
  const Icon = STATUS_ICONS[variant];

  return (
    <div
      role={variant === 'danger' || variant === 'warning' ? 'alert' : 'status'}
      className={cn('flex items-start gap-3 rounded-2xl border p-4 text-ink', classes.box, className)}
    >
      <Icon aria-hidden="true" strokeWidth={ICON_STROKE} className={cn('mt-0.5 h-6 w-6 shrink-0', classes.icon)} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {title && <p className="font-bold">{title}</p>}
        {children && <div className="text-base">{children}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink hover:bg-white/60"
        >
          <X aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}
