import { cn } from '@/lib/cn';

/** Eyebrow + h2 used by every landing section. */
export function SectionHeading({
  id,
  eyebrow,
  title,
  intro,
  onForest = false,
  className,
}: {
  id: string;
  eyebrow: string;
  title: string;
  intro?: string;
  onForest?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex max-w-3xl flex-col gap-3', className)}>
      <p className={cn('text-sm font-bold uppercase tracking-[0.14em]', onForest ? 'text-lime' : 'text-forest')}>{eyebrow}</p>
      <h2
        id={id}
        className={cn(
          'font-display text-[clamp(2.25rem,4.5vw,3.75rem)] font-extrabold leading-[1.02] tracking-tight',
          onForest ? 'text-white' : 'text-forest',
        )}
      >
        {title}
      </h2>
      {intro && <p className={cn('text-lg', onForest ? 'text-white' : 'text-ink-muted')}>{intro}</p>}
    </div>
  );
}
