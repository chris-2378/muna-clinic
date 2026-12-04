import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { getPublicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { LOGIN_PATH, ROUTE_ROLES } from "@/lib/auth/routes";
import { isRole, type Role } from "@/lib/auth/roles";
import { recordAccessDenied } from "@/lib/audit/server-events";

/**
 * The signed-in staff member, as seen by server code.
 *
 * Role, name, language and is_active come from public.profiles on every
 * request, never from JWT/app_metadata (which goes stale). A user without a
 * profile, or with is_active = false (FR-9.7), is treated as signed out.
 */
export type SessionUser = {
  id: string;
  email: string | null;
  fullName: string;
  role: Role;
  language: "en" | "fr";
};

/** Returns the signed-in, active user, or null. Reads cookies: call inside <Suspense>. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  if (!getPublicEnv()) return null;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const sub = claims?.sub;
  if (error || !claims || typeof sub !== "string") return null;

  // RLS: authenticated reads only its own profile row (Q19).
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, role, language, is_active")
    .eq("id", sub)
    .maybeSingle();

  if (!profile || !profile.is_active || !isRole(profile.role)) return null;

  return {
    id: sub,
    email: typeof claims.email === "string" ? claims.email : null,
    fullName: profile.full_name,
    role: profile.role,
    language: profile.language === "fr" ? "fr" : "en",
  };
});

/** Like getSessionUser, but redirects to /login when signed out or inactive. */
export async function requireSessionUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(LOGIN_PATH);
  return user;
}

export const ACCESS_DENIED_PATH = "/access-denied";

/**
 * Page guard for the screens in SRS §10 (ROUTE_ROLES). A role that may not
 * open the screen is logged as an access_denied event (Q5, W2: no patient
 * data) and sent to the access-denied page. The data stays protected by the
 * database either way.
 */
export async function requireRouteRole(
  route: keyof typeof ROUTE_ROLES,
  entity: "patient" | "visit" | "queue_entry" | "profile" = "patient",
): Promise<SessionUser> {
  const user = await requireSessionUser();
  const allowed = ROUTE_ROLES[route];
  if (!allowed || !allowed.includes(user.role)) {
    await recordAccessDenied(user.id, route, entity);
    redirect(ACCESS_DENIED_PATH);
  }
  return user;
}

