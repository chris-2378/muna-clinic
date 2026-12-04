import { HeartPulse, Search, Stethoscope } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { Nurse } from '@/components/illustrations';
import { ActionButton, ActionForm } from '@/components/forms/ActionForm';
import { AutoRefresh } from '@/components/forms/AutoRefresh';
import { SelectField } from '@/components/forms/Fields';
import { AlertBanner, ButtonLink, Card, EmptyState, ICON_STROKE, Input, Table } from '@/components/ui';
import type { TableColumn } from '@/components/ui';
import { requireAccess } from '@/features/auth/session';
import { addToQueueAction, callNextAction, setPriorityAction, setVisitStatusAction } from '@/features/clinic/actions';
import { listQueue, PRIORITIES } from '@/features/clinic/data';
import type { QueueRow } from '@/features/clinic/data';
import { PriorityBadge, StatusBadge } from '@/features/clinic/labels';
import { searchPatients } from '@/features/patients/data';
import { formatTime } from '@/lib/format';

export const metadata: Metadata = { title: 'Queue · Muna' };

/**
 * /queue (F2, SRS 10): today's queue for Receptionist, Nurse and Doctor.
 * Emergencies first, then other priorities, then arrival order (FR-2.2).
 * Refreshes every 15 seconds (FR-2.6).
 */
export default function QueuePage({ searchParams }: PageProps<'/queue'>) {
  return (
    <Suspense fallback={null}>
      <Queue searchParams={searchParams} />
    </Suspense>
  );
}

const OPEN = new Set(['waiting', 'vitals_done', 'in_consultation', 'waiting_for_lab']);

