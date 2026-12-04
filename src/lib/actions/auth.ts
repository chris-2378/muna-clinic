"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getPublicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { HOME_PATH, LOGIN_PATH } from "@/lib/auth/routes";
import { ACTIVITY_COOKIE, activityCookieOptions, signActivity } from "@/lib/auth/activity";

/**
 * FR-9.1 email + password sign-in (no sign-up), FR-9.7 deactivated users
 * refused, FR-9.6 inactivity timer started.
 *
 * Errors are deliberately generic: the screen must not reveal whether an
 * email exists or an account is deactivated.
 */
export type SignInState = { error?: "INVALID_CREDENTIALS" | "UNAVAILABLE" } | undefined;

/** Only same-site relative paths; anything else goes to the dashboard. */
function safeNext(value: FormDataEntryValue | null): string {
  if (typeof value !== "string") return HOME_PATH;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return HOME_PATH;
  if (value === LOGIN_PATH || value.startsWith(`${LOGIN_PATH}?`)) return HOME_PATH;
  return value;
}

export async function signIn(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = formData.get("email");
  const password = formData.get("password");
  if (typeof email !== "string" || typeof password !== "string" || !email || !password ||
      email.length > 320 || password.length > 200) {
    return { error: "INVALID_CREDENTIALS" };
  }
  if (!getPublicEnv()) return { error: "UNAVAILABLE" };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error || !data.user) return { error: "INVALID_CREDENTIALS" };

  // FR-9.7: a missing or inactive profile cannot sign in (read from the DB,
  // never from app_metadata).
  const { data: profile } = await supabase
    .from("profiles")
    .select("is_active")
    .eq("id", data.user.id)
    .maybeSingle();
  if (!profile?.is_active) {
    await supabase.auth.signOut({ scope: "local" });
    return { error: "INVALID_CREDENTIALS" };
  }

  const activity = await signActivity(data.user.id);
  if (!activity) {
    // Session secret missing: the proxy would reject every request (fail closed).
    console.error("[auth] MUNA_SESSION_SECRET is not configured");
    await supabase.auth.signOut({ scope: "local" });
    return { error: "UNAVAILABLE" };
  }
  (await cookies()).set(ACTIVITY_COOKIE, activity, activityCookieOptions);

  redirect(safeNext(formData.get("next")));
}

export async function signOut(): Promise<void> {
  if (getPublicEnv()) {
    const supabase = await createClient();
    await supabase.auth.signOut({ scope: "local" });
  }
  (await cookies()).delete(ACTIVITY_COOKIE);
  redirect(LOGIN_PATH);
}
