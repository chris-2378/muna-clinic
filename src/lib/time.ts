/**
 * Single source of truth for clinic time.
 *
 * PROPOSED (pending confirmation, see docs/OPEN-QUESTIONS.md Q3):
 * the clinic timezone is Africa/Douala (UTC+1, no daylight saving).
 * All "today", "this year" and display formatting must go through this
 * module rather than using the server's or browser's local time, because
 * Vercel servers run in UTC.
 *
 * The database uses the same timezone for the Muna ID year (FR-1.2) and the
 * daily queue reset (FR-2.1); keep the two in sync if this ever changes.
 */
export const CLINIC_TIME_ZONE = "Africa/Douala";

function partsInClinicZone(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: CLINIC_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
  };
}

/** Today's date in the clinic as YYYY-MM-DD (for queries against date columns). */
export function clinicToday(now: Date = new Date()): string {
  const { year, month, day } = partsInClinicZone(now);
  return `${year}-${month}-${day}`;
}

/** The current year in the clinic. */
export function clinicYear(now: Date = new Date()): number {
  return Number(partsInClinicZone(now).year);
}

/** DD/MM/YYYY in clinic time (SRS L-4). */
export function formatClinicDate(date: Date): string {
  const { year, month, day } = partsInClinicZone(date);
  return `${day}/${month}/${year}`;
}

/** 24-hour HH:mm in clinic time (SRS L-4). */
export function formatClinicTime(date: Date): string {
  const { hour, minute } = partsInClinicZone(date);
  return `${hour}:${minute}`;
}

/**
 * DD/MM/YYYY for a calendar date from the database ("YYYY-MM-DD", e.g. date of
 * birth). No time-zone conversion: a date has no time. Returns the input
 * unchanged if it is not in that format.
 */
export function formatDateOnly(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : isoDate;
}

/** DD/MM/YYYY HH:mm in clinic time for a timestamp string (SRS L-4). */
export function formatClinicDateTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : `${formatClinicDate(d)} ${formatClinicTime(d)}`;
}
