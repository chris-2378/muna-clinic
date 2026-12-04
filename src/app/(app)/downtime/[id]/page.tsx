import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { FolderPile } from '@/components/illustrations';
import { ActionButton, ActionForm } from '@/components/forms/ActionForm';
import { CheckboxField, TextField } from '@/components/forms/Fields';
import { AlertBanner, Badge, ButtonLink, Card, EmptyState, Input } from '@/components/ui';
import { requireAccess } from '@/features/auth/session';
import { closeDowntimeAction, enterPaperVisitAction } from '@/features/downtime/actions';
import { listDowntimeSessions } from '@/features/downtime/data';
import { searchPatients } from '@/features/patients/data';
import { clinicDateTimeParts } from '@/lib/dates';
import { formatDateTime } from '@/lib/format';

export const metadata: Metadata = { title: 'Paper catch-up · Muna' };

/** "2026-12-04T09:30" in clinic time, for datetime-local min/max. */
function localValue(iso: string): string {
  const p = clinicDateTimeParts(new Date(iso));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/**
 * /downtime/[id] (PB-3 - PB-6): enter each paper form as a visit with its
 * original time. Find the patient (register first if new), then save.
 * Doctors add the clinical part from the patient's record.
 */
export default function DowntimeSessionPage({ params, searchParams }: PageProps<'/downtime/[id]'>) {
  return (
    <Suspense fallback={null}>
      <Session params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Session({
  params,
  searchParams,
}: {
  params: PageProps<'/downtime/[id]'>['params'];
  searchParams: PageProps<'/downtime/[id]'>['searchParams'];
}) {
  const { id } = await params;
  const user = await requireAccess(`/downtime/${id}`);
  await connection();
  const t = await getTranslations();
  const query = (await searchParams).q;
  const q = typeof query === 'string' ? query.trim().slice(0, 100) : '';
  const session = (await listDowntimeSessions()).find((s) => s.id === id);

  if (!session) {
    return (
      <EmptyState illustration={<FolderPile size={170} />} title={t('common.errorNotFound')}>
        <ButtonLink href="/downtime" variant="secondary">
          {t('common.back')}
        </ButtonLink>
      </EmptyState>
    );
  }
  const open = session.status === 'open';
  const canClose = open && session.backlog === 0 && (user.role === 'receptionist' || user.role === 'admin');
  const results = q.length >= 2 ? await searchPatients(q) : [];

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-ink-muted">{t('downtime.title')}</p>
          <h1 className="font-mono text-3xl text-forest">
            {formatDateTime(session.started_at)} → {formatDateTime(session.ended_at)}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-2">
            <span>{t('downtime.progress', { entered: session.entered, total: session.forms_used })}</span>
            {open ? (
              <Badge variant={session.backlog > 0 ? 'warning' : 'info'}>
                {session.backlog > 0 ? t('downtime.backlog', { count: session.backlog }) : t('downtime.readyToClose')}
              </Badge>
            ) : (
              <Badge variant="success">{t('downtime.closedBadge')}</Badge>
            )}
          </p>
        </div>
        <ButtonLink href="/downtime" variant="ghost">
          {t('common.back')}
        </ButtonLink>
      </div>

      {canClose && (
        <AlertBanner
          variant="info"
          action={<ActionButton action={closeDowntimeAction} fields={{ session_id: session.id }} label={t('downtime.close')} variant="primary" />}
        >
          {t('downtime.allEntered')}
        </AlertBanner>
      )}

      {open && (
        <Card className="flex flex-col gap-4">
          <h2 className="text-xl font-bold text-forest">{t('downtime.enterTitle')}</h2>
          <p className="text-ink-muted">{t('downtime.enterHint')}</p>
          <form method="get" className="flex flex-wrap gap-3">
            <label htmlFor="dt-q" className="sr-only">
              {t('queue.searchLabel')}
            </label>
            <Input id="dt-q" name="q" defaultValue={q} placeholder={t('queue.searchPlaceholder')} className="min-w-64 flex-1" />
            {(user.role === 'receptionist' || user.role === 'admin') && (
              <ButtonLink href="/patients/new" variant="ghost">
                {t('patients.search.registerNew')}
              </ButtonLink>
            )}
          </form>
          {q.length >= 2 && results.length === 0 && <p className="text-ink-muted">{t('patients.search.noResultsTitle')}</p>}
          <ul className="flex flex-col gap-3">
            {results.slice(0, 8).map((p) => (
              <li key={p.id} className="rounded-2xl border border-line p-3">
                <ActionForm action={enterPaperVisitAction} submitLabel={t('downtime.save')} inline>
                  <span className="flex min-w-48 flex-col">
                    <span className="font-semibold">{p.full_name}</span>
                    <span className="font-mono text-sm text-ink-muted">{p.muna_id}</span>
                  </span>
                  <input type="hidden" name="session_id" value={session.id} />
                  <input type="hidden" name="patient_id" value={p.id} />
                  <TextField
                    label={t('downtime.occurred')}
                    name="occurred_at"
                    type="datetime-local"
                    min={localValue(session.started_at)}
                    max={localValue(session.ended_at)}
                    required
                  />
                  <CheckboxField label={t('downtime.confirmDuplicate')} name="confirm_duplicate" />
                </ActionForm>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
