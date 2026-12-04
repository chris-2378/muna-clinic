import type { Locale } from '@/i18n/locale';
import type { Role } from '@/lib/roles';

/**
 * A staff member's own profile page (SRS v1.1 addition, Product Owner request).
 *
 * Managed by the Admin only (FR-9.1, FR-9.2), shown read-only here:
 *   fullName, email, role, active status. The name and role appear in the
 *   access log, so staff cannot change them themselves.
 * Editable by the staff member:
 *   photo, phone, title/specialty, professional registration number (clinical
 *   roles), emergency contact, interface language.
 */
export interface StaffProfile {
  userId: string;
  fullName: string;
  email: string;
  role: Role;
  language: Locale;
  /** Mock: a small JPEG data URL. Real: a short-lived signed URL from a private bucket. */
  photo: string | null;
  /** +237XXXXXXXXX */
  phone: string | null;
  /** e.g. "General practitioner", "Head nurse" */
  title: string | null;
  /** Council or order registration number, clinical roles only. */
  registrationNumber: string | null;
  emergencyContactName: string | null;
  /** +237XXXXXXXXX */
  emergencyContactPhone: string | null;
  updatedAt: string | null;
}

/** The editable text fields, as stored (already normalised). */
export type ProfileDetails = Pick<
  StaffProfile,
  'phone' | 'title' | 'registrationNumber' | 'emergencyContactName' | 'emergencyContactPhone'
>;

export type ProfileErrorCode = 'validation' | 'forbidden' | 'unknown';

export type UpdateProfileResult = { status: 'saved'; profile: StaffProfile } | { status: 'error'; code: ProfileErrorCode };

export type PhotoErrorCode = 'invalid_image' | 'too_large' | 'forbidden' | 'unknown';

export type UpdatePhotoResult = { status: 'saved'; photo: string | null } | { status: 'error'; code: PhotoErrorCode };
