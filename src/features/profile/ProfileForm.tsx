'use client';

/**
 * Edit my contact and professional details. Validation runs here for quick
 * feedback and again on the server. A work screen: no decorative motion.
 */
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { AlertBanner, Button, FormField, Input } from '@/components/ui';
import { updateMyProfile } from './data';
import type { ProfileErrorCode } from './types';
import { profileFormSchema, toProfileFieldErrors } from './validation';
import type { ProfileFormErrors, ProfileFormValues } from './validation';

type Field = keyof ProfileFormValues;
const FIELD_ORDER: readonly Field[] = ['phone', 'title', 'registrationNumber', 'emergencyContactName', 'emergencyContactPhone'];
const fieldId = (name: Field) => `profile-${name}`;

export function ProfileForm({ initialValues, showRegistration }: { initialValues: ProfileFormValues; showRegistration: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState<ProfileFormErrors>({});
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<'saved' | ProfileErrorCode | 'network' | null>(null);

  const set = (name: Field) => (value: string) => {
    setValues((current) => ({ ...current, [name]: value }));
    setResult(null);
  };
  const error = (name: Field) => (errors[name] ? t(errors[name]) : undefined);
  const optional = t('common.optional');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = profileFormSchema.safeParse(values);
    if (!parsed.success) {
      const fieldErrors = toProfileFieldErrors(parsed.error);
      setErrors(fieldErrors);
      setResult(null);
      const first = FIELD_ORDER.find((name) => fieldErrors[name]);
      if (first) document.getElementById(fieldId(first))?.focus();
      return;
    }
    setErrors({});
    setPending(true);
    try {
      const response = await updateMyProfile(values);
      setResult(response.status === 'saved' ? 'saved' : response.code);
      if (response.status === 'saved') router.refresh();
    } catch {
      setResult('network');
    } finally {
      setPending(false);
    }
  };

  const resultBanner =
    result === 'saved' ? (
      <AlertBanner variant="success">{t('profile.form.saved')}</AlertBanner>
    ) : result === 'validation' ? (
      <AlertBanner variant="danger">{t('profile.form.errorValidation')}</AlertBanner>
    ) : result === 'forbidden' ? (
      <AlertBanner variant="danger">{t('common.errorForbidden')}</AlertBanner>
    ) : result === 'network' ? (
      <AlertBanner variant="danger">{t('common.errorNetwork')}</AlertBanner>
    ) : result === 'unknown' ? (
      <AlertBanner variant="danger">{t('common.errorGeneric')}</AlertBanner>
    ) : null;

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-6">
      <div aria-live="polite">{resultBanner}</div>

      <Group title={t('profile.form.sectionContact')}>
        <FormField id={fieldId('phone')} label={t('profile.fields.phone')} hint={t('patients.hints.phone')} optionalText={optional} error={error('phone')}>
          {(field) => (
            <Input {...field} type="tel" inputMode="tel" autoComplete="tel" mono maxLength={20} value={values.phone} onChange={(e) => set('phone')(e.target.value)} />
          )}
        </FormField>
      </Group>

      <Group title={t('profile.form.sectionProfessional')}>
        <FormField id={fieldId('title')} label={t('profile.fields.title')} hint={t('profile.hints.title')} optionalText={optional} error={error('title')}>
          {(field) => <Input {...field} autoComplete="organization-title" maxLength={60} value={values.title} onChange={(e) => set('title')(e.target.value)} />}
        </FormField>
        {showRegistration && (
          <FormField
            id={fieldId('registrationNumber')}
            label={t('profile.fields.registrationNumber')}
            hint={t('profile.hints.registrationNumber')}
            optionalText={optional}
            error={error('registrationNumber')}
          >
            {(field) => (
              <Input {...field} autoComplete="off" autoCapitalize="characters" mono maxLength={30} value={values.registrationNumber} onChange={(e) => set('registrationNumber')(e.target.value)} />
            )}
          </FormField>
        )}
      </Group>

      <Group title={t('profile.form.sectionEmergency')} description={t('profile.hints.emergency')}>
        <FormField id={fieldId('emergencyContactName')} label={t('profile.fields.emergencyContactName')} optionalText={optional} error={error('emergencyContactName')}>
          {(field) => (
            <Input {...field} autoComplete="off" autoCapitalize="words" maxLength={100} value={values.emergencyContactName} onChange={(e) => set('emergencyContactName')(e.target.value)} />
          )}
        </FormField>
        <FormField
          id={fieldId('emergencyContactPhone')}
          label={t('profile.fields.emergencyContactPhone')}
          hint={t('patients.hints.phone')}
          optionalText={optional}
          error={error('emergencyContactPhone')}
        >
          {(field) => (
            <Input {...field} type="tel" inputMode="tel" autoComplete="off" mono maxLength={20} value={values.emergencyContactPhone} onChange={(e) => set('emergencyContactPhone')(e.target.value)} />
          )}
        </FormField>
      </Group>

      <div className="flex justify-stretch sm:justify-end">
        <Button type="submit" size="lg" loading={pending} fullWidth className="sm:w-auto">
          {pending ? t('common.saving') : t('profile.form.submit')}
        </Button>
      </div>
    </form>
  );
}

function Group({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-5 rounded-2xl border border-line bg-white p-5 md:p-6">
      <legend className="sr-only">{title}</legend>
      <div aria-hidden="true">
        <p className="text-xl font-bold text-forest">{title}</p>
        {description && <p className="mt-1 text-ink-muted">{description}</p>}
      </div>
      {children}
    </fieldset>
  );
}
