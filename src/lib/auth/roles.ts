import type { Database } from "@/lib/supabase/database.types";

/**
 * The seven staff roles, exactly as named in SRS §9.2 (profiles.role enum).
 * Each user has exactly one role (FR-9.2).
 *
 * Checked at compile time against the generated database enum (below), so the
 * code and the database cannot drift apart.
 */
export const ROLES = [
  "admin",
  "receptionist",
  "nurse",
  "doctor",
  "lab_tech",
  "pharmacist",
  "cashier",
] as const;

export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

// Compile-time guard: fails type-checking if ROLES and the database enum
// public.user_role ever differ (regenerate types with `npm run db -- types`).
type DbRole = Database["public"]["Enums"]["user_role"];
type SameSet<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const rolesMatchDatabase: SameSet<Role, DbRole> = true;
void rolesMatchDatabase;
