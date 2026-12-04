import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface EmptyStateProps {
  /** A character from components/illustrations, e.g. <Receptionist pose="search" size={180} />. */
  illustration?: ReactNode;
  /** Translated title (display font). */
  title: ReactNode;
  /** Translated explanation of what to do next. */
  children?: ReactNode;
  /** Optional next step, e.g. a "Register new patient" Button. */
  action?: ReactNode;
  className?: string;
}

/** "Nothing here" message: friendly character, big title, next step. */
export function EmptyState({ illustration, title, children, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center gap-3 px-4 py-8 text-center', className)}>
      {illustration}
      <h2 className="font-display text-3xl font-extrabold leading-tight text-forest">{title}</h2>
      {children && <div className="max-w-md text-base text-ink-muted">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
