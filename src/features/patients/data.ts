'use server';

/**
 * PATIENT DATA LAYER: the only file screens import for patient data.
 *
 * Today: an in-memory MOCK with the agreed signatures (CLAUDE.md decision 5).
 * Chris's back-end is not ready, so EVERY function below is a mock marked
 * TODO(Chris). Switching to real data = replace each body with a call to his
 * Server Action (or re-export it). No screen needs to change.
 *
 * What the mock already does like the real thing: the signed-in user and role
 * come from src/features/auth/session.ts, create/update check the role
 * (Receptionist/Admin, FR-1.6), the server re-validates every input, and an
 * audit entry is recorded for search, view, create, update and print (FR-9.4),
 * in memory only. Data resets when the dev server restarts.
 */
import { todayInClinic } from '@/lib/dates';
import { getCurrentUser } from '@/features/auth/session';
import { canAccessPath, canEditPatient, canRegisterPatient } from '@/lib/nav';
import { MOCK_PATIENTS } from './mock-data';
import type {
  CreatePatientResult,
  DuplicateCheckOptions,
  LogPatientAccessResult,
  Patient,
  PatientAccessAction,
  PatientAuditAction,
  PatientInput,
  PatientSummary,
  UpdatePatientResult,
} from './types';
import { patientInputSchema } from './validation';

const SEARCH_MIN_LENGTH = 2;
const SEARCH_LIMIT = 25;
const MOCK_DELAY_MS = 250; // makes loading states visible during development

interface MockStore {
  patients: Patient[];
  accessLog: Array<{ patientId: string | null; action: PatientAuditAction; userId: string; at: string }>;
}

// Kept on globalThis so hot reload in `next dev` does not wipe new patients.
const globalForMock = globalThis as typeof globalThis & { __munaPatientMock?: MockStore };

function store(): MockStore {
  globalForMock.__munaPatientMock ??= {
    patients: MOCK_PATIENTS.map((patient) => ({ ...patient })),
    accessLog: [],
  };
  return globalForMock.__munaPatientMock;
}

function delay(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));
}

/** Lower-case, accents removed, spaces collapsed: "Ngwà  MIRABEL" -> "ngwa mirabel". */
function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function toSummary(patient: Patient): PatientSummary {
  const { id, muna_id, full_name, sex, date_of_birth, dob_is_estimated, phone, address } = patient;
  return { id, muna_id, full_name, sex, date_of_birth, dob_is_estimated, phone, address };
}

/** Mock audit_logs row. Never stores the search text or any patient data. */
function record(patientId: string | null, action: PatientAuditAction, userId: string): void {
  store().accessLog.push({ patientId, action, userId, at: new Date().toISOString() });
}

/** FR-1.5: same name + date of birth, or same phone. */
function findDuplicates(input: PatientInput, excludeId?: string): PatientSummary[] {
  const name = fold(input.full_name);
  return store()
    .patients.filter(
      (p) =>
        p.id !== excludeId &&
        ((fold(p.full_name) === name && p.date_of_birth === input.date_of_birth) || p.phone === input.phone),
    )
    .map(toSummary);
}

function nextMunaId(): string {
  const prefix = `SP-${todayInClinic().slice(0, 4)}-`;
  const highest = store()
    .patients.filter((p) => p.muna_id.startsWith(prefix))
    .reduce((max, p) => Math.max(max, Number(p.muna_id.slice(prefix.length))), 0);
  return `${prefix}${String(highest + 1).padStart(5, '0')}`;
}

/**
 * TODO(Chris): replace with his searchPatients(query) Server Action:
 *   - same signature and return type (PatientSummary[], max 25, sorted by name)
 *   - accent-insensitive name search (unaccent), phone with or without +237,
 *     Muna ID (full or partial)
 *   - RLS: Admin, Receptionist, Nurse, Doctor only
 *   - one audit_logs row per search (action "search", no search text, no patient data)
 *
 * FR-1.4: by Muna ID ("SP-2026-00001", partial allowed), phone (any 3+ digits),
 * or name (partial, accent-insensitive, words in any order).
 */
export async function searchPatients(query: string): Promise<PatientSummary[]> {
  await delay();
  const user = await getCurrentUser();
  if (!user || !canAccessPath(user.role, '/patients')) return [];
  const q = typeof query === 'string' ? query.trim() : '';
  if (q.length < SEARCH_MIN_LENGTH) return [];
  record(null, 'search', user.id);

  const patients = store().patients;
  let matches: Patient[];

  if (/^sp-/i.test(q)) {
    const id = q.toUpperCase();
    matches = patients.filter((p) => p.muna_id.includes(id));
  } else if (/^[+\d\s().-]+$/.test(q)) {
    const digits = q.replace(/\D/g, '').replace(/^(?:00)?237(?=\d{9}$)/, '');
    matches = digits.length >= 3 ? patients.filter((p) => p.phone.includes(digits)) : [];
  } else {
    const words = fold(q).split(' ');
    matches = patients.filter((p) => {
      const name = fold(p.full_name);
      return words.every((word) => name.includes(word));
    });
  }

  return matches
    .sort((a, b) => a.full_name.localeCompare(b.full_name, 'fr'))
    .slice(0, SEARCH_LIMIT)
    .map(toSummary);
}

/**
 * TODO(Chris): replace with his getPatient(id) Server Action: returns the
 * patient or null (not found, or hidden by RLS), and writes a "view" audit_logs
 * row (FR-9.4). Lab, Pharmacy and Cashier get demographics only (decision 9).
 */
