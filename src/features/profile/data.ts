'use server';

/**
 * PROFILE DATA LAYER: the only file screens import for the signed-in user's
 * own profile.
 *
 * Real today: name, email, role and language (public.profiles, read for the
 * session user only; language saved through saveLanguage, audited).
 *
 * NOT YET IN THE DATABASE (SRS v1.1 profile page): photo, phone, title,
 * registration number and emergency contact. They need new profile columns,
 * a private "avatars" storage bucket with owner-only policies, and audited
 * update functions. Until that migration is agreed and applied, these fields
 * show as empty and saving them returns an error. Nothing is kept in memory,
 * so no change is silently lost.
 *
 * Rules the real version must keep:
 *   - a user reads and changes ONLY their own profile (user id from session.ts,
 *     never from the client);
 *   - name, email, role and active status are Admin-only and never changed here;
 *   - every change writes an audit entry (who, what, when; no field values).
 */
import { getCurrentUser, requireUser } from '@/features/auth/session';
import type { CurrentUser } from '@/features/auth/types';
import type { ProfileDetails, StaffProfile, UpdatePhotoResult, UpdateProfileResult } from './types';
import { PHOTO_DATA_URL, PHOTO_MAX_DATA_URL_LENGTH, profileFormSchema } from './validation';
import type { ProfileFormValues } from './validation';

const EMPTY: ProfileDetails & { photo: null; updatedAt: null } = {
  phone: null,
  title: null,
  registrationNumber: null,
  emergencyContactName: null,
  emergencyContactPhone: null,
  photo: null,
  updatedAt: null,
};

function toProfile(user: CurrentUser): StaffProfile {
  return { userId: user.id, fullName: user.fullName, email: user.email, role: user.role, language: user.language, ...EMPTY };
}

export async function getMyProfile(): Promise<StaffProfile> {
  const user = await requireUser();
  return toProfile(user);
}

/** Photo only, for the app header avatar. Null until profile photos are stored. */
export async function getMyPhoto(): Promise<string | null> {
  return null;
}

/** Not stored yet (see the note at the top): validated, then refused. */
export async function updateMyProfile(values: ProfileFormValues): Promise<UpdateProfileResult> {
  const user = await getCurrentUser();
  if (!user) return { status: 'error', code: 'forbidden' };
  if (!profileFormSchema.safeParse(values).success) return { status: 'error', code: 'validation' };
  return { status: 'error', code: 'unknown' };
}

/** Not stored yet (see the note at the top): validated, then refused. */
export async function updateMyPhoto(dataUrl: string | null): Promise<UpdatePhotoResult> {
  const user = await getCurrentUser();
  if (!user) return { status: 'error', code: 'forbidden' };
  if (dataUrl !== null) {
    if (dataUrl.length > PHOTO_MAX_DATA_URL_LENGTH) return { status: 'error', code: 'too_large' };
    if (!PHOTO_DATA_URL.test(dataUrl)) return { status: 'error', code: 'invalid_image' };
  }
  return { status: 'error', code: 'unknown' };
}
