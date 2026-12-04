import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { Pharmacist } from '@/components/illustrations';
import { ActionButton, ActionForm } from '@/components/forms/ActionForm';
import { AutoRefresh } from '@/components/forms/AutoRefresh';
import { TextField } from '@/components/forms/Fields';
import { Badge, ButtonLink, Card, EmptyState } from '@/components/ui';
import { requireAccess } from '@/features/auth/session';
import { cancelPrescriptionAction } from '@/features/clinic/actions';
import { dispenseAction } from '@/features/pharmacy/actions';
import { getPharmacyQueue } from '@/features/pharmacy/data';
import type { PharmacyQueueRow } from '@/features/pharmacy/data';
import { formatDateTime } from '@/lib/format';

export const metadata: Metadata = { title: 'Pharmacy · Muna' };

/**
 * /pharmacy (F5, Pharmacist): prescriptions waiting to be dispensed, oldest
 * first (FR-5.7). Dispensing takes the earliest-expiring batches first and
 * never an expired batch (FR-5.8 - 5.10); partial dispensing when short.
 */
export default function PharmacyPage() {
  return (
    <Suspense fallback={null}>
      <Pharmacy />
    </Suspense>
  );
}

async function Pharmacy() {
  await requireAccess('/pharmacy');
  await connection();
  const t = await getTranslations();
  const rows = await getPharmacyQueue();
  const groups = new Map<string, PharmacyQueueRow[]>();
  for (const r of rows) groups.set(r.prescription_id, [...(groups.get(r.prescription_id) ?? []), r]);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <AutoRefresh seconds={20} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl text-forest">{t('pharmacy.title')}</h1>
          <p className="mt-1 text-ink-muted">{t('pharmacy.subtitle', { count: groups.size })}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/pharmacy/drugs" variant="secondary">
            {t('nav.drugLibrary')}
          </ButtonLink>
          <ButtonLink href="/pharmacy/alerts" variant="secondary">
            {t('nav.alerts')}
          </ButtonLink>
        </div>
      </div>

      {groups.size === 0 ? (
        <EmptyState illustration={<Pharmacist size={170} />} title={t('pharmacy.emptyTitle')}>
          {t('pharmacy.emptyText')}
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-4">
          {[...groups.entries()].map(([id, items]) => {
            const first = items[0]!;
            const nothingDispensed = items.every((i) => i.dispensed_units === 0);
            return (
              <li key={id}>
                <Card className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xl font-bold text-forest">{first.full_name}</p>
                      <p className="font-mono text-ink-muted">{first.muna_id}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1 text-sm text-ink-muted">
                      <Badge variant={first.prescription_status === 'pending' ? 'info' : 'warning'} showIcon={false}>
                        {t(`rxStatus.${first.prescription_status}`)}
                      </Badge>
                      <span>{t('pharmacy.by', { name: first.prescriber_name ?? '' })}</span>
                      <span className="font-mono">{formatDateTime(first.prescribed_at)}</span>
                    </div>
                  </div>
                  <ul className="flex flex-col divide-y divide-line">
                    {items.map((it) => {
                      const remaining = it.quantity_units - it.dispensed_units;
                      return (
                        <li key={it.item_id} className="flex flex-col gap-2 py-3">
                          <p>
                            <span className="font-semibold">
                              {it.drug_name} {it.strength}
                            </span>{' '}
                            ({t(`drugForm.${it.form}`)}) · {it.dose}, {it.frequency}, {t('consultation.forDays', { days: it.duration_days })}
                          </p>
                          <p className="flex flex-wrap gap-4 text-sm">
                            <span>
                              {t('pharmacy.prescribed')}: <span className="font-mono">{it.quantity_units} {it.base_unit}</span>
                            </span>
                            <span>
                              {t('pharmacy.given')}: <span className="font-mono">{it.dispensed_units}</span>
                            </span>
                            <span className={it.stock_units < remaining ? 'font-semibold text-danger' : ''}>
                              {t('pharmacy.inStock')}: <span className="font-mono">{it.stock_units}</span>
                            </span>
                          </p>
                          {remaining > 0 && (
                            <ActionForm action={dispenseAction} submitLabel={t('pharmacy.dispense')} inline>
                              <input type="hidden" name="item_id" value={it.item_id} />
                              <TextField
                                label={t('pharmacy.quantity', { unit: it.base_unit })}
                                name="qty_units"
                                inputMode="numeric"
                                defaultValue={String(Math.min(remaining, Math.max(it.stock_units, 0)) || remaining)}
                                mono
                                required
                              />
                            </ActionForm>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  {nothingDispensed && (
                    <ActionButton
                      action={cancelPrescriptionAction}
                      fields={{ prescription_id: id }}
                      label={t('pharmacy.cancelRx')}
                      variant="ghost"
                      confirmText={t('consultation.confirmCancelRx')}
                    />
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
