import { Printer } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { FolderPile } from '@/components/illustrations';
import { ActionForm } from '@/components/forms/ActionForm';
import { TextField } from '@/components/forms/Fields';
import { Badge, ButtonLink, Card, EmptyState, ICON_STROKE } from '@/components/ui';
import { requireAccess } from '@/features/auth/session';
import { createDowntimeAction } from '@/features/downtime/actions';
import { listDowntimeSessions } from '@/features/downtime/data';
import { formatDateTime } from '@/lib/format';

export const metadata: Metadata = { title: 'Paper catch-up · Muna' };

/**
 * /downtime (PB, SRS 6.9): when the system is down, staff use the printed
 * A5 form. Afterwards the Receptionist logs the outage and enters each form;
 * the backlog shows how many are left (PB-5).
 */
export default function DowntimePage() {
  return (
    <Suspense fallback={null}>
      <Downtime />
    </Suspense>
  );
}

async function Downtime() {
  const user = await requireAccess('/downtime');
  await connection();
  const t = await getTranslations();
  const sessions = await listDowntimeSessions();
  const canLog = user.role === 'receptionist' || user.role === 'admin';

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl text-forest">{t('downtime.title')}</h1>
          <p className="mt-1 max-w-2xl text-ink-muted">{t('downtime.subtitle')}</p>
        </div>
        <ButtonLink href="/downtime/form" variant="secondary">
          <Printer aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
          {t('downtime.printForm')}
        </ButtonLink>
      </div>

      {canLog && (
        <Card tone="mist">
          <details>
            <summary className="cursor-pointer text-xl font-bold text-forest">{t('downtime.logTitle')}</summary>
            <ActionForm action={createDowntimeAction} submitLabel={t('downtime.log')} className="mt-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <TextField label={t('downtime.started')} name="started_at" type="datetime-local" required />
                <TextField label={t('downtime.ended')} name="ended_at" type="datetime-local" required />
                <TextField label={t('downtime.forms')} name="forms_used" inputMode="numeric" required mono />
              </div>
            </ActionForm>
          </details>
        </Card>
      )}

      {sessions.length === 0 ? (
        <EmptyState illustration={<FolderPile size={170} />} title={t('downtime.emptyTitle')}>
          {t('downtime.emptyText')}
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {sessions.map((s) => (
            <li key={s.id}>
              <Link href={`/downtime/${s.id}`} className="block rounded-2xl border border-line bg-white p-4 transition-colors hover:border-forest hover:bg-mint">
                <span className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-mono font-semibold">
                    {formatDateTime(s.started_at)} → {formatDateTime(s.ended_at)}
                  </span>
                  {s.status === 'closed' ? (
                    <Badge variant="success">{t('downtime.closedBadge')}</Badge>
                  ) : s.backlog > 0 ? (
                    <Badge variant="warning">{t('downtime.backlog', { count: s.backlog })}</Badge>
                  ) : (
                    <Badge variant="info">{t('downtime.readyToClose')}</Badge>
                  )}
                </span>
                <span className="mt-1 block text-ink-muted">
                  {t('downtime.progress', { entered: s.entered, total: s.forms_used })} · {s.logged_by_name}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
