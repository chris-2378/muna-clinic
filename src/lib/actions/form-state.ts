/**
 * Result of a form Server Action (used with useActionState). Screens show
 * translated messages only: `key` is a translation key, `code` a key under
 * "errors". Database text is never shown (L-2, NFR-7).
 */
export type FormState =
  | { status: 'idle' }
  | { status: 'ok'; key?: string; values?: Record<string, string | number>; data?: Record<string, string | number | boolean | null> }
  | { status: 'error'; code: string };

export const IDLE: FormState = { status: 'idle' };

/** Detail values the database sends with a VALIDATION or FORBIDDEN error that have their own message. */
const DETAILS = new Set([
  'priority', 'vitals', 'vitals_range', 'status', 'diagnoses', 'outcome', 'tests', 'value', 'reason', 'file',
  'boxes', 'batch_no', 'expiry_date', 'expiry_mismatch', 'quantity', 'items', 'consultation', 'not_author',
  'note', 'times', 'forms_used', 'occurred_at', 'session_closed', 'backlog', 'protected_account', 'last_admin',
  'not_expired', 'drug', 'full_name', 'role', 'notes', 'query', 'profile', 'photo',
]);

export function errorKey(error: { code?: string; details?: string | null } | null | undefined): string {
  const detail = error?.details ?? '';
  switch (error?.code) {
    case '28000':
    case 'PGRST301':
      return 'unauthenticated';
    case '42501':
      return DETAILS.has(detail) ? detail : 'forbidden';
    case '22023':
      return DETAILS.has(detail) ? detail : 'validation';
    case 'P0002':
      return 'notFound';
    case '23505':
      return 'duplicate';
    case '54000':
      return 'queueFull';
    default:
      return 'unknown';
  }
}

export function fromDb(error: { code?: string; details?: string | null } | null | undefined): FormState {
  return { status: 'error', code: errorKey(error) };
}

export function formError(code: string): FormState {
  return { status: 'error', code };
}

/* ---------- FormData readers (server side) ---------- */

export function text(fd: FormData, name: string): string {
  const v = fd.get(name);
  return typeof v === 'string' ? v.trim() : '';
}

export function optionalText(fd: FormData, name: string): string | undefined {
  const v = text(fd, name);
  return v === '' ? undefined : v;
}

export function int(fd: FormData, name: string): number | undefined {
  const v = text(fd, name);
  if (!/^-?\d{1,9}$/.test(v)) return undefined;
  return Number(v);
}

export function decimal(fd: FormData, name: string): number | undefined {
  const v = text(fd, name).replace(',', '.');
  if (!/^-?\d{1,6}(\.\d{1,2})?$/.test(v)) return undefined;
  return Number(v);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID_RE.test(v);
}

export function uuid(fd: FormData, name: string): string | undefined {
  const v = text(fd, name);
  return isUuid(v) ? v : undefined;
}

/** "2026-12-04T09:30" from <input type="datetime-local">, read as clinic time (Africa/Douala, UTC+1, no DST). */
export function clinicDateTime(fd: FormData, name: string): string | undefined {
  const v = text(fd, name);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return undefined;
  const d = new Date(`${v}:00+01:00`);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}
