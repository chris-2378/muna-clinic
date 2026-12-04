/**
 * Patient validation (FR-1.1 + decision 12). Shared by the form (client) and
 * the Server Actions (server re-validates; never trust the browser).
 *
 * Error messages are translation keys, e.g. "patients.validation.phoneInvalid".
 * Show them with the root translator: t(error).
 */
import { z } from 'zod';
import { calculateAge, estimatedAgeToBirthDate, isValidIsoDate, todayInClinic } from '@/lib/dates';
import type { Patient, PatientInput } from './types';

export const NAME_MIN = 3;
export const NAME_MAX = 100;
export const ADDRESS_MIN = 2;
export const ADDRESS_MAX = 150;
export const AGE_MAX = 120;

export type PatientValidationKey =
  | 'fullNameRequired'
  | 'fullNameTooShort'
  | 'fullNameTooLong'
  | 'fullNameInvalid'
  | 'sexRequired'
  | 'dobRequired'
  | 'dobInvalid'
  | 'dobFuture'
  | 'dobTooOld'
  | 'estimatedAgeRequired'
  | 'estimatedAgeInvalid'
  | 'phoneRequired'
  | 'phoneInvalid'
  | 'addressRequired'
  | 'addressTooShort'
  | 'addressTooLong';

export type PatientValidationMessage = `patients.validation.${PatientValidationKey}`;

const message = (key: PatientValidationKey): PatientValidationMessage => `patients.validation.${key}`;

/* ---------- Normalisers ---------- */

/** Trims and collapses repeated spaces: "  Ngwà   Mirabel " -> "Ngwà Mirabel". */
export function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

/**
 * Cameroon phone -> "+237XXXXXXXXX", or null if invalid.
 * Accepts "677 000 111", "677-000-111", "+237 677000111", "00237677000111", "237677000111".
 */
export function normalizePhone(raw: string): string | null {
  const compact = raw.replace(/[\s.\-()]/g, '');
  const local = compact.replace(/^(?:\+|00)?237(?=\d{9}$)/, '');
  return /^[62]\d{8}$/.test(local) ? `+237${local}` : null;
}

/** "+237677000111" -> "677000111" (for pre-filling the edit form). */
export function toLocalPhone(phone: string): string {
  return phone.replace(/^\+237/, '');
}

/* ---------- Field rules (one error per field, first failing rule wins) ---------- */

