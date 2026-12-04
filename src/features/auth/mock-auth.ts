/**
 * DEVELOPMENT-ONLY mock sign-in, so the screens can be built and tested before
 * Chris's profiles table and auth actions exist.
 *
 * Fails closed: it is on ONLY when BOTH
 *   - NODE_ENV is "development" (`next dev`; `next build` / `next start` and
 *     Vercel always run with "production"), and
 *   - NEXT_PUBLIC_USE_MOCK_AUTH is exactly "true" (default in .env.example: false).
 * In every other case the mock cookie is ignored everywhere (proxy, session,
 * actions) and the role picker is not rendered.
 *
 * No secrets and no passwords live here. Every name below is invented.
 * Imported by the proxy, so it must stay free of server-only and Node APIs.
 */
import type { Role } from '@/lib/roles';
import { isRole } from '@/lib/roles';

export const MOCK_SESSION_COOKIE = 'muna_mock_session';

export function isMockAuthEnabled(): boolean {
  return process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_USE_MOCK_AUTH === 'true';
}

/** The role stored in the mock session cookie, or null (also null when mock auth is off). */
export function readMockRole(cookieValue: string | undefined): Role | null {
  if (!isMockAuthEnabled()) return null;
  return isRole(cookieValue) ? cookieValue : null;
}

interface MockAccount {
  id: string;
  email: string;
  fullName: string;
}

/** One FAKE account per role, matching the seed emails in README.md. */
export const MOCK_ACCOUNTS: Readonly<Record<Role, MockAccount>> = {
  admin: { id: '00000000-0000-4000-a000-000000000001', email: 'admin@muna.test', fullName: 'Tabe Elvis' },
  receptionist: { id: '00000000-0000-4000-a000-000000000002', email: 'reception@muna.test', fullName: 'Ngum Clarisse' },
  nurse: { id: '00000000-0000-4000-a000-000000000003', email: 'nurse@muna.test', fullName: 'Fon Mercy' },
  doctor: { id: '00000000-0000-4000-a000-000000000004', email: 'doctor@muna.test', fullName: 'Nfor Paul' },
  lab_tech: { id: '00000000-0000-4000-a000-000000000005', email: 'lab@muna.test', fullName: 'Achu Divine' },
  pharmacist: { id: '00000000-0000-4000-a000-000000000006', email: 'pharmacy@muna.test', fullName: 'Bih Sandrine' },
  cashier: { id: '00000000-0000-4000-a000-000000000007', email: 'cashier@muna.test', fullName: 'Ekema John' },
};

/** Mock email sign-in: the address that is refused as deactivated (W3). */
export const MOCK_DEACTIVATED_EMAIL = 'deactivated@muna.test';
