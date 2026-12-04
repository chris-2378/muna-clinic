import { NextResponse } from 'next/server';
import { finishGoogleSignIn } from '@/features/auth/session';

/**
 * GET /auth/callback: Google sends the browser back here with a one-time
 * code. Only staff accounts an Admin has created (same email) are let in;
 * see finishGoogleSignIn.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const nextParam = url.searchParams.get('next') ?? '/dashboard';
  const next = nextParam.startsWith('/') && !nextParam.startsWith('//') && !nextParam.includes('\\') ? nextParam : '/dashboard';

  if (!code) return NextResponse.redirect(new URL('/login?reason=googleFailed', url.origin));
  const result = await finishGoogleSignIn(code);
  if (result === 'ok') return NextResponse.redirect(new URL(next, url.origin));
  const reason =
    result === 'not_invited' ? 'notInvited' : result === 'account_deactivated' ? 'deactivated' : 'googleFailed';
  return NextResponse.redirect(new URL(`/login?reason=${reason}`, url.origin));
}
