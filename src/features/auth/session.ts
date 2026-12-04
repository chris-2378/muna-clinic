import 'server-only';

/**
 * THE ONLY PLACE screens and data layers get the current user and role.
 *
 * Real back-end (Chris): the user, role, name, language and is_active come
 * from public.profiles on every request (src/lib/auth/session.ts), never from
 * the browser. A deactivated user (FR-9.7) is treated as signed out
 * everywhere. Sign-in starts the server-side 30-minute inactivity timer
 * (FR-9.6, src/lib/auth/activity.ts), which the proxy enforces.
 */
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { isLocale, LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE } from '@/i18n/locale';
import type { Locale } from '@/i18n/locale';
import { recordAccessDenied as writeAccessDenied, type AuditEntity } from '@/lib/audit/server-events';
import { ACTIVITY_COOKIE, activityCookieOptions, signActivity } from '@/lib/auth/activity';
import { LOGIN_PATH } from '@/lib/auth/routes';
import { getSessionUser } from '@/lib/auth/session';
import { getPublicEnv } from '@/lib/env';
import { canAccessPath } from '@/lib/nav';
import { createClient } from '@/lib/supabase/server';
import type { CurrentUser, SignInResult, UpdateLanguageResult } from './types';

export const FORBIDDEN_PATH = '/forbidden';

/* ---------- Reading the session ---------- */

/** The signed-in, active user, or null. Cached per request. Reads cookies: render inside <Suspense>. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const user = await getSessionUser();
  if (!user) return null;
  return { id: user.id, email: user.email ?? '', fullName: user.fullName, role: user.role, language: user.language };
});

/** Like getCurrentUser, but sends signed-out users to /login. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(LOGIN_PATH);
  return user;
}

/**
 * Page guard: signed-out -> /login; wrong role -> /forbidden (W2), and the
 * attempt is logged. RLS and the database functions still protect the data
 * itself (FR-9.3).
 */
export async function requireAccess(pathname: string): Promise<CurrentUser> {
  const user = await requireUser();
  if (!canAccessPath(user.role, pathname)) {
    await writeAccessDenied(user.id, toRoutePattern(pathname), entityFor(pathname));
    redirect(FORBIDDEN_PATH);
  }
  return user;
}

/** "/patients/<uuid>/edit" -> "/patients/[id]/edit": no patient identifier in the log (Q5). */
function toRoutePattern(pathname: string): string {
  const pattern = pathname
    .split('/')
    .map((segment, i) => (i > 0 && /[0-9]/.test(segment) && /^[A-Za-z0-9-]+$/.test(segment) && segment.length > 8 ? '[id]' : segment))
    .join('/')
    .replace(/[^A-Za-z0-9/_[\]-]/g, '')
    .slice(0, 200);
  return pattern.startsWith('/') ? pattern : '/';
}

function entityFor(pathname: string): AuditEntity {
  if (pathname.startsWith('/patients')) return 'patient';
  if (pathname.startsWith('/visits')) return 'visit';
  if (pathname.startsWith('/queue')) return 'queue_entry';
  if (pathname.startsWith('/lab') || pathname.startsWith('/files/lab')) return 'lab_request';
  if (pathname.startsWith('/pharmacy/alerts')) return 'alert';
  if (pathname.startsWith('/pharmacy/drugs')) return 'drug';
  if (pathname.startsWith('/pharmacy')) return 'prescription';
  if (pathname.startsWith('/downtime')) return 'downtime_session';
  return 'profile';
}

/* ---------- Signing in and out (called by ./actions.ts) ---------- */

async function setLocaleCookie(locale: Locale): Promise<void> {
  (await cookies()).set(LOCALE_COOKIE, locale, { path: '/', maxAge: LOCALE_COOKIE_MAX_AGE, sameSite: 'lax' });
}

/** Email + password sign-in (FR-9.1). No sign-up: only the Admin creates accounts. */
export async function signInWithPassword(email: string, password: string): Promise<SignInResult> {
  const normalised = email.trim().toLowerCase();
  if (!normalised || !password || normalised.length > 320 || password.length > 200) {
    return { status: 'error', code: 'invalid_credentials' };
  }
  if (!getPublicEnv()) return { status: 'error', code: 'unavailable' };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: normalised, password });
  if (error || !data.user) {
    // A network failure is not a wrong password: let the screen offer a retry (NFR-7).
    if (error && (error.status === undefined || error.status >= 500)) return { status: 'error', code: 'network' };
    return { status: 'error', code: 'invalid_credentials' };
  }

  // FR-9.7 / W3: read from the database, never from app_metadata. Only told
  // after a correct password, so it reveals nothing to someone guessing.
  const started = await startAppSession(supabase, data.user.id);
  if (started === 'ok') return { status: 'ok' };
  return { status: 'error', code: started === 'not_invited' ? 'invalid_credentials' : started };
}

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * After Supabase has accepted the credentials (password or Google): the
 * account must have an ACTIVE profile (created by an Admin), then the
 * FR-9.6 inactivity timer and the user's language are set. Otherwise the
 * Supabase session is ended again.
 */
