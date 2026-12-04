'use server';

/**
 * PROFILE DATA LAYER: the only file screens import for the signed-in user's
 * own profile. Today an in-memory MOCK (resets when the dev server restarts);
 * every function is marked TODO(Chris).
 *
 * Rules the real version must keep (and the mock already does):
 *   - a user reads and changes ONLY their own profile (user id from session.ts,
 *     never from the client);
 *   - name, email, role and active status are Admin-only and never changed here;
 *   - every change writes an audit entry (who, what, when; no field values).
 */
import { connection } from 'next/server';
import { getCurrentUser, requireUser } from '@/features/auth/session';
import type { CurrentUser } from '@/features/auth/types';
import type { ProfileDetails, StaffProfile, UpdatePhotoResult, UpdateProfileResult } from './types';
import { hasRegistrationNumber, PHOTO_DATA_URL, PHOTO_MAX_DATA_URL_LENGTH, profileFormSchema } from './validation';
import type { ProfileFormValues } from './validation';

interface StoredProfile extends ProfileDetails {
  photo: string | null;
  updatedAt: string | null;
}

interface ProfileMockStore {
  profiles: Map<string, StoredProfile>;
  audit: Array<{ userId: string; action: 'profile_update' | 'photo_update' | 'photo_remove'; at: string }>;
}

const globalForMock = globalThis as typeof globalThis & { __munaProfileMock?: ProfileMockStore };

function store(): ProfileMockStore {
  globalForMock.__munaProfileMock ??= { profiles: new Map(), audit: [] };
  return globalForMock.__munaProfileMock;
}

const EMPTY: StoredProfile = {
  phone: null,
  title: null,
  registrationNumber: null,
  emergencyContactName: null,
  emergencyContactPhone: null,
  photo: null,
  updatedAt: null,
};

function toProfile(user: CurrentUser, stored: StoredProfile): StaffProfile {
  return { userId: user.id, fullName: user.fullName, email: user.email, role: user.role, language: user.language, ...stored };
}

async function audit(userId: string, action: ProfileMockStore['audit'][number]['action']): Promise<string> {
  await connection(); // a timestamped write: request time only (Cache Components)
  const at = new Date().toISOString();
  store().audit.push({ userId, action, at });
  return at;
}

/**
 * TODO(Chris): select phone, title, registration_number, emergency_contact_name,
 * emergency_contact_phone, photo_path, updated_at from profiles where id = auth.uid(),
 * and turn photo_path into a short-lived signed URL (private bucket "avatars").
 */
export async function getMyProfile(): Promise<StaffProfile> {
  const user = await requireUser();
  return toProfile(user, store().profiles.get(user.id) ?? EMPTY);
}

/** Photo only, for the app header avatar. Null when signed out or no photo. */
export async function getMyPhoto(): Promise<string | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  return store().profiles.get(user.id)?.photo ?? null;
}

/**
 * TODO(Chris): Server Action "updateMyProfile": RLS lets a user update only
 * these columns of their own row; write an audit_logs row (action
 * "profile_update", no values).
 */
export async function updateMyProfile(values: ProfileFormValues): Promise<UpdateProfileResult> {
  const user = await getCurrentUser();
  if (!user) return { status: 'error', code: 'forbidden' };

  const parsed = profileFormSchema.safeParse(values);
  if (!parsed.success) return { status: 'error', code: 'validation' };
  const details = parsed.data;
  // Non-clinical roles have no registration number: ignore anything sent.
  if (!hasRegistrationNumber(user.role)) details.registrationNumber = null;

  const current = store().profiles.get(user.id) ?? EMPTY;
  const updatedAt = await audit(user.id, 'profile_update');
  const next: StoredProfile = { ...current, ...details, updatedAt };
  store().profiles.set(user.id, next);
  return { status: 'saved', profile: toProfile(user, next) };
}

/**
 * TODO(Chris): upload to the private "avatars" bucket at avatars/<user id>.jpg
 * (storage policy: owner only), save photo_path, audit "photo_update" or
 * "photo_remove". The client already sends a 320 x 320 JPEG.
 */
export async function updateMyPhoto(dataUrl: string | null): Promise<UpdatePhotoResult> {
  const user = await getCurrentUser();
  if (!user) return { status: 'error', code: 'forbidden' };

  if (dataUrl !== null) {
    if (dataUrl.length > PHOTO_MAX_DATA_URL_LENGTH) return { status: 'error', code: 'too_large' };
    if (!PHOTO_DATA_URL.test(dataUrl)) return { status: 'error', code: 'invalid_image' };
  }

  const current = store().profiles.get(user.id) ?? EMPTY;
  const updatedAt = await audit(user.id, dataUrl === null ? 'photo_remove' : 'photo_update');
  store().profiles.set(user.id, { ...current, photo: dataUrl, updatedAt });
  return { status: 'saved', photo: dataUrl };
}
