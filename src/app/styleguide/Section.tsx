import type { ReactNode } from 'react';

/** Styleguide-only layout helpers. Dev page, so labels here are plain English. */
export function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-6 border-t border-line pt-10">
      <h2 id={`${id}-title`} className="font-display text-3xl font-extrabold text-forest">
        {title}
      </h2>
      {note && <p className="mt-1 max-w-3xl text-ink-muted">{note}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

export function Specimen({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="font-mono text-sm text-ink-muted">{label}</span>
      {children}
    </div>
  );
}
