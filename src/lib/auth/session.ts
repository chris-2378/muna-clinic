import "server-only";

import { redirect } from "next/navigation";
import { getPublicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { LOGIN_PATH } from "@/lib/auth/routes";

/**
 * The signed-in user, as seen by server code.
 *
 * PLACEHOLDER (Task A): only the auth identity is available until the
 * `profiles` table exists. feat/f9-auth will extend this with `fullName`,
 * `role`, `language` and `isActive` read from `profiles`, and will treat an
 * inactive profile as signed out (FR-9.7).
 */
export type SessionUser = {
  id: string;
  email: string | null;
};

/** Returns the signed-in user, or null. Reads cookies: call inside <Suspense>. */
export async function getSessionUser(): Promise<SessionUser | null> {
  if (!getPublicEnv()) return null;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;

  return {
    id: data.claims.sub,
    email: typeof data.claims.email === "string" ? data.claims.email : null,
  };
}

/** Like getSessionUser, but redirects to /login when signed out. */
export async function requireSessionUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(LOGIN_PATH);
  return user;
}
