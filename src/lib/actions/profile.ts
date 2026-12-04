"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getSessionUser, type SessionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { failFromDb } from "@/lib/actions/db-errors";
import { isLocale, LOCALE_COOKIE, type Locale } from "@/lib/i18n/messages";

const LOCALE_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
};

/** The signed-in user's own profile (Q19: own profile only). */
export async function getMyProfile(): Promise<ActionResult<SessionUser>> {
  const user = await getSessionUser();
  return user ? ok(user) : fail("UNAUTHENTICATED");
}

/** L-1 / SRS 6.8: save the language choice to the profile (audited by trigger). */
export async function setMyLanguage(language: Locale): Promise<ActionResult<null>> {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHENTICATED");
  if (!isLocale(language)) return fail("VALIDATION", { fieldErrors: { language: ["invalid"] } });

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_my_language", { p_language: language });
  if (error) return failFromDb(error);
  // Keep the login page in the same language after sign-out.
  (await cookies()).set(LOCALE_COOKIE, language, LOCALE_COOKIE_OPTIONS);
  revalidatePath("/", "layout");
  return ok(null);
}

/** Login page language switch (SRS §10 /login), before anyone is signed in. Not sensitive. */
export async function setLoginLanguage(language: Locale): Promise<ActionResult<null>> {
  if (!isLocale(language)) return fail("VALIDATION");
  (await cookies()).set(LOCALE_COOKIE, language, LOCALE_COOKIE_OPTIONS);
  return ok(null);
}
