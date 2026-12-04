'use server';

/**
 * Auth Server Actions used by the login form, the header and
 * the idle timer. Thin wrappers: all logic lives in ./session.ts.
 */
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { FormState } from '@/lib/actions/form-state';
import { changeOwnPassword, endSession, signInWithPassword, startGoogleSignIn } from './session';
import type { SignInResult } from './types';

export async function signIn(email: string, password: string): Promise<SignInResult> {
  if (typeof email !== 'string' || typeof password !== 'string') {
    return { status: 'error', code: 'invalid_credentials' };
  }
  return signInWithPassword(email, password);
}

export async function signOut(): Promise<void> {
  await endSession();
}

/** Only same-site paths ("/patients"), never "//evil.example" or full URLs. */
function safeNext(next: unknown): string {
  if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return '/dashboard';
  return next.slice(0, 200);
}

/** "Sign in with Google" (staff accounts created by an Admin only). */
export async function signInWithGoogle(formData: FormData): Promise<void> {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host');
  const proto = h.get('x-forwarded-proto') ?? (host?.startsWith('localhost') ? 'http' : 'https');
  const url = host ? await startGoogleSignIn(`${proto}://${host}`, safeNext(formData.get('next'))) : null;
  redirect(url ?? '/login?reason=googleFailed');
}

/** Profile: change my password (the current one is required). */
export async function changePasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  const current = fd.get('current_password');
  const next = fd.get('new_password');
  const confirm = fd.get('confirm_password');
  if (typeof current !== 'string' || typeof next !== 'string' || typeof confirm !== 'string' || current === '') {
    return { status: 'error', code: 'validation' };
  }
  if (next !== confirm) return { status: 'error', code: 'passwordMismatch' };
  const result = await changeOwnPassword(current, next);
  if (result === 'ok') return { status: 'ok', key: 'profile.password.changed' };
  if (result === 'wrong_current') return { status: 'error', code: 'wrongPassword' };
  if (result === 'weak') return { status: 'error', code: 'weakPassword' };
  return { status: 'error', code: 'unknown' };
}
