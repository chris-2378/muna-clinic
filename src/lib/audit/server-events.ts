import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Audit events that only the server may write (rev 3 decision), recorded
 * through the server-only database functions with the secret key:
 *   - access_denied (Q5, W2): who, which route pattern, which kind of entity.
 *   - print (FR-9.4, Q18): see printPatientCard in src/lib/actions/patients.ts.
 *
 * Callers MUST pass the id of the user verified from the session cookie
 * (getSessionUser), never an id taken from the request. The secret key never
 * leaves the server (src/lib/supabase/admin.ts imports "server-only").
 */

export type AuditEntity =
  | "patient"
  | "visit"
  | "queue_entry"
  | "profile"
  | "lab_request"
  | "lab_result"
  | "prescription"
  | "drug"
  | "alert"
  | "downtime_session";

/** Best effort: a failed security-event write must not reveal anything to the user. */
export async function recordAccessDenied(
  verifiedUserId: string,
  routePattern: string,
  entity: AuditEntity,
): Promise<void> {
  try {
    const { error } = await createAdminClient().rpc("server_record_access_denied", {
      p_actor_id: verifiedUserId,
      p_route: routePattern,
      p_entity: entity,
    });
    if (error) console.error("[audit] access_denied not recorded:", error.code);
  } catch {
    console.error("[audit] access_denied not recorded: client error");
  }
}

export type PrintCard = { id: string; munaId: string; fullName: string };

/** Writes the 'print' audit row and returns the card data. Throws on failure. */
export async function recordPatientPrint(
  verifiedUserId: string,
  patientId: string,
): Promise<{ data: PrintCard | null; error: { code?: string; message?: string; details?: string } | null }> {
  const { data, error } = await createAdminClient()
    .rpc("server_record_patient_print", { p_actor_id: verifiedUserId, p_patient_id: patientId })
    .maybeSingle<{ id: string; muna_id: string; full_name: string }>();
  if (error) return { data: null, error };
  if (!data) return { data: null, error: { code: "P0002", message: "NOT_FOUND" } };
  return { data: { id: data.id, munaId: data.muna_id, fullName: data.full_name }, error: null };
}

/**
 * FR-4.7: path of a lab result file for a short-lived signed link. The
 * database checks the role (Lab Technician, Doctor) and writes the 'view' row.
 */
export async function lookupLabFilePath(verifiedUserId: string, resultId: string): Promise<string | null> {
  const { data, error } = await createAdminClient().rpc("server_lab_file_path", {
    p_actor_id: verifiedUserId,
    p_result_id: resultId,
  });
  if (error || typeof data !== "string") return null;
  return data;
}
