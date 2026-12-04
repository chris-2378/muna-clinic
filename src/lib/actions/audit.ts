"use server";

import { getSessionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { failFromDb } from "@/lib/actions/db-errors";

/** FR-9.5: only the Admin views the access log, filtered by user, patient and date. */
export type AuditLogEntry = {
  id: string;
  at: string;
  userId: string | null;
  userFullName: string | null;
  action: "view" | "create" | "update" | "print" | "access_denied";
  entity: string;
  entityId: string | null;
  patientId: string | null;
  details: Record<string, unknown>;
};

export type AuditLogFilter = {
  userId?: string;
  patientId?: string;
  from?: string; // ISO date-time
  to?: string; // ISO date-time (exclusive)
  limit?: number; // 1-500, default 100
  offset?: number;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listAuditLogs(filter: AuditLogFilter = {}): Promise<ActionResult<AuditLogEntry[]>> {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHENTICATED");
  if (user.role !== "admin") return fail("FORBIDDEN");

  const bad: Record<string, string[]> = {};
  if (filter.userId && !UUID_RE.test(filter.userId)) bad.userId = ["invalid"];
  if (filter.patientId && !UUID_RE.test(filter.patientId)) bad.patientId = ["invalid"];
  if (filter.from && Number.isNaN(Date.parse(filter.from))) bad.from = ["invalid"];
  if (filter.to && Number.isNaN(Date.parse(filter.to))) bad.to = ["invalid"];
  const limit = filter.limit ?? 100;
  const offset = filter.offset ?? 0;
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) bad.limit = ["invalid"];
  if (!Number.isInteger(offset) || offset < 0) bad.offset = ["invalid"];
  if (Object.keys(bad).length) return fail("VALIDATION", { fieldErrors: bad });

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_audit_logs", {
    p_user_id: filter.userId,
    p_patient_id: filter.patientId,
    p_from: filter.from,
    p_to: filter.to,
    p_limit: limit,
    p_offset: offset,
  });
  if (error) return failFromDb(error);

  return ok(
    ((data ?? []) as Record<string, unknown>[]).map((r) => ({
      id: String(r.id),
      at: String(r.at),
      userId: (r.user_id as string | null) ?? null,
      userFullName: (r.user_full_name as string | null) ?? null,
      action: r.action as AuditLogEntry["action"],
      entity: String(r.entity),
      entityId: (r.entity_id as string | null) ?? null,
      patientId: (r.patient_id as string | null) ?? null,
      details: (r.details as Record<string, unknown>) ?? {},
    })),
  );
}
