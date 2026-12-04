'use client';

/**
 * Register (/patients/new) and edit (/patients/[id]/edit) form: FR-1.1, FR-1.5,
 * FR-1.6, W5 (estimated age), W6 (duplicates). Validation runs here for quick
 * feedback and again on the server. No decorative motion: it is a work screen.
 */
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { AlertBanner, Button, ButtonLink, FormField, Input, Select } from '@/components/ui';
import { cn } from '@/lib/cn';
import { todayInClinic } from '@/lib/dates';
import { createPatient, updatePatient } from './data';
import { DuplicatesModal } from './DuplicatesModal';
import { RegistrationSuccess } from './RegistrationSuccess';
import type { Patient, PatientActionError, PatientInput, PatientSummary } from './types';
import { EMPTY_PATIENT_FORM, patientFormSchema, toFieldErrors } from './validation';
import type { PatientFormErrors, PatientFormValues } from './validation';

type FieldName = keyof PatientFormValues;

/** Form order: the first invalid field in this order gets focus. */
const FIELD_ORDER: readonly FieldName[] = [
  'full_name',
  'sex',
  'date_of_birth',
  'estimated_age',
  'phone',
  'address',
  'next_of_kin_name',
  'next_of_kin_phone',
];

/** Today in the clinic, read in the browser only (the server render has no "today"). */
const subscribeNever = () => () => {};
function useClinicToday(): string | undefined {
  return useSyncExternalStore(subscribeNever, todayInClinic, () => undefined);
}

const fieldId = (name: FieldName): string => `patient-${name.replace(/_/g, '-')}`;

type FormErrorKey =
  | 'patients.form.errorValidation'
  | 'common.errorForbidden'
  | 'common.errorNotFound'
  | 'common.errorGeneric'
  | 'common.errorNetwork';

const ACTION_ERROR_KEYS = {
  validation: 'patients.form.errorValidation',
  forbidden: 'common.errorForbidden',
  not_found: 'common.errorNotFound',
  unknown: 'common.errorGeneric',
} as const satisfies Record<PatientActionError['code'], FormErrorKey>;

export type PatientFormProps =
  | { mode: 'create'; patientId?: undefined; initialValues?: undefined }
  | { mode: 'edit'; patientId: string; initialValues: PatientFormValues };

