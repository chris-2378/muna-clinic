import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ComponentPropsWithoutRef, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { ICON_STROKE } from './icons';

export type CardTone = 'white' | 'mist' | 'mint' | 'lime' | 'forest';

const TONE_CLASSES: Record<CardTone, string> = {
  white: 'border border-line bg-white text-ink',
  mist: 'bg-mist text-ink',
  mint: 'bg-mint text-ink',
  lime: 'bg-lime text-forest',
  forest: 'bg-forest text-white',
};

export interface CardProps extends ComponentPropsWithoutRef<'div'> {
  tone?: CardTone;
}

/** Flat card: 16px radius, flat colour, no heavy shadow. */
export function Card({ tone = 'white', className, ...props }: CardProps) {
  return (
    <div
      data-surface={tone === 'forest' ? 'forest' : undefined}
      className={cn('rounded-2xl p-6', TONE_CLASSES[tone], className)}
      {...props}
    />
  );
}

export type ShortcutTone = 'mist' | 'forest' | 'mint' | 'lime';

const SHORTCUT_CLASSES: Record<ShortcutTone, { card: string; bubble: string }> = {
  mist: { card: 'bg-mist text-forest', bubble: 'bg-forest text-white' },
  forest: { card: 'bg-forest text-white', bubble: 'bg-lime text-forest' },
  mint: { card: 'bg-mint text-forest', bubble: 'bg-forest text-white' },
  lime: { card: 'bg-lime text-forest', bubble: 'bg-forest text-lime' },
};

/** Tones in the order the dashboard row alternates them. */
export const SHORTCUT_TONES: readonly ShortcutTone[] = ['mist', 'forest', 'mint', 'lime'];

export interface ShortcutCardProps {
  href: string;
  /** Translated page name. */
  title: string;
  description?: ReactNode;
  icon: LucideIcon;
  tone?: ShortcutTone;
  className?: string;
}

/**
 * Dashboard shortcut: a big tappable card with a small solid icon at the top
 * left and a large heading at the bottom.
 */
export function ShortcutCard({ href, title, description, icon: Icon, tone = 'mist', className }: ShortcutCardProps) {
  const classes = SHORTCUT_CLASSES[tone];
  return (
    <Link
      href={href}
      className={cn(
        'flex min-h-44 flex-col justify-between gap-6 rounded-2xl p-5',
        'transition-transform duration-100 ease-out hover:-translate-y-0.5 active:scale-[0.98]',
        classes.card,
        className,
      )}
    >
      <span className={cn('inline-flex h-11 w-11 items-center justify-center rounded-full', classes.bubble)}>
        <Icon aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
      </span>
      <span className="flex flex-col gap-1">
        <span className="font-display text-2xl font-extrabold leading-tight">{title}</span>
        {description && <span className="text-base">{description}</span>}
      </span>
    </Link>
  );
}
