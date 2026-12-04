/**
 * The seven staff roles, exactly as named in SRS §9.2 (profiles.role enum).
 * Each user has exactly one role (FR-9.2).
 *
 * TODO(feat/f9-db-schema): once the migration exists, derive this type from
 * the generated `Database["public"]["Enums"]["user_role"]` so the code and the
 * database cannot drift apart.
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
