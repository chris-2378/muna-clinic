/**
 * Profile form rules (client for quick feedback, server again on save).
 * Error messages are translation keys under "profile.validation".
 */
import { z } from 'zod';
import { normalizePhone, normalizeText, toLocalPhone } from '@/features/patients/validation';
import type { Role } from '@/lib/roles';
import type { ProfileDetails, StaffProfile } from './types';

/** Roles that hold a professional registration number (medical, nursing, lab, pharmacy councils). */
export const CLINICAL_ROLES: readonly Role[] = ['doctor', 'nurse', 'lab_tech', 'pharmacist'];

export function hasRegistrationNumber(role: Role): boolean {
  return CLINICAL_ROLES.includes(role);
}

const NAME_PATTERN = /^[\p{L}][\p{L}\s'’-]*$/u;
const TITLE_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N}\s'’.,()/&-]*$/u;
const REGISTRATION_PATTERN = /^[A-Za-z0-9][A-Za-z0-9/ .-]*$/;

/** Photo rules (client resizes before upload; the server re-checks). */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const PHOTO_MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // the file the user picks
export const PHOTO_EDGE_PX = 320; // stored as a 320 x 320 JPEG
export const PHOTO_MAX_DATA_URL_LENGTH = 400_000; // about 300 KB once resized
export const PHOTO_DATA_URL = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;

export type ProfileValidationKey =
  | 'phoneInvalid'
  | 'titleLength'
  | 'titleInvalid'
  | 'registrationLength'
  | 'registrationInvalid'
  | 'contactNameLength'
  | 'contactNameInvalid'
  | 'contactPhoneInvalid'
  | 'contactIncomplete';

export type ProfileValidationMessage = `profile.validation.${ProfileValidationKey}`;
const message = (key: ProfileValidationKey): ProfileValidationMessage => `profile.validation.${key}`;

export const profileFormSchema = z
  .object({
    phone: z.string(),
    title: z.string(),
    registrationNumber: z.string(),
    emergencyContactName: z.string(),
    emergencyContactPhone: z.string(),
  })
  .superRefine((values, ctx) => {
    const issue = (path: keyof typeof values, key: ProfileValidationKey) =>
      ctx.addIssue({ code: 'custom', path: [path], message: message(key) });

    if (values.phone.trim() !== '' && normalizePhone(values.phone) === null) issue('phone', 'phoneInvalid');

    const title = normalizeText(values.title);
    if (title !== '' && (title.length < 2 || title.length > 60)) issue('title', 'titleLength');
    else if (title !== '' && !TITLE_PATTERN.test(title)) issue('title', 'titleInvalid');

    const registration = values.registrationNumber.trim();
    if (registration !== '' && (registration.length < 3 || registration.length > 30)) issue('registrationNumber', 'registrationLength');
    else if (registration !== '' && !REGISTRATION_PATTERN.test(registration)) issue('registrationNumber', 'registrationInvalid');

    const contactName = normalizeText(values.emergencyContactName);
    const contactPhone = values.emergencyContactPhone.trim();
    if (contactName !== '' && (contactName.length < 3 || contactName.length > 100)) issue('emergencyContactName', 'contactNameLength');
    else if (contactName !== '' && !NAME_PATTERN.test(contactName)) issue('emergencyContactName', 'contactNameInvalid');
    if (contactPhone !== '' && normalizePhone(contactPhone) === null) issue('emergencyContactPhone', 'contactPhoneInvalid');
    if ((contactName === '') !== (contactPhone === '')) {
      issue(contactName === '' ? 'emergencyContactName' : 'emergencyContactPhone', 'contactIncomplete');
    }
  })
  .transform(
    (values): ProfileDetails => {
      const orNull = (value: string) => (value === '' ? null : value);
      return {
        phone: values.phone.trim() === '' ? null : normalizePhone(values.phone),
        title: orNull(normalizeText(values.title)),
        registrationNumber: orNull(values.registrationNumber.trim().toUpperCase()),
        emergencyContactName: orNull(normalizeText(values.emergencyContactName)),
        emergencyContactPhone: values.emergencyContactPhone.trim() === '' ? null : normalizePhone(values.emergencyContactPhone),
      };
    },
  );

export type ProfileFormValues = z.input<typeof profileFormSchema>;
export type ProfileFormErrors = Partial<Record<keyof ProfileFormValues, ProfileValidationMessage>>;

export function toProfileFormValues(profile: StaffProfile): ProfileFormValues {
  return {
    phone: profile.phone ? toLocalPhone(profile.phone) : '',
    title: profile.title ?? '',
    registrationNumber: profile.registrationNumber ?? '',
    emergencyContactName: profile.emergencyContactName ?? '',
    emergencyContactPhone: profile.emergencyContactPhone ? toLocalPhone(profile.emergencyContactPhone) : '',
  };
}

export function toProfileFieldErrors(error: z.ZodError): ProfileFormErrors {
  const errors: ProfileFormErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === 'string' && field in EMPTY_ERRORS_SHAPE && !errors[field as keyof ProfileFormValues]) {
      errors[field as keyof ProfileFormValues] = issue.message as ProfileValidationMessage;
    }
  }
  return errors;
}

const EMPTY_ERRORS_SHAPE: Record<keyof ProfileFormValues, true> = {
  phone: true,
  title: true,
  registrationNumber: true,
  emergencyContactName: true,
  emergencyContactPhone: true,
};
