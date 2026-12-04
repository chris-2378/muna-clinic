import { Crown, UserPlus } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { ActionForm } from '@/components/forms/ActionForm';
import { CheckboxField, SelectField, TextField } from '@/components/forms/Fields';
import { Badge, Card, ICON_STROKE } from '@/components/ui';
import { createStaffAction, resetPasswordAction, updateStaffAction } from '@/features/admin/actions';
import { listStaff } from '@/features/admin/data';
import { CredentialsForm } from '@/features/admin/StaffForms';
import { requireAccess } from '@/features/auth/session';
import { formatDate, formatDateTime } from '@/lib/format';
import { ROLES } from '@/lib/roles';

export const metadata: Metadata = { title: 'Staff accounts · Muna' };

/**
 * /admin/users (FR-9.1, FR-9.2, FR-9.7; Admin only). There is no public
 * sign-up: the Admin creates each account here (name, email, role) and
 * sends the person the sign-in link and temporary password. The person then
 * signs in with that password or with Google (same email).
 */
export default function StaffPage() {
  return (
    <Suspense fallback={null}>
      <Staff />
    </Suspense>
  );
}

async function Staff() {
  const user = await requireAccess('/admin/users');
  await connection();
  const t = await getTranslations();
  const staff = await listStaff();
  const roleOptions = ROLES.map((r) => ({ value: r, label: t(`roles.${r}`) }));
  const activeCount = staff.filter((s) => s.is_active).length;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div>
        <h1 className="text-4xl text-forest">{t('staff.title')}</h1>
        <p className="mt-1 text-ink-muted">{t('staff.subtitle', { active: activeCount, total: staff.length })}</p>
      </div>

      <Card tone="mint" className="flex flex-col gap-4">
        <h2 className="flex items-center gap-2 text-xl font-bold text-forest">
          <UserPlus aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
          {t('staff.createTitle')}
        </h2>
        <p className="text-ink">{t('staff.createHint')}</p>
        <CredentialsForm action={createStaffAction} submitLabel={t('staff.create')} resetOnSuccess>
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField label={t('staff.fullName')} name="full_name" maxLength={120} autoComplete="off" required />
            <TextField label={t('staff.email')} name="email" type="email" maxLength={254} autoComplete="off" required />
            <SelectField label={t('staff.role')} name="role" options={roleOptions} placeholder={t('staff.chooseRole')} required />
          </div>
        </CredentialsForm>
      </Card>

      <ul className="flex flex-col gap-3">
        {staff.map((s) => {
          const self = s.id === user.id;
          return (
            <li key={s.id}>
              <Card tone={s.is_active ? 'white' : 'mist'} className="flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="flex flex-wrap items-center gap-2 text-lg font-bold text-ink">
                      {s.full_name}
                      {s.is_super_admin && (
                        <Badge variant="success" showIcon={false}>
                          <Crown aria-hidden="true" strokeWidth={ICON_STROKE} className="mr-1 inline h-4 w-4" />
                          {t('staff.superAdmin')}
                        </Badge>
                      )}
                      {self && <Badge variant="info" showIcon={false}>{t('staff.you')}</Badge>}
                      {!s.is_active && <Badge variant="neutral">{t('staff.inactive')}</Badge>}
                    </p>
                    <p className="font-mono text-sm text-ink-muted">{s.email ?? '—'}</p>
                  </div>
                  <div className="text-right text-sm text-ink-muted">
                    <p>{t(`roles.${s.role}`)}</p>
                    <p>{t('staff.since', { date: formatDate(s.created_at) })}</p>
                    <p>{s.last_sign_in_at ? t('staff.lastSignIn', { date: formatDateTime(s.last_sign_in_at) }) : t('staff.neverSignedIn')}</p>
                  </div>
                </div>
                <details>
                  <summary className="cursor-pointer font-semibold text-forest">{t('staff.manage')}</summary>
                  <div className="mt-3 flex flex-col gap-4">
                    <ActionForm action={updateStaffAction} submitLabel={t('common.save')} submitVariant="secondary">
                      <input type="hidden" name="user_id" value={s.id} />
                      <div className="grid gap-4 sm:grid-cols-2">
                        <TextField label={t('staff.fullName')} name="full_name" defaultValue={s.full_name} maxLength={120} required />
                        <SelectField
                          label={t('staff.role')}
                          name="role"
                          defaultValue={s.role}
                          options={roleOptions}
                          disabled={self || s.is_super_admin}
                          required
                        />
                      </div>
                      {(self || s.is_super_admin) && <input type="hidden" name="role" value={s.role} />}
                      {self || s.is_super_admin ? (
                        <>
                          <input type="hidden" name="is_active" value="on" />
                          <p className="text-sm text-ink-muted">{t('staff.protected')}</p>
                        </>
                      ) : (
                        <CheckboxField label={t('staff.active')} name="is_active" defaultChecked={s.is_active} />
                      )}
                    </ActionForm>
                    {!self && !s.is_super_admin && (
                      <CredentialsForm
                        action={resetPasswordAction}
                        submitLabel={t('staff.resetPassword')}
                        submitVariant="ghost"
                        confirmText={t('staff.confirmReset', { name: s.full_name })}
                        inline
                      >
                        <input type="hidden" name="user_id" value={s.id} />
                      </CredentialsForm>
                    )}
                  </div>
                </details>
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
