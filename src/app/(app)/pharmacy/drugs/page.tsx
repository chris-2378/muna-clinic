import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { ActionForm } from '@/components/forms/ActionForm';
import { Badge, Card, Input, Table } from '@/components/ui';
import type { TableColumn } from '@/components/ui';
import { requireAccess } from '@/features/auth/session';
import { saveDrugAction } from '@/features/pharmacy/actions';
import { DrugFields } from '@/features/pharmacy/DrugFields';
import { listDrugs } from '@/features/pharmacy/data';
import type { DrugRow } from '@/features/pharmacy/data';
import { formatDate } from '@/lib/format';

export const metadata: Metadata = { title: 'Drug library · Muna' };

/** /pharmacy/drugs (FR-5.1, FR-5.5; Pharmacist, Admin): the drug library with stock. */
export default function DrugsPage({ searchParams }: PageProps<'/pharmacy/drugs'>) {
  return (
    <Suspense fallback={null}>
      <Drugs searchParams={searchParams} />
    </Suspense>
  );
}

async function Drugs({ searchParams }: { searchParams: PageProps<'/pharmacy/drugs'>['searchParams'] }) {
  await requireAccess('/pharmacy/drugs');
  await connection();
  const t = await getTranslations();
  const params = await searchParams;
  const query = typeof params.q === 'string' ? params.q.trim().slice(0, 60) : '';
  const drugs = await listDrugs(query, true);

  const columns: TableColumn<DrugRow>[] = [
    {
      id: 'name',
      header: t('drugs.name'),
      isRowHeader: true,
      cell: (d) => (
        <span className="flex flex-col">
          <Link href={`/pharmacy/drugs/${d.id}`} className="font-semibold text-forest underline-offset-4 hover:underline">
            {d.name} {d.strength}
          </Link>
          <span className="text-sm text-ink-muted">
            {t(`drugForm.${d.form}`)} · {t('drugs.packOf', { n: d.pack_size, unit: d.base_unit })}
          </span>
        </span>
      ),
    },
    {
      id: 'stock',
      header: t('drugs.stock'),
      mono: true,
      cell: (d) => (
        <span className={d.stock_units !== null && d.stock_units <= d.reorder_level ? 'font-semibold text-danger' : ''}>
          {d.stock_units ?? 0} {d.base_unit}
        </span>
      ),
    },
    { id: 'reorder', header: t('drugs.reorderLevel'), mono: true, cell: (d) => d.reorder_level },
    { id: 'expiry', header: t('drugs.nextExpiry'), mono: true, cell: (d) => (d.next_expiry ? formatDate(d.next_expiry) : '—') },
    {
      id: 'status',
      header: t('drugs.status'),
      cell: (d) => (
        <span className="flex flex-wrap gap-1">
          {!d.is_active && <Badge variant="neutral">{t('drugs.inactive')}</Badge>}
          {(d.open_alerts ?? 0) > 0 && <Badge variant="warning">{t('drugs.alerts', { count: d.open_alerts ?? 0 })}</Badge>}
        </span>
      ),
    },
  ];

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <h1 className="text-4xl text-forest">{t('drugs.title')}</h1>
      <form method="get" className="flex gap-3">
        <label htmlFor="drug-q" className="sr-only">
          {t('common.search')}
        </label>
        <Input id="drug-q" name="q" defaultValue={query} placeholder={t('drugs.searchPlaceholder')} className="max-w-md" />
      </form>
      <Table caption={t('drugs.title')} columns={columns} rows={drugs} getRowKey={(d) => d.id} emptyState={t('drugs.none')} />

      <Card tone="mist">
        <details>
          <summary className="cursor-pointer text-xl font-bold text-forest">{t('drugs.addTitle')}</summary>
          <ActionForm action={saveDrugAction} submitLabel={t('drugs.add')} className="mt-4">
            <DrugFields />
          </ActionForm>
        </details>
      </Card>
    </div>
  );
}