/** Letters (accents allowed) separated by spaces, hyphens or apostrophes. */
const NAME_PATTERN = /^[\p{L}\p{M}]+(?:[ '’-]+[\p{L}\p{M}]+)*$/u;

function checkName(value: string): PatientValidationKey | null {
  if (value === '') return 'fullNameRequired';
  if (value.length < NAME_MIN) return 'fullNameTooShort';
  if (value.length > NAME_MAX) return 'fullNameTooLong';
  if (!NAME_PATTERN.test(value)) return 'fullNameInvalid';
  return null;
}

function checkPhone(value: string): PatientValidationKey | null {
  if (value.trim() === '') return 'phoneRequired';
  return normalizePhone(value) === null ? 'phoneInvalid' : null;
}

function checkAddress(value: string): PatientValidationKey | null {
  if (value === '') return 'addressRequired';
  if (value.length < ADDRESS_MIN) return 'addressTooShort';
  if (value.length > ADDRESS_MAX) return 'addressTooLong';
  return null;
}

function checkBirthDate(value: string, today: string): PatientValidationKey | null {
  if (value === '') return 'dobRequired';
  if (!isValidIsoDate(value)) return 'dobInvalid';
  const age = calculateAge(value, today);
  if (!age || age.totalMonths < 0 || value > today) return 'dobFuture';
  if (age.years > AGE_MAX) return 'dobTooOld';
  return null;
}

function parseEstimatedAge(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d{1,3}$/.test(trimmed)) return null;
  const age = Number(trimmed);
  return age <= AGE_MAX ? age : null;
}

function checkEstimatedAge(value: string): PatientValidationKey | null {
  if (value.trim() === '') return 'estimatedAgeRequired';
  return parseEstimatedAge(value) === null ? 'estimatedAgeInvalid' : null;
}

/* ---------- Form schema: raw form strings -> PatientInput ---------- */

export const DOB_MODES = ['known', 'estimated'] as const;
export type DobMode = (typeof DOB_MODES)[number];

export const patientFormSchema = z
  .object({
    full_name: z.string(),
    sex: z.string(),
    dob_mode: z.enum(DOB_MODES),
    date_of_birth: z.string(), // from <input type="date">: "YYYY-MM-DD" or ""
    estimated_age: z.string(),
    phone: z.string(),
    address: z.string(),
    next_of_kin_name: z.string(),
    next_of_kin_phone: z.string(),
  })
  .superRefine((values, ctx) => {
    const today = todayInClinic();
    const issue = (path: keyof typeof values, key: PatientValidationKey | null): void => {
      if (key) ctx.addIssue({ code: 'custom', path: [path], message: message(key) });
    };

    issue('full_name', checkName(normalizeText(values.full_name)));
    issue('sex', values.sex === 'male' || values.sex === 'female' ? null : 'sexRequired');
    if (values.dob_mode === 'known') {
      issue('date_of_birth', checkBirthDate(values.date_of_birth, today));
    } else {
      issue('estimated_age', checkEstimatedAge(values.estimated_age));
    }
    issue('phone', checkPhone(values.phone));
    issue('address', checkAddress(normalizeText(values.address)));

    // Next of kin is optional, but if filled in it follows the same rules.
    const kinName = normalizeText(values.next_of_kin_name);
    if (kinName !== '') issue('next_of_kin_name', checkName(kinName));
    if (values.next_of_kin_phone.trim() !== '') issue('next_of_kin_phone', checkPhone(values.next_of_kin_phone));
  })
  .transform((values): PatientInput => {
    const estimatedAge = values.dob_mode === 'estimated' ? parseEstimatedAge(values.estimated_age) : null;
    const kinName = normalizeText(values.next_of_kin_name);
    const kinPhone = values.next_of_kin_phone.trim();
    return {
      full_name: normalizeText(values.full_name),
      sex: values.sex === 'female' ? 'female' : 'male', // already validated above
      date_of_birth: estimatedAge === null ? values.date_of_birth : estimatedAgeToBirthDate(estimatedAge),
      dob_is_estimated: estimatedAge !== null,
      phone: normalizePhone(values.phone) ?? '',
      address: normalizeText(values.address),
      next_of_kin_name: kinName === '' ? null : kinName,
      next_of_kin_phone: kinPhone === '' ? null : normalizePhone(kinPhone),
    };
  });

/** The raw values a form holds (all strings). */
export type PatientFormValues = z.input<typeof patientFormSchema>;

export const EMPTY_PATIENT_FORM: PatientFormValues = {
  full_name: '',
  sex: '',
  dob_mode: 'known',
  date_of_birth: '',
  estimated_age: '',
  phone: '',
  address: '',
  next_of_kin_name: '',
  next_of_kin_phone: '',
};

/** Pre-fills the edit form (/patients/[id]/edit) from a saved patient. */
export function toPatientFormValues(patient: Patient): PatientFormValues {
  const age = calculateAge(patient.date_of_birth);
  return {
    full_name: patient.full_name,
    sex: patient.sex,
    dob_mode: patient.dob_is_estimated ? 'estimated' : 'known',
    date_of_birth: patient.dob_is_estimated ? '' : patient.date_of_birth,
    estimated_age: patient.dob_is_estimated && age ? String(age.years) : '',
    phone: toLocalPhone(patient.phone),
    address: patient.address,
    next_of_kin_name: patient.next_of_kin_name ?? '',
    next_of_kin_phone: patient.next_of_kin_phone ? toLocalPhone(patient.next_of_kin_phone) : '',
  };
}

/* ---------- Server-side schema: re-checks an already normalised PatientInput ---------- */

const E164_CM = /^\+237[62]\d{8}$/;

export const patientInputSchema = z.object({
  full_name: z.string().refine((v) => checkName(v) === null, { message: message('fullNameInvalid') }),
  sex: z.enum(['male', 'female'], { message: message('sexRequired') }),
  date_of_birth: z
    .string()
    .refine((v) => checkBirthDate(v, todayInClinic()) === null, { message: message('dobInvalid') }),
  dob_is_estimated: z.boolean(),
  phone: z.string().regex(E164_CM, { message: message('phoneInvalid') }),
  address: z.string().refine((v) => checkAddress(v) === null, { message: message('addressRequired') }),
  next_of_kin_name: z
    .string()
    .nullable()
    .refine((v) => v === null || checkName(v) === null, { message: message('fullNameInvalid') }),
  next_of_kin_phone: z
    .string()
    .nullable()
    .refine((v) => v === null || E164_CM.test(v), { message: message('phoneInvalid') }),
}) satisfies z.ZodType<PatientInput>;

/** Field name -> first error message key, for showing errors next to inputs. */
export type PatientFormErrors = Partial<Record<keyof PatientFormValues, PatientValidationMessage>>;

export function toFieldErrors(error: z.ZodError): PatientFormErrors {
  const errors: PatientFormErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === 'string' && field in EMPTY_PATIENT_FORM && !(field in errors)) {
      errors[field as keyof PatientFormValues] = issue.message as PatientValidationMessage;
    }
  }
  return errors;
}
