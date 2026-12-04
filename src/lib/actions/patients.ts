"use server";

import { getSessionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { recordPatientPrint, type PrintCard } from "@/lib/audit/server-events";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { failFromDb } from "@/lib/actions/db-errors";
import type { Role } from "@/lib/auth/roles";

/**
 * Patient Server Actions (Agent.md checklist; SRS FR-1.x, FR-9.3, FR-9.4).
 *
 * Every action re-checks the session and role here (FR-9.3), then calls the
 * database function AS THE USER (publishable key + session cookie), where the
 * same checks, RLS and the audit rows are enforced again. Audit rows:
 *   getPatient -> 'view' · createPatient -> 'create' · updatePatient -> 'update'
 *   printPatientCard -> 'print' (server-only pathway).
 * searchPatients and duplicate lists are not audited (Q16).
 */

const WRITE_ROLES: readonly Role[] = ["receptionist", "admin"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export type PatientSummary = {
  id: string;
  munaId: string;
  fullName: string;
  sex: string;
  dateOfBirth: string; // YYYY-MM-DD
  phone: string;
};

export type Patient = PatientSummary & {
  address: string;
  nextOfKinName: string | null;
  nextOfKinPhone: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PatientInput = {
  fullName: string;
  sex: string;
  dateOfBirth: string; // YYYY-MM-DD
  phone: string;
  address: string;
  nextOfKinName?: string | null;
  nextOfKinPhone?: string | null;
};

export type DuplicateMatch = Pick<PatientSummary, "id" | "munaId" | "fullName" | "dateOfBirth" | "phone">;

export type CreatePatientResult =
  | { status: "created"; id: string; munaId: string }
  | { status: "duplicates"; matches: DuplicateMatch[] };

export type Visit = { id: string; visitDate: string; source: "live" | "paper"; occurredAt: string };

// ---------------------------------------------------------------- helpers

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");
const strOrNull = (v: unknown) => (typeof v === "string" ? v : null);

function toSummary(r: Row): PatientSummary {
  return {
    id: str(r.id),
    munaId: str(r.muna_id),
    fullName: str(r.full_name),
    sex: str(r.sex),
    dateOfBirth: str(r.date_of_birth),
    phone: str(r.phone),
  };
}

function toPatient(r: Row): Patient {
  return {
    ...toSummary(r),
    address: str(r.address),
    nextOfKinName: strOrNull(r.next_of_kin_name),
    nextOfKinPhone: strOrNull(r.next_of_kin_phone),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
  };
}

/** Shape and length checks; the database validates again (and decides). */
function validateInput(input: unknown): { value: PatientInput } | { fieldErrors: Record<string, string[]> } {
  const i = (input ?? {}) as Record<string, unknown>;
  const errors: Record<string, string[]> = {};
  const need = (key: keyof PatientInput, max: number) => {
    const v = i[key];
    if (typeof v !== "string" || v.trim() === "" || v.length > max) errors[key] = ["required"];
  };
  const optional = (key: keyof PatientInput, max: number) => {
    const v = i[key];
    if (v != null && (typeof v !== "string" || v.length > max)) errors[key] = ["invalid"];
  };
  need("fullName", 200);
  need("sex", 50);
  need("phone", 40);
  need("address", 300);
  optional("nextOfKinName", 200);
  optional("nextOfKinPhone", 40);
  const dob = i.dateOfBirth;
  if (typeof dob !== "string" || !DATE_RE.test(dob) || Number.isNaN(Date.parse(dob))) {
    errors.dateOfBirth = ["invalid"];
  }
  if (typeof i.phone === "string" && !/\d/.test(i.phone)) errors.phone = ["invalid"];
  if (Object.keys(errors).length) return { fieldErrors: errors };
  return {
    value: {
      fullName: i.fullName as string,
      sex: i.sex as string,
      dateOfBirth: dob as string,
      phone: i.phone as string,
      address: i.address as string,
      nextOfKinName: (i.nextOfKinName as string | null | undefined) ?? null,
      nextOfKinPhone: (i.nextOfKinPhone as string | null | undefined) ?? null,
    },
  };
}

// DB field names (VALIDATION detail) -> input field names.
const DB_FIELD: Record<string, string> = {
  full_name: "fullName",
  sex: "sex",
  date_of_birth: "dateOfBirth",
  phone: "phone",
  address: "address",
  next_of_kin_name: "nextOfKinName",
  next_of_kin_phone: "nextOfKinPhone",
};

function failFromDbPatient<T>(error: { code?: string; message?: string; details?: string | null }) {
  const result = failFromDb<T>(error);
  if (!result.ok && result.error.fieldErrors) {
    result.error.fieldErrors = Object.fromEntries(
      Object.entries(result.error.fieldErrors).map(([k, v]) => [DB_FIELD[k] ?? k, v]),
    );
  }
  return result;
}

// ---------------------------------------------------------------- actions

/** FR-1.4: name (partial, accent-insensitive), phone or Muna ID. All roles (Q23). */
export async function searchPatients(query: string): Promise<ActionResult<PatientSummary[]>> {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHENTICATED");
  if (typeof query !== "string" || query.trim().length < 2 || query.length > 100) {
    return fail("VALIDATION", { fieldErrors: { query: ["invalid"] } });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_patients", { p_query: query.trim() });
  if (error) return failFromDb(error);
  return ok(((data ?? []) as Row[]).map(toSummary));
}

/** Opens a patient record; writes one 'view' audit row (Q16). */
export async function getPatient(patientId: string): Promise<ActionResult<Patient>> {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHENTICATED");
  if (typeof patientId !== "string" || !UUID_RE.test(patientId)) return fail("NOT_FOUND");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_patient", { p_patient_id: patientId }).maybeSingle<Row>();
  if (error) return failFromDb(error);
  if (!data) return fail("NOT_FOUND");
  return ok(toPatient(data));
}

/**
 * FR-1.1, FR-1.2, FR-1.5. Receptionist and Admin.
 * First call without confirmMatchIds. If possible duplicates exist, nothing is
 * saved and they are returned; to register anyway ("confirm new patient"),
 * call again with exactly the returned match ids (Q26).
 */
export async function createPatient(
  input: PatientInput,
  confirmMatchIds?: string[],
): Promise<ActionResult<CreatePatientResult>> {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHENTICATED");
  if (!WRITE_ROLES.includes(user.role)) return fail("FORBIDDEN");

  const checked = validateInput(input);
  if ("fieldErrors" in checked) return fail("VALIDATION", { fieldErrors: checked.fieldErrors });
  if (confirmMatchIds !== undefined &&
      (!Array.isArray(confirmMatchIds) || confirmMatchIds.length > 50 || !confirmMatchIds.every((id) => UUID_RE.test(id)))) {
    return fail("VALIDATION", { fieldErrors: { confirmMatchIds: ["invalid"] } });
  }
  const v = checked.value;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_patient", {
    p_full_name: v.fullName,
    p_sex: v.sex,
    p_date_of_birth: v.dateOfBirth,
    p_phone: v.phone,
    p_address: v.address,
    p_next_of_kin_name: v.nextOfKinName ?? undefined,
    p_next_of_kin_phone: v.nextOfKinPhone ?? undefined,
    p_confirm_match_ids: confirmMatchIds,
  });
  if (error) return failFromDbPatient(error);

  const r = (data ?? {}) as Row;
  if (r.status === "created") return ok({ status: "created", id: str(r.id), munaId: str(r.muna_id) });
  if (r.status === "duplicates" && Array.isArray(r.matches)) {
    return ok({
      status: "duplicates",
      matches: (r.matches as Row[]).map((m) => ({
        id: str(m.id),
        munaId: str(m.muna_id),
        fullName: str(m.full_name),
        dateOfBirth: str(m.date_of_birth),
        phone: str(m.phone),
      })),
    });
  }
  return fail("INTERNAL");
}

/** FR-1.6. Receptionist and Admin; replaces all editable fields (no duplicate check, Q25). */
export async function updatePatient(patientId: string, input: PatientInput): Promise<ActionResult<{ id: string }>> {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHENTICATED");
  if (!WRITE_ROLES.includes(user.role)) return fail("FORBIDDEN");
  if (typeof patientId !== "string" || !UUID_RE.test(patientId)) return fail("NOT_FOUND");

  const checked = validateInput(input);
  if ("fieldErrors" in checked) return fail("VALIDATION", { fieldErrors: checked.fieldErrors });
  const v = checked.value;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("update_patient", {
    p_patient_id: patientId,
    p_full_name: v.fullName,
    p_sex: v.sex,
    p_date_of_birth: v.dateOfBirth,
    p_phone: v.phone,
    p_address: v.address,
    p_next_of_kin_name: v.nextOfKinName ?? undefined,
    p_next_of_kin_phone: v.nextOfKinPhone ?? undefined,
  });
  if (error) return failFromDbPatient(error);
  return ok({ id: str((data as Row | null)?.id) });
}

/** FR-1.3 / FR-9.4: data for the printed card; writes one 'print' row (Q18: Receptionist, Admin). */
export async function printPatientCard(patientId: string): Promise<ActionResult<PrintCard>> {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHENTICATED");
  if (!WRITE_ROLES.includes(user.role)) return fail("FORBIDDEN");
  if (typeof patientId !== "string" || !UUID_RE.test(patientId)) return fail("NOT_FOUND");

  const { data, error } = await recordPatientPrint(user.id, patientId);
  if (error) return failFromDb(error);
  return data ? ok(data) : fail("NOT_FOUND");
}

/** Visit history for the patient record page (not audited, Q24). */
export async function listPatientVisits(patientId: string): Promise<ActionResult<Visit[]>> {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHENTICATED");
  if (typeof patientId !== "string" || !UUID_RE.test(patientId)) return fail("NOT_FOUND");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_patient_visits", { p_patient_id: patientId });
  if (error) return failFromDb(error);
  return ok(
    ((data ?? []) as Row[]).map((r) => ({
      id: str(r.id),
      visitDate: str(r.visit_date),
      source: r.source === "paper" ? "paper" : "live",
      occurredAt: str(r.occurred_at),
    })),
  );
}
