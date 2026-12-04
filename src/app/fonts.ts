import { Bricolage_Grotesque, IBM_Plex_Mono, Plus_Jakarta_Sans } from 'next/font/google';

/*
 * Three fonts, self-hosted at build time by next/font (the tablets never call Google).
 * The "latin" subset already includes French accents (é è à ç ô œ) and keeps files small.
 * Bricolage and Jakarta are variable fonts: one file covers all weights.
 *
 * Usage in src/app/layout.tsx:  <html lang={locale} className={fontVariables}>
 * Tailwind classes: font-display / font-sans (default) / font-mono.
 */

/** Display: large headings only (login hero, greeting, page and empty-state titles). */
export const displayFont = Bricolage_Grotesque({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-bricolage',
});

/** Body and UI: everything else. */
export const sansFont = Plus_Jakarta_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-jakarta',
});

/** Data: Muna IDs, queue numbers, phones, quantities, lab values, dates in tables. */
export const monoFont = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: '500',
  display: 'swap',
  variable: '--font-plex-mono',
});

export const fontVariables = [displayFont.variable, sansFont.variable, monoFont.variable].join(' ');
