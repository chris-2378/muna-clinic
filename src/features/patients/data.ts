'use server';

/**
 * PATIENT DATA LAYER: the only file screens import for patient data.
 *
 * Real back-end (Chris). Every function re-checks the signed-in user and role
 * here, re-validates input (validation.ts), then calls a database function AS
 * THE USER (publishable key + session cookie). The database checks the role
 * again, applies RLS and writes the audit rows (FR-9.3, FR-9.4):
 *   getPatient -> 'view' · createPatient -> 'create' · updatePatient -> 'update'
 *   logPatientAccess('print') -> 'print' (server-only pathway, secret key).
 * Searches, lists and counts are not audited (Q16).
 */
import { recordPatientPrint } from '@/lib/audit/server-events';
import { getCurrentUser } from '@/features/auth/session';
import { canAccessPath, canEditPatient, canRegisterPatient } from '@/lib/nav';
import { createClient } from '@/lib/supabase/server';
import type {
  CreatePatientResult,
  DuplicateCheckOptions,
  LogPatientAccessResult,
  Patient,
  PatientAccessAction,
  PatientActionError,
  PatientInput,
  PatientSummary,
  Sex,
  UpdatePatientResult,
} from './types';
import { patientInputSchema } from './validation';

const SEARCH_MIN_LENGTH = 2;
const SEARCH_MAX_LENGTH = 100;
const SEARCH_LIMIT = 25;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Row = Record<string, unknown>;
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const strOrNull = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const sex = (v: unknown): Sex => (v === 'female' ? 'female' : 'male');

function toSummary(r: Row): PatientSummary {
  return {
    id: str(r.id),
    muna_id: str(r.muna_id),
    full_name: str(r.full_name),
    sex: sex(r.sex),
    date_of_birth: str(r.date_of_birth),
    dob_is_estimated: r.dob_is_estimated === true,
    phone: str(r.phone),
    address: str(r.address),
  };
}

function toPatient(r: Row): Patient {
  return {
    ...toSummary(r),
    created_at: str(r.created_at),
    created_by: str(r.created_by),
    next_of_kin_name: strOrNull(r.next_of_kin_name),
    next_of_kin_phone: strOrNull(r.next_of_kin_phone),
  };
}

/** Database error codes (see migrations) -> the screen's error codes. Never shows DB text. */
function fromDb(error: { code?: string } | null): PatientActionError {
  switch (error?.code) {
    case '22023':
      return { status: 'error', code: 'validation' };
    case '42501':
    case '28000':
      return { status: 'error', code: 'forbidden' };
    case 'P0002':
      return { status: 'error', code: 'not_found' };
    default:
      return { status: 'error', code: 'unknown' };
  }
}

function rpcInput(input: PatientInput) {
  return {
    p_full_name: input.full_name,
    p_sex: input.sex,
    p_date_of_birth: input.date_of_birth,
    p_dob_is_estimated: input.dob_is_estimated,
    p_phone: input.phone,
    p_address: input.address,
    p_next_of_kin_name: input.next_of_kin_name ?? undefined,
    p_next_of_kin_phone: input.next_of_kin_phone ?? undefined,
  };
}

/**
 * FR-1.4: by Muna ID (full or partial), phone (with or without +237) or name
 * (partial, accent-insensitive). Max 25, sorted by name.
 */
export async function searchPatients(query: string): Promise<PatientSummary[]> {
  const user = await getCurrentUser();
  if (!user || !canAccessPath(user.role, '/patients')) return [];
  const q = typeof query === 'string' ? query.trim() : '';
  if (q.length < SEARCH_MIN_LENGTH || q.length > SEARCH_MAX_LENGTH) return [];

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('search_patients', { p_query: q });
  if (error || !data) return [];
  return (data as Row[]).slice(0, SEARCH_LIMIT).map(toSummary);
}

/** The patient or null (not found, or not allowed). Writes one 'view' audit row (FR-9.4). */
export async function getPatient(id: string): Promise<Patient | null> {
  const user = await getCurrentUser();
  if (!user || typeof id !== 'string' || !UUID_RE.test(id)) return null;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('get_patient', { p_patient_id: id }).maybeSingle<Row>();
  if (error || !data) return null;
  return toPatient(data);
}

/**
 * FR-1.1, FR-1.2, FR-1.5 (decision 5). The duplicate check always runs in the
 * database. With confirmedNew, the patient is registered only if the possible
 * duplicates found now are confirmed; the database re-checks that exact set
 * under a lock, so a match that appears in between is shown again.
 */
