import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { Pharmacist } from '@/components/illustrations';
import { ActionForm } from '@/components/forms/ActionForm';
import { TextField } from '@/components/forms/Fields';
import { Badge, Card, EmptyState } from '@/components/ui';
import type { BadgeVariant } from '@/components/ui';
import { requireAccess } from '@/features/auth/session';
import { acknowledgeAlertAction, refreshAlertsAction } from '@/features/pharmacy/actions';
import { listAlerts } from '@/features/pharmacy/data';
import { formatDate, formatDateTime } from '@/lib/format';

export const metadata: Metadata = { title: 'Stock alerts · Muna' };

const SEVERITY: Record<string, BadgeVariant> = { critical: 'danger', high: 'danger', warning: 'warning', info: 'info' };

/**
 * /pharmacy/alerts (FR-5.12 - 5.20; Pharmacist, Admin): low stock, expiring,
 * expired, out of stock. One open alert per problem; acknowledging needs a
 * note; alerts close by themselves when the problem is fixed.
 */
export default function AlertsPage() {
  return (
    <Suspense fallback={null}>
      <Alerts />
    </Suspense>
  );
}

async function Alerts() {
  await requireAccess('/pharmacy/alerts');
  await connection();
  const t = await getTranslations();
  const alerts = await listAlerts(false);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl text-forest">{t('alerts.title')}</h1>
          <p className="mt-1 text-ink-muted">{t('alerts.subtitle')}</p>
        </div>
        <ActionForm action={refreshAlertsAction} submitLabel={t('alerts.refresh')} submitVariant="secondary" inline />
      </div>

      {alerts.length === 0 ? (
        <EmptyState illustration={<Pharmacist size={170} />} title={t('pharmacy.alertsEmptyTitle')}>
          {t('pharmacy.alertsEmptyText')}
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {alerts.map((a) => (
            <li key={a.id}>
              <Card tone={a.status === 'acknowledged' ? 'mist' : 'white'} className="flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <Badge variant={SEVERITY[a.severity] ?? 'info'}>{t(`alerts.severity.${a.severity}`)}</Badge>
                      <span className="text-lg font-bold">{t(`alerts.type.${a.type}`)}</span>
                    </p>
                    <Link href={`/pharmacy/drugs/${a.drug_id}`} className="font-semibold text-forest underline-offset-4 hover:underline">
                      {a.drug_name} {a.strength} ({t(`drugForm.${a.form}`)})
                    </Link>
                    {a.batch_no && (
                      <p className="text-ink-muted">
                        {t('drugs.batchNo')}: <span className="font-mono">{a.batch_no}</span>
                        {a.expiry_date && <> · {t('drugs.expiry')}: <span className="font-mono">{formatDate(a.expiry_date)}</span></>}
                      </p>
                    )}
                  </div>
                  <span className="font-mono text-sm text-ink-muted">{formatDateTime(a.created_at)}</span>
                </div>
                {a.status === 'acknowledged' ? (
                  <p className="text-ink">
                    {t('alerts.acknowledgedBy', { name: a.acknowledged_by ?? '', date: a.acknowledged_at ? formatDateTime(a.acknowledged_at) : '' })}
                    {a.note && <span className="mt-1 block italic">“{a.note}”</span>}
                  </p>
                ) : (
                  <ActionForm action={acknowledgeAlertAction} submitLabel={t('alerts.acknowledge')} submitVariant="secondary" inline>
                    <input type="hidden" name="alert_id" value={a.id} />
                    <TextField label={t('alerts.note')} name="note" maxLength={500} required className="min-w-64 flex-1" />
                  </ActionForm>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
