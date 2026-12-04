'use server';

/**
 * Auth Server Actions used by the login form, the role picker, the header and
 * the idle timer. Thin wrappers: all logic lives in ./session.ts.
 */
import { isRole } from '@/lib/roles';
import { endSession, signInAsRole, signInWithPassword } from './session';
import type { SignInResult } from './types';

export async function signIn(email: string, password: string): Promise<SignInResult> {
  if (typeof email !== 'string' || typeof password !== 'string') {
    return { status: 'error', code: 'invalid_credentials' };
  }
  return signInWithPassword(email, password);
}

/** Development-only role picker (refused unless mock auth is on, see mock-auth.ts). */
export async function signInAsTestRole(role: string): Promise<SignInResult> {
  if (!isRole(role)) return { status: 'error', code: 'invalid_credentials' };
  return signInAsRole(role);
}

export async function signOut(): Promise<void> {
  await endSession();
}