export async function createPatient(
  input: PatientInput,
  options: DuplicateCheckOptions,
): Promise<CreatePatientResult> {
  const user = await getCurrentUser();
  if (!user || !canRegisterPatient(user.role)) return { status: 'error', code: 'forbidden' };
  const parsed = patientInputSchema.safeParse(input);
  if (!parsed.success) return { status: 'error', code: 'validation' };

  const supabase = await createClient();
  const args = rpcInput(parsed.data);
  let { data, error } = await supabase.rpc('create_patient', args);
  if (error) return fromDb(error);

  let result = (data ?? {}) as Row;
  if (result.status === 'duplicates' && options?.confirmedNew === true && Array.isArray(result.matches)) {
    const ids = (result.matches as Row[]).map((m) => str(m.id));
    ({ data, error } = await supabase.rpc('create_patient', { ...args, p_confirm_match_ids: ids }));
    if (error) return fromDb(error);
    result = (data ?? {}) as Row;
  }

  if (result.status === 'duplicates' && Array.isArray(result.matches)) {
    return { status: 'duplicates', matches: (result.matches as Row[]).map(toSummary) };
  }
  if (result.status === 'created') {
    return {
      status: 'created',
      patient: {
        ...parsed.data,
        id: str(result.id),
        muna_id: str(result.muna_id),
        created_at: str(result.created_at),
        created_by: str(result.created_by) || user.id,
      },
    };
  }
  return { status: 'error', code: 'unknown' };
}

/**
 * FR-1.6. Receptionist and Admin. The database replaces all editable fields
 * and writes one 'update' row listing the changed field names.
 * NOTE: the database does not re-check duplicates on edit (Q25), so
 * options.confirmedNew has no effect yet; see the integration notes.
 */
export async function updatePatient(
  id: string,
  input: PatientInput,
  options: DuplicateCheckOptions,
): Promise<UpdatePatientResult> {
  void options;
  const user = await getCurrentUser();
  if (!user || !canEditPatient(user.role)) return { status: 'error', code: 'forbidden' };
  if (typeof id !== 'string' || !UUID_RE.test(id)) return { status: 'error', code: 'not_found' };
  const parsed = patientInputSchema.safeParse(input);
  if (!parsed.success) return { status: 'error', code: 'validation' };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('update_patient', { p_patient_id: id, ...rpcInput(parsed.data) });
  if (error) return fromDb(error);
  const result = (data ?? {}) as Row;
  if (result.status !== 'updated') return { status: 'error', code: 'unknown' };
  return { status: 'updated', patient: toPatient(result) };
}

/**
 * Decision 6: the card is printed ONLY after { status: 'logged' } (FR-9.4, W7).
 * 'print' writes its audit row through the server-only pathway (Receptionist
 * and Admin, Q18). 'view', 'create' and 'update' are already written by the
 * database in getPatient / createPatient / updatePatient, so they are not
 * written twice here.
 */
export async function logPatientAccess(
  patientId: string,
  action: PatientAccessAction,
): Promise<LogPatientAccessResult> {
  const user = await getCurrentUser();
  if (!user) return { status: 'error', code: 'forbidden' };
  if (!(['view', 'create', 'update', 'print'] as const).includes(action)) return { status: 'error', code: 'validation' };
  if (typeof patientId !== 'string' || !UUID_RE.test(patientId)) return { status: 'error', code: 'not_found' };
  if (action !== 'print') return { status: 'logged' };

  if (!canRegisterPatient(user.role)) return { status: 'error', code: 'forbidden' };
  const { error } = await recordPatientPrint(user.id, patientId);
  if (error) return fromDb(error);
  return { status: 'logged' };
}

/** Counts for the dashboard (no patient data). Null when the role may not see patients. */
export interface PatientStats {
  total: number;
  registeredToday: number;
}

export async function getPatientStats(): Promise<PatientStats | null> {
  const user = await getCurrentUser();
  if (!user || !canAccessPath(user.role, '/patients')) return null;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('patient_stats').maybeSingle<Row>();
  if (error || !data) return null;
  return { total: Number(data.total) || 0, registeredToday: Number(data.registered_today) || 0 };
}

/** The newest registrations, for the registration desk (Receptionist, Admin). */
export async function listRecentPatients(limit = 5): Promise<PatientSummary[]> {
  const user = await getCurrentUser();
  if (!user || !canRegisterPatient(user.role)) return [];

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('list_recent_patients', {
    p_limit: Math.min(Math.max(Math.trunc(Number(limit)) || 5, 1), 10),
  });
  if (error || !data) return [];
  return (data as Row[]).map(toSummary);
}