async function startAppSession(
  supabase: ServerClient,
  userId: string,
): Promise<'ok' | 'not_invited' | 'account_deactivated' | 'unavailable'> {
  const { data: profile } = await supabase.from('profiles').select('is_active, language').eq('id', userId).maybeSingle();
  if (!profile) {
    await supabase.auth.signOut({ scope: 'local' });
    return 'not_invited';
  }
  if (!profile.is_active) {
    await supabase.auth.signOut({ scope: 'local' });
    return 'account_deactivated';
  }

  // FR-9.6: start the server-side inactivity timer. Without the session secret
  // the proxy would reject every request, so refuse now (fail closed).
  const activity = await signActivity(userId);
  if (!activity) {
    console.error('[auth] MUNA_SESSION_SECRET is not configured');
    await supabase.auth.signOut({ scope: 'local' });
    return 'unavailable';
  }
  const jar = await cookies();
  jar.set(ACTIVITY_COOKIE, activity, activityCookieOptions);

  // Decision 3: the interface language follows profiles.language at login.
  if (isLocale(profile.language)) await setLocaleCookie(profile.language);
  return 'ok';
}

/** Starts "Sign in with Google": returns the Google URL to send the browser to. */
export async function startGoogleSignIn(origin: string, next: string): Promise<string | null> {
  if (!getPublicEnv()) return null;
  const supabase = await createClient();
  const callback = new URL('/auth/callback', origin);
  callback.searchParams.set('next', next);
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: callback.toString(), skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error || !data.url) return null;
  return data.url;
}

/**
 * Google came back with a code (/auth/callback). Only people an Admin has
 * already created (same email) get in: Supabase links the Google identity to
 * that account. Anyone else gets an auth user without a profile, which is
 * removed again at once.
 */
export async function finishGoogleSignIn(code: string): Promise<'ok' | 'not_invited' | 'account_deactivated' | 'unavailable' | 'failed'> {
  if (!getPublicEnv()) return 'unavailable';
  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return 'failed';
  const result = await startAppSession(supabase, data.user.id);
  if (result === 'not_invited') {
    try {
      const { createAdminClient } = await import('@/lib/supabase/admin');
      const admin = createAdminClient();
      const { data: profile } = await admin.from('profiles').select('id').eq('id', data.user.id).maybeSingle();
      if (!profile) await admin.auth.admin.deleteUser(data.user.id);
    } catch {
      console.error('[auth] could not remove an uninvited Google account');
    }
  }
  return result;
}

/** FR-9.1: the signed-in user changes their own password (current one required). */
export async function changeOwnPassword(current: string, next: string): Promise<'ok' | 'wrong_current' | 'weak' | 'failed'> {
  const user = await getCurrentUser();
  if (!user || !user.email) return 'failed';
  if (next.length < 10 || next.length > 200 || next === current) return 'weak';
  const supabase = await createClient();
  const { error: checkError } = await supabase.auth.signInWithPassword({ email: user.email, password: current });
  if (checkError) return 'wrong_current';
  const activity = await signActivity(user.id);
  if (activity) (await cookies()).set(ACTIVITY_COOKIE, activity, activityCookieOptions);
  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) return error.code === 'weak_password' || error.code === 'same_password' ? 'weak' : 'failed';
  return 'ok';
}

/** Logout (and the FR-9.6 idle logout). The language cookie is kept on purpose. */
export async function endSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(ACTIVITY_COOKIE);
  if (!getPublicEnv()) return;
  try {
    const supabase = await createClient();
    await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // No session to end.
  }
}

/* ---------- Language (decision 3, SRS 6.8) ---------- */

/** Sets the language cookie and, when signed in, saves it to profiles.language (audited by trigger). */
export async function saveLanguage(locale: string): Promise<UpdateLanguageResult> {
  if (!isLocale(locale)) return { status: 'error', code: 'profile_not_saved' };
  await setLocaleCookie(locale);

  const user = await getCurrentUser();
  if (!user) return { status: 'cookie_only' };

  const supabase = await createClient();
  const { error } = await supabase.rpc('set_my_language', { p_language: locale });
  if (error) return { status: 'error', code: 'profile_not_saved' };
  return { status: 'saved' };
}
