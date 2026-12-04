/**
 * Calendar helpers. All "today" logic uses the clinic's time zone, not the
 * server's (Vercel runs in UTC; Bamenda is UTC+1 all year).
 * Dates of birth are plain ISO dates ("YYYY-MM-DD"), never Date objects,
 * so they cannot shift by a day across time zones.
 */
export const CLINIC_TIME_ZONE = 'Africa/Douala';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface DateParts {
  year: number;
  month: number; // 1-12
  day: number;
}

/** Parses "YYYY-MM-DD" and rejects impossible dates such as 2026-02-30. */
export function parseIsoDate(value: string): DateParts | null {
  const match = ISO_DATE.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function isValidIsoDate(value: string): boolean {
  return parseIsoDate(value) !== null;
}

/** Year, month, day, hour and minute of an instant, as seen in the clinic. */
export function clinicDateTimeParts(instant: Date): DateParts & { hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: CLINIC_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((part) => part.type === type)?.value ?? NaN);
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
  };
}

export function toIsoDate({ year, month, day }: DateParts): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Today's date in the clinic, as "YYYY-MM-DD". */
export function todayInClinic(now: Date = new Date()): string {
  return toIsoDate(clinicDateTimeParts(now));
}

export interface Age {
  /** Completed years. */
  years: number;
  /** Completed months in total (useful for babies under 1 year). */
  totalMonths: number;
}

/**
 * Age on `onDate` for someone born on `birthDate` (both "YYYY-MM-DD").
 * Returns null for invalid dates. Can be negative if birthDate is in the future.
 */
export function calculateAge(birthDate: string, onDate: string = todayInClinic()): Age | null {
  const birth = parseIsoDate(birthDate);
  const on = parseIsoDate(onDate);
  if (!birth || !on) return null;

  let totalMonths = (on.year - birth.year) * 12 + (on.month - birth.month);
  if (on.day < birth.day) totalMonths -= 1;
  return { years: Math.floor(totalMonths / 12), totalMonths };
}

/** Decision 3: an estimated age is stored as 1 January of the estimated birth year. */
export function estimatedAgeToBirthDate(ageYears: number, today: string = todayInClinic()): string {
  const current = parseIsoDate(today);
  if (!current) throw new Error(`Invalid date: ${today}`);
  return toIsoDate({ year: current.year - ageYears, month: 1, day: 1 });
}