export async function getPatient(id: string): Promise<Patient | null> {
  await delay();
  const user = await getCurrentUser();
  if (!user) return null;
  const patient = store().patients.find((p) => p.id === id);
  if (!patient) return null;
  record(patient.id, 'view', user.id);
  return { ...patient };
}

/**
 * TODO(Chris): replace with his createPatient(input, { confirmedNew }) Server Action:
 *   - role check (Receptionist/Admin), zod re-validation (validation.ts)
 *   - FR-1.5 duplicate check (same accent-folded name + date of birth, or same
 *     phone) ALWAYS runs on the server: { status: 'duplicates', matches } unless confirmedNew
 *   - Muna ID from the database function (SP-YYYY-NNNNN, sequential, never reused)
 *   - insert + "create" audit_logs row, then { status: 'created', patient }
 *   - errors as { status: 'error', code: 'validation' | 'forbidden' | 'not_found' | 'unknown' }
 *
 * Decision 5: duplicates are returned unless confirmedNew is true. The server always re-checks.
 */
export async function createPatient(
  input: PatientInput,
  options: DuplicateCheckOptions,
): Promise<CreatePatientResult> {
  await delay();
  const user = await getCurrentUser();
  if (!user || !canRegisterPatient(user.role)) return { status: 'error', code: 'forbidden' };
  const parsed = patientInputSchema.safeParse(input);
  if (!parsed.success) return { status: 'error', code: 'validation' };

  const matches = findDuplicates(parsed.data);
  if (matches.length > 0 && options?.confirmedNew !== true) return { status: 'duplicates', matches };

  const patient: Patient = {
    ...parsed.data,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
    muna_id: nextMunaId(),
    created_by: user.id,
  };
  store().patients.push(patient);
  record(patient.id, 'create', user.id);
  return { status: 'created', patient: { ...patient } };
}

/**
 * TODO(Chris): replace with his updatePatient(id, input, { confirmedNew }) Server Action:
 * role check (Receptionist/Admin, FR-1.6), re-validation, duplicate re-check
 * when name, date of birth or phone change, update + "update" audit_logs row,
 * then { status: 'updated', patient }.
 *
 * Decision 5: duplicate check runs again when name, date of birth or phone changes.
 */
export async function updatePatient(
  id: string,
  input: PatientInput,
  options: DuplicateCheckOptions,
): Promise<UpdatePatientResult> {
  await delay();
  const user = await getCurrentUser();
  if (!user || !canEditPatient(user.role)) return { status: 'error', code: 'forbidden' };
  const parsed = patientInputSchema.safeParse(input);
  if (!parsed.success) return { status: 'error', code: 'validation' };

  const patients = store().patients;
  const index = patients.findIndex((p) => p.id === id);
  const existing = patients[index];
  if (!existing) return { status: 'error', code: 'not_found' };

  const identityChanged =
    fold(existing.full_name) !== fold(parsed.data.full_name) ||
    existing.date_of_birth !== parsed.data.date_of_birth ||
    existing.phone !== parsed.data.phone;

  if (identityChanged && options?.confirmedNew !== true) {
    const matches = findDuplicates(parsed.data, id);
    if (matches.length > 0) return { status: 'duplicates', matches };
  }

  const updated: Patient = { ...existing, ...parsed.data };
  patients[index] = updated;
  record(id, 'update', user.id);
  return { status: 'updated', patient: { ...updated } };
}

/**
 * TODO(Chris): replace with his logPatientAccess(patientId, "print") Server
 * Action (decision 6): writes the audit_logs row and returns { status: 'logged' }.
 * The card is printed ONLY after { status: 'logged' } (FR-9.4, W7).
 */
export async function logPatientAccess(
  patientId: string,
  action: PatientAccessAction,
): Promise<LogPatientAccessResult> {
  await delay();
  const user = await getCurrentUser();
  if (!user) return { status: 'error', code: 'forbidden' };
  if (!(['view', 'create', 'update', 'print'] as const).includes(action)) return { status: 'error', code: 'validation' };
  if (!store().patients.some((p) => p.id === patientId)) return { status: 'error', code: 'not_found' };
  record(patientId, action, user.id);
  return { status: 'logged' };
}

/** Counts for the dashboard (no patient data). Null when the role may not see patients. */
export interface PatientStats {
  total: number;
  registeredToday: number;
}

/**
 * TODO(Chris): two count queries under RLS (patients visible to the role):
 *   select count(*) from patients; and the same where created_at is today (Africa/Douala).
 * Counts only: no audit row needed (no patient is viewed).
 */
export async function getPatientStats(): Promise<PatientStats | null> {
  const user = await getCurrentUser();
  if (!user || !canAccessPath(user.role, '/patients')) return null;
  const today = todayInClinic();
  const patients = store().patients;
  return {
    total: patients.length,
    registeredToday: patients.filter((p) => todayInClinic(new Date(p.created_at)) === today).length,
  };
}

/**
 * TODO(Chris): the newest patients (created_at desc, limit), Receptionist and
 * Admin only (the registration desk), with one "search" audit_logs row for the list.
 */
export async function listRecentPatients(limit = 5): Promise<PatientSummary[]> {
  const user = await getCurrentUser();
  if (!user || !canRegisterPatient(user.role)) return [];
  record(null, 'search', user.id);
  return [...store().patients]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, Math.min(Math.max(limit, 1), 10))
    .map(toSummary);
}
