import 'server-only';

/**
 * THE ONLY PLACE screens and data layers get the current user and role.
 *
 * Today: development mock (see mock-auth.ts) when NEXT_PUBLIC_USE_MOCK_AUTH=true
 * under `next dev`; otherwise the real path, which still needs Chris's back-end
 * (every TODO(Chris) below). When his profiles table and auth rules exist, only
 * this file changes: no screen, layout or action needs to.
 */
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { cache } from 'react';
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE } from '@/i18n/locale';
import type { Locale } from '@/i18n/locale';
import { LOGIN_PATH } from '@/lib/auth/routes';
import { getSessionUser } from '@/lib/auth/session';
import { canAccessPath } from '@/lib/nav';
import type { Role } from '@/lib/roles';
import { createClient } from '@/lib/supabase/server';
import {
  isMockAuthEnabled,
  MOCK_ACCOUNTS,
  MOCK_DEACTIVATED_EMAIL,
  MOCK_SESSION_COOKIE,
  readMockRole,
} from './mock-auth';
import type { CurrentUser, SignInResult, UpdateLanguageResult } from './types';

export const FORBIDDEN_PATH = '/forbidden';

/* ---------- Mock profile store (development only) ---------- */

interface MockAuthStore {
  /** Simulates profiles.language per account. */
  language: Map<Role, Locale>;
  /** Simulates audit_logs rows with action "access_denied" (Chris's Q5). */
  deniedAttempts: Array<{ userId: string; path: string; at: string }>;
}

const globalForMock = globalThis as typeof globalThis & { __munaMockAuth?: MockAuthStore };

function mockStore(): MockAuthStore {
  globalForMock.__munaMockAuth ??= { language: new Map(), deniedAttempts: [] };
  return globalForMock.__munaMockAuth;
}

function mockUser(role: Role): CurrentUser {
  const account = MOCK_ACCOUNTS[role];
  return { ...account, role, language: mockStore().language.get(role) ?? DEFAULT_LOCALE };
}

/* ---------- Reading the session ---------- */

/** The signed-in user, or null. Cached per request. Reads cookies: render inside <Suspense>. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  if (isMockAuthEnabled()) {
    const role = readMockRole((await cookies()).get(MOCK_SESSION_COOKIE)?.value);
    return role ? mockUser(role) : null;
  }

  const authUser = await getSessionUser(); // Chris's helper: validated JWT claims
  if (!authUser) return null;

  // TODO(Chris): read the profile for authUser.id:
  //   select full_name, role, language, is_active from profiles where id = auth.uid()
  // and return { id, email, fullName, role, language }. Return null when the
  // profile is missing or is_active = false (FR-9.7), so a deactivated user is
  // treated as signed out everywhere. Until then no real user can use the app.
  return null;
});

/** Like getCurrentUser, but sends signed-out users to /login. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(LOGIN_PATH);
  return user;
}

/**
 * Page guard: signed-out -> /login; wrong role -> /forbidden (W2), and the
 * attempt is logged. RLS still protects the data itself (FR-9.3).
 */
export async function requireAccess(pathname: string): Promise<CurrentUser> {
  const user = await requireUser();
  if (!canAccessPath(user.role, pathname)) {
    await recordAccessDenied(user, pathname);
    redirect(FORBIDDEN_PATH);
  }
  return user;
}

async function recordAccessDenied(user: CurrentUser, path: string): Promise<void> {
  await connection(); // a log write with a timestamp: request time only (Cache Components)
  if (isMockAuthEnabled()) {
    mockStore().deniedAttempts.push({ userId: user.id, path, at: new Date().toISOString() });
    return;
  }
  // TODO(Chris): write an audit_logs row, action "access_denied", with user id,
  // route and time, server-side only and without patient data (his Q5 decision).
}

/* ---------- Signing in and out (called by ./actions.ts) ---------- */

async function setLocaleCookie(locale: Locale): Promise<void> {
  (await cookies()).set(LOCALE_COOKIE, locale, { path: '/', maxAge: LOCALE_COOKIE_MAX_AGE, sameSite: 'lax' });
}

/** Email + password sign-in (FR-9.1). */
export async function signInWithPassword(email: string, password: string): Promise<SignInResult> {
  const normalised = email.trim().toLowerCase();

  if (isMockAuthEnabled()) {
    // Mock rules: no passwords are stored; any 8+ character password is accepted.
    if (normalised === MOCK_DEACTIVATED_EMAIL) return { status: 'error', code: 'account_deactivated' };
    const role = (Object.keys(MOCK_ACCOUNTS) as Role[]).find((r) => MOCK_ACCOUNTS[r].email === normalised);
    if (!role || password.length < 8) return { status: 'error', code: 'invalid_credentials' };
    return startMockSession(role);
  }

  // TODO(Chris): real sign-in, using his server client:
  //   1. supabase.auth.signInWithPassword({ email, password });
  //      on error return { status: 'error', code: 'invalid_credentials' }
  //   2. read profiles.is_active; if false: supabase.auth.signOut() and return
  //      { status: 'error', code: 'account_deactivated' } (FR-9.7, W3)
  //   3. set the NEXT_LOCALE cookie from profiles.language (decision 3)
  //   4. return { status: 'ok' }
  return { status: 'error', code: 'unavailable' };
}

/** Development role picker. Refuses (fails closed) whenever mock auth is off. */
export async function signInAsRole(role: Role): Promise<SignInResult> {
  if (!isMockAuthEnabled()) return { status: 'error', code: 'unavailable' };
  return startMockSession(role);
}

async function startMockSession(role: Role): Promise<SignInResult> {
  (await cookies()).set(MOCK_SESSION_COOKIE, role, { path: '/', httpOnly: true, sameSite: 'lax' });
  const saved = mockStore().language.get(role);
  if (saved) await setLocaleCookie(saved); // like profiles.language at login
  return { status: 'ok' };
}

/** Logout (and the FR-9.6 idle logout). The language cookie is kept on purpose. */
export async function endSession(): Promise<void> {
  (await cookies()).delete(MOCK_SESSION_COOKIE);
  if (isMockAuthEnabled()) return;
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch {
    // Supabase not configured: there is no real session to end.
  }
}

/* ---------- Language (decision 3, SRS 6.8) ---------- */

/** Sets the language cookie and, when signed in, saves it to profiles.language. */
export async function saveLanguage(locale: string): Promise<UpdateLanguageResult> {
  if (!isLocale(locale)) return { status: 'error', code: 'profile_not_saved' };
  await setLocaleCookie(locale);

  const user = await getCurrentUser();
  if (!user) return { status: 'cookie_only' };

  if (isMockAuthEnabled()) {
    mockStore().language.set(user.role, locale);
    return { status: 'saved' };
  }

  // TODO(Chris): update profiles set language = locale where id = auth.uid()
  // (RLS: a user may update ONLY their own language column). Return
  // { status: 'saved' } on success.
  return { status: 'error', code: 'profile_not_saved' };
}