export function PatientForm(props: PatientFormProps) {
  const { mode } = props;
  const t = useTranslations();
  const router = useRouter();
  const [values, setValues] = useState<PatientFormValues>(props.initialValues ?? EMPTY_PATIENT_FORM);
  const [errors, setErrors] = useState<PatientFormErrors>({});
  const [formError, setFormError] = useState<FormErrorKey | null>(null);
  const [invalidCount, setInvalidCount] = useState(0);
  const [pending, setPending] = useState(false);
  const [duplicates, setDuplicates] = useState<PatientSummary[] | null>(null);
  const [pendingInput, setPendingInput] = useState<PatientInput | null>(null);
  const [created, setCreated] = useState<Patient | null>(null);
  const today = useClinicToday();

  const set = (name: FieldName) => (value: string) => {
    setValues((current) => ({ ...current, [name]: value }));
  };

  const save = async (input: PatientInput, confirmedNew: boolean) => {
    setFormError(null);
    setPending(true);
    try {
      const result =
        mode === 'create'
          ? await createPatient(input, { confirmedNew })
          : await updatePatient(props.patientId, input, { confirmedNew });

      if (result.status === 'duplicates') {
        setPendingInput(input);
        setDuplicates(result.matches);
        return;
      }
      setDuplicates(null);
      if (result.status === 'error') {
        setFormError(ACTION_ERROR_KEYS[result.code]);
        return;
      }
      if (result.status === 'created') {
        setCreated(result.patient);
        window.scrollTo({ top: 0 });
        return;
      }
      router.push(`/patients/${result.patient.id}?updated=1`);
      router.refresh();
    } catch {
      setDuplicates(null);
      setFormError('common.errorNetwork');
    } finally {
      setPending(false);
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = patientFormSchema.safeParse(values);
    if (!parsed.success) {
      const fieldErrors = toFieldErrors(parsed.error);
      setErrors(fieldErrors);
      setInvalidCount(Object.keys(fieldErrors).length);
      setFormError(null);
      const first = FIELD_ORDER.find((name) => fieldErrors[name]);
      if (first) document.getElementById(fieldId(first))?.focus();
      return;
    }
    setErrors({});
    setInvalidCount(0);
    void save(parsed.data, false);
  };

  const reset = () => {
    setCreated(null);
    setValues(EMPTY_PATIENT_FORM);
    setErrors({});
    setPendingInput(null);
    window.scrollTo({ top: 0 });
  };

  if (created) return <RegistrationSuccess patient={created} onRegisterAnother={reset} />;

  const error = (name: FieldName): string | undefined => {
    const key = errors[name];
    return key ? t(key) : undefined;
  };
  const optional = t('common.optional');

  return (
    <>
      <form noValidate onSubmit={submit} className="flex flex-col gap-6">
        <p className="text-ink-muted">{t('patients.form.requiredNote')}</p>

        {invalidCount > 0 && (
          <AlertBanner variant="danger">{t('patients.form.fixErrors', { count: invalidCount })}</AlertBanner>
        )}
        {formError && <AlertBanner variant="danger">{t(formError)}</AlertBanner>}

        <FormSection title={t('patients.form.sectionIdentity')}>
          <FormField id={fieldId('full_name')} label={t('patients.fields.fullName')} hint={t('patients.hints.fullName')} required error={error('full_name')}>
            {(field) => (
              <Input
                {...field}
                name="full_name"
                autoComplete="off"
                autoCapitalize="words"
                maxLength={100}
                value={values.full_name}
                onChange={(e) => set('full_name')(e.target.value)}
              />
            )}
          </FormField>

          <FormField id={fieldId('sex')} label={t('patients.fields.sex')} required error={error('sex')}>
            {(field) => (
              <Select
                {...field}
                name="sex"
                value={values.sex}
                onChange={(e) => set('sex')(e.target.value)}
                placeholder={t('patients.form.selectSex')}
                options={[
                  { value: 'female', label: t('patients.fields.female') },
                  { value: 'male', label: t('patients.fields.male') },
                ]}
              />
            )}
          </FormField>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-base font-semibold text-ink">{t('patients.fields.dobMode')}</legend>
            <div className="flex flex-col gap-2 sm:flex-row">
              {(['known', 'estimated'] as const).map((modeOption) => (
                <label
                  key={modeOption}
                  className={cn(
                    'flex min-h-12 flex-1 cursor-pointer items-center gap-3 rounded-xl border px-4 py-2',
                    values.dob_mode === modeOption ? 'border-2 border-forest bg-mint' : 'border-line-strong bg-white',
                  )}
                >
                  <input
                    type="radio"
                    name="dob_mode"
                    value={modeOption}
                    checked={values.dob_mode === modeOption}
                    onChange={() => set('dob_mode')(modeOption)}
                    className="h-5 w-5 accent-forest"
                  />
                  {modeOption === 'known' ? t('patients.fields.dobKnown') : t('patients.fields.dobUnknown')}
                </label>
              ))}
            </div>
          </fieldset>

          {values.dob_mode === 'known' ? (
            <FormField id={fieldId('date_of_birth')} label={t('patients.fields.dateOfBirth')} required error={error('date_of_birth')}>
              {(field) => (
                <Input
                  {...field}
                  type="date"
                  name="date_of_birth"
                  mono
                  max={today}
                  value={values.date_of_birth}
                  onChange={(e) => set('date_of_birth')(e.target.value)}
                  className="sm:max-w-xs"
                />
              )}
            </FormField>
          ) : (
            <FormField
              id={fieldId('estimated_age')}
              label={t('patients.fields.estimatedAge')}
              hint={t('patients.hints.estimatedAge')}
              required
              error={error('estimated_age')}
            >
              {(field) => (
                <Input
                  {...field}
                  name="estimated_age"
                  inputMode="numeric"
                  mono
                  maxLength={3}
                  value={values.estimated_age}
                  onChange={(e) => set('estimated_age')(e.target.value)}
                  className="sm:max-w-40"
                />
              )}
            </FormField>
          )}
        </FormSection>

        <FormSection title={t('patients.form.sectionContact')}>
          <FormField id={fieldId('phone')} label={t('patients.fields.phone')} hint={t('patients.hints.phone')} required error={error('phone')}>
            {(field) => (
              <Input
                {...field}
                type="tel"
                name="phone"
                inputMode="tel"
                autoComplete="off"
                mono
                maxLength={20}
                value={values.phone}
                onChange={(e) => set('phone')(e.target.value)}
                className="sm:max-w-xs"
              />
            )}
          </FormField>

          <FormField id={fieldId('address')} label={t('patients.fields.address')} hint={t('patients.hints.address')} required error={error('address')}>
            {(field) => (
              <Input
                {...field}
                name="address"
                autoComplete="off"
                maxLength={150}
                value={values.address}
                onChange={(e) => set('address')(e.target.value)}
              />
            )}
          </FormField>
        </FormSection>

        <FormSection title={t('patients.form.sectionNextOfKin')}>
          <FormField id={fieldId('next_of_kin_name')} label={t('patients.fields.nextOfKinName')} optionalText={optional} error={error('next_of_kin_name')}>
            {(field) => (
              <Input
                {...field}
                name="next_of_kin_name"
                autoComplete="off"
                maxLength={100}
                value={values.next_of_kin_name}
                onChange={(e) => set('next_of_kin_name')(e.target.value)}
              />
            )}
          </FormField>

          <FormField
            id={fieldId('next_of_kin_phone')}
            label={t('patients.fields.nextOfKinPhone')}
            hint={t('patients.hints.phone')}
            optionalText={optional}
            error={error('next_of_kin_phone')}
          >
            {(field) => (
              <Input
                {...field}
                type="tel"
                name="next_of_kin_phone"
                inputMode="tel"
                autoComplete="off"
                mono
                maxLength={20}
                value={values.next_of_kin_phone}
                onChange={(e) => set('next_of_kin_phone')(e.target.value)}
                className="sm:max-w-xs"
              />
            )}
          </FormField>
        </FormSection>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          {mode === 'edit' && (
            <ButtonLink href={`/patients/${props.patientId}`} variant="ghost" size="lg">
              {t('patients.form.cancelEdit')}
            </ButtonLink>
          )}
          <Button type="submit" size="lg" loading={pending && duplicates === null}>
            {pending ? t('common.saving') : mode === 'create' ? t('patients.form.submitNew') : t('patients.form.submitEdit')}
          </Button>
        </div>
      </form>

      <DuplicatesModal
        open={duplicates !== null}
        mode={mode}
        matches={duplicates ?? []}
        input={pendingInput}
        confirming={pending}
        onBack={() => setDuplicates(null)}
        onConfirm={() => {
          if (pendingInput) void save(pendingInput, true);
        }}
      />
    </>
  );
}

function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5 rounded-2xl border border-line bg-white p-5 md:p-6">
      <h2 className="text-xl font-bold text-forest">{title}</h2>
      {children}
    </section>
  );
}