async function Queue({ searchParams }: { searchParams: PageProps<'/queue'>['searchParams'] }) {
  const user = await requireAccess('/queue');
  await connection();
  const t = await getTranslations();
  const params = await searchParams;
  const query = typeof params.q === 'string' ? params.q.trim().slice(0, 100) : '';
  const rows = await listQueue();
  const open = rows.filter((r) => OPEN.has(r.status));
  const closed = rows.filter((r) => !OPEN.has(r.status));
  const role = user.role;
  const priorityOptions = PRIORITIES.map((p) => ({ value: p, label: t(`priority.${p}`) }));

  const columns: TableColumn<QueueRow>[] = [
    { id: 'label', header: t('queue.columns.number'), cell: (r) => <span className="text-lg font-bold">{r.queue_label}</span>, mono: true },
    {
      id: 'patient',
      header: t('queue.columns.patient'),
      isRowHeader: true,
      cell: (r) => (
        <span className="flex flex-col">
          <Link href={`/patients/${r.patient_id}`} className="font-semibold text-forest underline-offset-4 hover:underline">
            {r.full_name}
          </Link>
          <span className="font-mono text-sm text-ink-muted">{r.muna_id}</span>
        </span>
      ),
    },
    { id: 'priority', header: t('queue.columns.priority'), cell: (r) => <PriorityBadge priority={r.priority} /> },
    {
      id: 'status',
      header: t('queue.columns.status'),
      cell: (r) => (
        <span className="flex flex-col gap-1">
          <StatusBadge status={r.status} />
          {r.called_by_name && <span className="text-sm text-ink-muted">{t('queue.with', { name: r.called_by_name })}</span>}
        </span>
      ),
    },
    { id: 'arrived', header: t('queue.columns.arrived'), cell: (r) => formatTime(r.created_at), mono: true },
    { id: 'actions', header: t('queue.columns.actions'), cell: (r) => <RowActions row={r} role={role} userId={user.id} /> },
  ];

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <AutoRefresh seconds={15} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl text-forest">{t('queue.title')}</h1>
          <p className="mt-1 text-ink-muted">{t('queue.subtitle', { count: open.length })}</p>
        </div>
        {role === 'doctor' && (
          <ActionForm action={callNextAction} submitLabel={t('queue.callNext')} submitVariant="accent" inline />
        )}
      </div>

      {params.saved === 'vitals' && <AlertBanner variant="success">{t('vitals.saved')}</AlertBanner>}

      {role === 'receptionist' && (
        <Card tone="mist" className="flex flex-col gap-4">
          <h2 className="flex items-center gap-2 text-xl font-bold text-forest">
            <Search aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
            {t('queue.addTitle')}
          </h2>
          <form method="get" className="flex flex-wrap gap-3">
            <label htmlFor="queue-q" className="sr-only">
              {t('queue.searchLabel')}
            </label>
            <Input id="queue-q" name="q" defaultValue={query} placeholder={t('queue.searchPlaceholder')} className="min-w-64 flex-1" />
            <ButtonLink href="/patients/new" variant="ghost">
              {t('patients.search.registerNew')}
            </ButtonLink>
          </form>
          {query.length >= 2 && <AddResults query={query} priorityOptions={priorityOptions} />}
        </Card>
      )}

      {open.length === 0 ? (
        <EmptyState illustration={<Nurse size={170} />} title={t('queue.emptyTitle')}>
          {t('queue.emptyText')}
        </EmptyState>
      ) : (
        <Table caption={t('queue.title')} columns={columns} rows={open} getRowKey={(r) => r.visit_id} />
      )}

      {role === 'nurse' && (
        <div className="flex flex-col gap-3">
          <h2 className="text-xl font-bold text-forest">{t('queue.priorityTitle')}</h2>
          <p className="text-ink-muted">{t('queue.priorityHint')}</p>
          <ul className="flex flex-col gap-2">
            {open
              .filter((r) => r.status === 'waiting' || r.status === 'vitals_done')
              .map((r) => (
                <li key={r.visit_id} className="rounded-2xl border border-line bg-white p-3">
                  <ActionForm action={setPriorityAction} submitLabel={t('common.save')} submitVariant="secondary" inline>
                    <span className="min-w-40 font-semibold">
                      <span className="font-mono">{r.queue_label}</span> · {r.full_name}
                    </span>
                    <input type="hidden" name="visit_id" value={r.visit_id} />
                    <SelectField label={t('queue.columns.priority')} name="priority" defaultValue={r.priority} options={priorityOptions} />
                  </ActionForm>
                </li>
              ))}
          </ul>
        </div>
      )}

      {closed.length > 0 && (
        <details className="rounded-2xl border border-line bg-white p-4">
          <summary className="cursor-pointer font-semibold text-forest">{t('queue.finished', { count: closed.length })}</summary>
          <ul className="mt-3 flex flex-col divide-y divide-line">
            {closed.map((r) => (
              <li key={r.visit_id} className="flex flex-wrap items-center gap-3 py-2">
                <span className="font-mono">{r.queue_label}</span>
                <span className="flex-1">{r.full_name}</span>
                <StatusBadge status={r.status} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

async function RowActions({ row, role, userId }: { row: QueueRow; role: string; userId: string }) {
  const t = await getTranslations();
  const canClose = row.status === 'waiting' || row.status === 'vitals_done';
  return (
    <div className="flex flex-wrap items-center gap-2">
      {role === 'nurse' && canClose && (
        <ButtonLink href={`/visits/${row.visit_id}/vitals`} variant={row.has_vitals ? 'secondary' : 'primary'}>
          <HeartPulse aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
          {row.has_vitals ? t('queue.editVitals') : t('queue.recordVitals')}
        </ButtonLink>
      )}
      {role === 'doctor' && (row.status === 'in_consultation' || row.status === 'waiting_for_lab') && row.called_by === userId && (
        <ButtonLink href={`/visits/${row.visit_id}/consultation`}>
          <Stethoscope aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
          {t('queue.openConsultation')}
        </ButtonLink>
      )}
      {canClose && (
        <>
          <ActionButton
            action={setVisitStatusAction}
            fields={{ visit_id: row.visit_id, status: 'no_show' }}
            label={t('queue.noShow')}
            variant="ghost"
            confirmText={t('queue.confirmNoShow')}
          />
          {role === 'receptionist' && (
            <ActionButton
              action={setVisitStatusAction}
              fields={{ visit_id: row.visit_id, status: 'cancelled' }}
              label={t('queue.cancel')}
              variant="ghost"
              confirmText={t('queue.confirmCancel')}
            />
          )}
        </>
      )}
    </div>
  );
}

async function AddResults({ query, priorityOptions }: { query: string; priorityOptions: { value: string; label: string }[] }) {
  const t = await getTranslations();
  const results = await searchPatients(query);
  if (results.length === 0) return <p className="text-ink-muted">{t('patients.search.noResultsTitle')}</p>;
  return (
    <ul className="flex flex-col gap-2">
      {results.slice(0, 8).map((p) => (
        <li key={p.id} className="rounded-2xl border border-line bg-white p-3">
          <ActionForm action={addToQueueAction} submitLabel={t('queue.add')} inline>
            <span className="flex min-w-48 flex-1 flex-col">
              <span className="font-semibold">{p.full_name}</span>
              <span className="font-mono text-sm text-ink-muted">{p.muna_id}</span>
            </span>
            <input type="hidden" name="patient_id" value={p.id} />
            <SelectField label={t('queue.columns.priority')} name="priority" defaultValue="none" options={priorityOptions} />
          </ActionForm>
        </li>
      ))}
    </ul>
  );
}
