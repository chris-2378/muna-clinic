'use server';

/**
 * PROFILE DATA LAYER: the only file screens import for the signed-in user's
 * own profile (SRS v1.1 profile page).
 *
 *   - a user reads and changes ONLY their own profile: the row is read with
 *     RLS "own row", and the update functions use the session user in the
 *     database, never an id from the browser;
 *   - name, email, role and active status are Admin-only, never changed here;
 *   - every change writes an audit entry with field names only (no values).
 * The photo is a small 320 x 320 image stored on the profile row (at most
 * about 300 KB), shown only to the signed-in user.
 */
import { requireUser } from '@/features/auth/session';
import { createClient } from '@/lib/supabase/server';
import { rpc } from '@/lib/supabase/rpc';
import type { StaffProfile, UpdatePhotoResult, UpdateProfileResult } from './types';
import { PHOTO_DATA_URL, PHOTO_MAX_DATA_URL_LENGTH, profileFormSchema } from './validation';
import type { ProfileFormValues } from './validation';

type ProfileRow = {
  phone: string | null;
  title: string | null;
  registration_number: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  photo: string | null;
  details_updated_at: string | null;
};

async function readOwnRow(userId: string): Promise<ProfileRow | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('profiles')
    .select('phone, title, registration_number, emergency_contact_name, emergency_contact_phone, photo, details_updated_at')
    .eq('id', userId)
    .maybeSingle();
  return (data as ProfileRow | null) ?? null;
}

export async function getMyProfile(): Promise<StaffProfile> {
  const user = await requireUser();
  const row = await readOwnRow(user.id);
  return {
    userId: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    language: user.language,
    phone: row?.phone ?? null,
    title: row?.title ?? null,
    registrationNumber: row?.registration_number ?? null,
    emergencyContactName: row?.emergency_contact_name ?? null,
    emergencyContactPhone: row?.emergency_contact_phone ?? null,
    photo: row?.photo ?? null,
    updatedAt: row?.details_updated_at ?? null,
  };
}

/** Photo only, for the app header avatar. */
export async function getMyPhoto(): Promise<string | null> {
  const user = await requireUser();
  const supabase = await createClient();
  const { data } = await supabase.from('profiles').select('photo').eq('id', user.id).maybeSingle();
  return (data as { photo: string | null } | null)?.photo ?? null;
}

export async function updateMyProfile(values: ProfileFormValues): Promise<UpdateProfileResult> {
  await requireUser();
  const parsed = profileFormSchema.safeParse(values);
  if (!parsed.success) return { status: 'error', code: 'validation' };
  const d = parsed.data;
  const { error } = await rpc('update_my_profile', {
    p_phone: d.phone,
    p_title: d.title,
    p_registration_number: d.registrationNumber,
    p_emergency_contact_name: d.emergencyContactName,
    p_emergency_contact_phone: d.emergencyContactPhone,
  });
  if (error) {
    if (error.code === '22023') return { status: 'error', code: 'validation' };
    if (error.code === '42501' || error.code === '28000') return { status: 'error', code: 'forbidden' };
    return { status: 'error', code: 'unknown' };
  }
  return { status: 'saved', profile: await getMyProfile() };
}

export async function updateMyPhoto(dataUrl: string | null): Promise<UpdatePhotoResult> {
  await requireUser();
  if (dataUrl !== null) {
    if (typeof dataUrl !== 'string' || dataUrl.length > PHOTO_MAX_DATA_URL_LENGTH) return { status: 'error', code: 'too_large' };
    if (!PHOTO_DATA_URL.test(dataUrl)) return { status: 'error', code: 'invalid_image' };
  }
  const { error } = await rpc('set_my_photo', { p_photo: dataUrl });
  if (error) {
    if (error.code === '22023') return { status: 'error', code: 'invalid_image' };
    if (error.code === '42501' || error.code === '28000') return { status: 'error', code: 'forbidden' };
    return { status: 'error', code: 'unknown' };
  }
  return { status: 'saved', photo: dataUrl };
}
