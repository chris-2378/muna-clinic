/**
 * Display formats from SRS L-4: dates DD/MM/YYYY, 24-hour time, amounts in
 * XAF without decimals ("5 000 XAF"). All times are shown in clinic time.
 * Words such as "yrs" come from the translation files, never from here (L-2).
 */
import { calculateAge, clinicDateTimeParts, parseIsoDate } from './dates';

/** Non-breaking space: keeps "5 000 XAF" and "+237 677 000 111" on one line. */
export const NBSP = ' ';

const pad2 = (n: number): string => String(n).padStart(2, '0');

function toInstant(value: string | Date): Date | null {
  const instant = value instanceof Date ? value : new Date(value);
  return Number.isNaN(instant.getTime()) ? null : instant;
}

/**
 * "12/03/1994". Accepts a plain date ("1994-03-12", formatted as-is, no time
 * zone shift) or a timestamp / Date (converted to clinic time first).
 * Returns "" for invalid input so a bad value never crashes a page.
 */
export function formatDate(value: string | Date): string {
  if (typeof value === 'string') {
    const plain = parseIsoDate(value);
    if (plain) return `${pad2(plain.day)}/${pad2(plain.month)}/${plain.year}`;
  }
  const instant = toInstant(value);
  if (!instant) return '';
  const { day, month, year } = clinicDateTimeParts(instant);
  return `${pad2(day)}/${pad2(month)}/${year}`;
}

/** "14:05" (24-hour, clinic time). */
export function formatTime(value: string | Date): string {
  const instant = toInstant(value);
  if (!instant) return '';
  const { hour, minute } = clinicDateTimeParts(instant);
  return `${pad2(hour)}:${pad2(minute)}`;
}

/** "12/03/2026 14:05". */
export function formatDateTime(value: string | Date): string {
  const date = formatDate(value);
  const time = formatTime(value);
  return date && time ? `${date} ${time}` : '';
}

/** 5000 -> "5 000 XAF" (rounded, no decimals, non-breaking spaces). */
export function formatXAF(amount: number): string {
  const rounded = Math.round(amount);
  const digits = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return `${rounded < 0 ? '-' : ''}${digits}${NBSP}XAF`;
}

/** "+237677000111" -> "+237 677 000 111". Anything else is returned unchanged. */
export function formatPhone(phone: string): string {
  const match = /^\+237(\d{3})(\d{3})(\d{3})$/.exec(phone);
  return match ? `+237${NBSP}${match[1]}${NBSP}${match[2]}${NBSP}${match[3]}` : phone;
}

/** The message keys formatAge needs, under the "format" namespace. */
export type AgeMessageKey = 'ageYears' | 'ageYearsEstimated' | 'ageMonths';

/** Matches next-intl's `useTranslations('format')` / `getTranslations('format')`. */
export type AgeTranslator = (key: AgeMessageKey, values: { count: number }) => string;

/**
 * "34 yrs", "~34 yrs (est.)" or "5 months" (babies under 1 year), in the
 * current language. Estimated ages are always shown in years.
 */
export function formatAge(
  birthDate: string,
  isEstimated: boolean,
  t: AgeTranslator,
  today?: string,
): string {
  const age = calculateAge(birthDate, today);
  if (!age || age.totalMonths < 0) return '';
  if (isEstimated) return t('ageYearsEstimated', { count: age.years });
  if (age.years < 1) return t('ageMonths', { count: age.totalMonths });
  return t('ageYears', { count: age.years });
}
