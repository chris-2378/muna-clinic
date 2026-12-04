import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { Pharmacist } from '@/components/illustrations';
import { ActionButton, ActionForm } from '@/components/forms/ActionForm';
import { CheckboxField, TextField } from '@/components/forms/Fields';
import { Badge, ButtonLink, Card, EmptyState, Table } from '@/components/ui';
import type { TableColumn } from '@/components/ui';
import { requireAccess } from '@/features/auth/session';
import { disposeExpiredAction, receiveStockAction, saveDrugAction } from '@/features/pharmacy/actions';
import { listBatches, listDrugs } from '@/features/pharmacy/data';
import type { BatchRow } from '@/features/pharmacy/data';
import { DrugFields } from '@/features/pharmacy/DrugFields';
import { todayInClinic } from '@/lib/dates';
import { formatDate } from '@/lib/format';

export const metadata: Metadata = { title: 'Drug · Muna' };

/**
 * /pharmacy/drugs/[id] (Pharmacist, Admin): edit the drug (FR-5.1), its
 * batches with expiry (FR-5.2), receive stock in boxes (FR-5.3, W22, W23)
 * and remove expired units (W21).
 */
export default function DrugPage({ params }: PageProps<'/pharmacy/drugs/[id]'>) {
  return (
    <Suspense fallback={null}>
      <Drug params={params} />
    </Suspense>
  );
}

async function Drug({ params }: { params: PageProps<'/pharmacy/drugs/[id]'>['params'] }) {
  const { id } = await params;
  await requireAccess(`/pharmacy/drugs/${id}`);
  await connection();
  const t = await getTranslations();
  const drug = (await listDrugs('', true)).find((d) => d.id === id);
  if (!drug) {
    return (
      <EmptyState illustration={<Pharmacist size={170} />} title={t('common.errorNotFound')}>
        <ButtonLink href="/pharmacy/drugs" variant="secondary">
          {t('common.back')}
        </ButtonLink>
      </EmptyState>
    );
  }
  const batches = await listBatches(id);

  const columns: TableColumn<BatchRow>[] = [
    { id: 'batch', header: t('drugs.batchNo'), isRowHeader: true, mono: true, cell: (b) => b.batch_no },
    {
      id: 'expiry',
      header: t('drugs.expiry'),
      mono: true,
      cell: (b) => (
        <span className="flex items-center gap-2">
          {formatDate(b.expiry_date)}
          {b.is_expired && <Badge variant="danger">{t('drugs.expired')}</Badge>}
        </span>
      ),
    },
    { id: 'qty', header: t('drugs.quantity'), mono: true, cell: (b) => `${b.qty_units} ${drug.base_unit}` },
    {
      id: 'actions',
      header: t('queue.columns.actions'),
      cell: (b) =>
        b.is_expired && b.qty_units > 0 ? (
          <ActionButton
            action={disposeExpiredAction}
            fields={{ batch_id: b.id, drug_id: drug.id }}
            label={t('drugs.dispose')}
            variant="danger"
            confirmText={t('drugs.confirmDispose')}
          />
        ) : null,
    },
  ];

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl text-forest">
            {drug.name} {drug.strength}
          </h1>
          <p className="mt-1 text-ink-muted">
            {t(`drugForm.${drug.form}`)} · {t('drugs.packOf', { n: drug.pack_size, unit: drug.base_unit })}
          </p>
          <p className="mt-2 text-xl">
            {t('drugs.stock')}:{' '}
            <span className="font-mono font-semibold text-forest">
              {drug.stock_units ?? 0} {drug.base_unit}
            </span>
          </p>
        </div>
        <ButtonLink href="/pharmacy/drugs" variant="ghost">
          {t('common.back')}
        </ButtonLink>
      </div>

      <Card className="flex flex-col gap-4">
        <h2 className="text-xl font-bold text-forest">{t('drugs.receiveTitle')}</h2>
        <ActionForm action={receiveStockAction} submitLabel={t('drugs.receive')} resetOnSuccess>
          <input type="hidden" name="drug_id" value={drug.id} />
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField label={t('drugs.batchNo')} name="batch_no" maxLength={60} required mono />
            <TextField label={t('drugs.expiry')} name="expiry_date" type="date" min={todayInClinic()} required />
            <TextField
              label={t('drugs.boxes')}
              hint={t('drugs.boxesHint', { n: drug.pack_size, unit: drug.base_unit })}
              name="boxes"
              inputMode="numeric"
              required
              mono
            />
          </div>
        </ActionForm>
      </Card>

      <Table caption={t('drugs.batches')} captionVisible columns={columns} rows={batches} getRowKey={(b) => b.id} emptyState={t('drugs.noBatches')} />

      <Card tone="mist">
        <details>
          <summary className="cursor-pointer text-xl font-bold text-forest">{t('drugs.editTitle')}</summary>
          <ActionForm action={saveDrugAction} submitLabel={t('common.save')} className="mt-4">
            <input type="hidden" name="id" value={drug.id} />
            <DrugFields drug={drug} />
            <CheckboxField label={t('drugs.active')} name="is_active" defaultChecked={drug.is_active} />
          </ActionForm>
        </details>
      </Card>
    </div>
  );
}
