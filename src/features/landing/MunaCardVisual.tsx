import { QrCode } from '@/features/patients/QrCode';
import { cn } from '@/lib/cn';

/** Example ID only: the format from FR-1.2, never a real patient. */
export const EXAMPLE_MUNA_ID = 'SP-2026-00001';

export interface MunaCardLabels {
  clinic: string;
  title: string;
  idLabel: string;
  hint: string;
  qr: string;
}

/**
 * Picture of the printed Muna card (FR-1.3) for the landing page: clinic
 * name, the example Muna ID and its real QR code. Decorative glass styling;
 * the QR keeps a white quiet zone so it would still scan.
 */
export function MunaCardVisual({ labels, size = 'md', className }: { labels: MunaCardLabels; size?: 'sm' | 'md'; className?: string }) {
  const qr = size === 'sm' ? 72 : 104;
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-[1.75rem] bg-forest p-5 text-white shadow-[0_30px_60px_-20px_rgb(16_37_29/0.55)]',
        size === 'sm' ? 'w-[17.5rem]' : 'w-[19.5rem]',
        className,
      )}
    >
      {/* Light sweep and lime corner, for a printed-card feel */}
      <span aria-hidden="true" className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-lime/90" />
      <span aria-hidden="true" className="absolute -bottom-16 -left-10 h-40 w-40 rounded-full bg-white/10" />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-mint">{labels.clinic}</p>
          <p className={cn('font-display font-extrabold leading-tight', size === 'sm' ? 'text-lg' : 'text-2xl')}>{labels.title}</p>
        </div>
        <span aria-hidden="true" className="relative z-10 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-forest font-display text-lg font-extrabold text-lime ring-2 ring-white/30">
          M
        </span>
      </div>
      <div className="relative mt-5 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-mint">{labels.idLabel}</p>
          <p className={cn('whitespace-nowrap font-mono font-semibold', size === 'sm' ? 'text-base' : 'text-xl')}>{EXAMPLE_MUNA_ID}</p>
          <p className="mt-2 text-sm text-white">{labels.hint}</p>
        </div>
        <div className="overflow-hidden rounded-xl bg-white p-1">
          <QrCode value={EXAMPLE_MUNA_ID} label={labels.qr} size={qr} />
        </div>
      </div>
    </div>
  );
}
