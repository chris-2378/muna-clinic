import type { Locale } from '@/i18n/locale';
import type { Role } from '@/lib/roles';

/** The signed-in staff member, as every screen sees them (from session.ts only). */
export interface CurrentUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  /** profiles.language: the interface language saved for this user (SRS 6.8). */
  language: Locale;
}

/**
 * Result of a sign-in attempt (FR-9.1, FR-9.7). Never says which part was wrong.
 * "unavailable": real sign-in is not wired yet (waiting on Chris's profiles table).
 */
export type SignInErrorCode = 'invalid_credentials' | 'account_deactivated' | 'network' | 'unavailable';

export type SignInResult = { status: 'ok' } | { status: 'error'; code: SignInErrorCode };

/** Result of saving the language choice (cookie always; profile when signed in). */
export type UpdateLanguageResult =
  | { status: 'saved' } // cookie + profiles.language
  | { status: 'cookie_only' } // not signed in: cookie only, which is expected on /login
  | { status: 'error'; code: 'profile_not_saved' }; // cookie set, profile write failed
