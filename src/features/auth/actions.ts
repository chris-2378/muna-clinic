'use server';

/**
 * Auth Server Actions used by the login form, the header and
 * the idle timer. Thin wrappers: all logic lives in ./session.ts.
 */
import { endSession, signInWithPassword } from './session';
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
