import type { Role } from "@/lib/auth/roles";

export const LOGIN_PATH = "/login";
export const HOME_PATH = "/dashboard";

/**
 * Routes reachable without a session (plus the landing page "/", exact
 * match). Everything else requires sign-in
 * (allow-list, so new routes are protected by default).
 */
const PUBLIC_PATHS = [LOGIN_PATH, "/auth"] as const;

/** The public landing page (SRS v1.1). Exact match only: "/" must not open every route. */
export const LANDING_PATH = "/";

export function isPublicPath(pathname: string): boolean {
  if (pathname === LANDING_PATH) return true;
  return PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

/**
 * Which roles may open each screen, copied from SRS §10.
 * Used for menus (Nemia) and server-side page guards (Chris). Page access is
 * a convenience layer: the data itself is protected by RLS (SRS §9.3).
 *
 * "/patients/[id]" is "By role" in the SRS: every role can read patient
 * demographics (§9.3), so it is not listed here; what each role sees on the
 * page is decided by RLS.
 */
export const ROUTE_ROLES: Readonly<Record<string, readonly Role[]>> = {
  "/dashboard": [
    "admin",
    "receptionist",
    "nurse",
    "doctor",
    "lab_tech",
    "pharmacist",
    "cashier",
  ],
  "/patients": ["receptionist", "nurse", "doctor", "admin"],
  "/patients/new": ["receptionist", "admin"],
  // FR-1.6: edit patient details (not a separate screen in SRS §10).
  "/patients/[id]/edit": ["receptionist", "admin"],
  "/queue": ["receptionist", "nurse", "doctor"],
  "/lab": ["lab_tech"],
  "/pharmacy": ["pharmacist"],
  "/pharmacy/drugs": ["pharmacist", "admin"],
  "/pharmacy/alerts": ["pharmacist", "admin"],
  "/downtime": ["receptionist", "doctor", "admin"],
  "/admin/users": ["admin"],
  "/admin/audit": ["admin"],
  "/billing": ["cashier", "admin"],
};
