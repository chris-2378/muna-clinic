import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { LabTechnician } from '@/components/illustrations';
import { ActionButton, ActionForm } from '@/components/forms/ActionForm';
import { AutoRefresh } from '@/components/forms/AutoRefresh';
import { SelectField, TextField } from '@/components/forms/Fields';
import { Badge, ButtonLink, Card, EmptyState } from '@/components/ui';
import { requireAccess } from '@/features/auth/session';
import { cancelLabRequestAction, correctResultAction, enterResultAction, markSampleAction } from '@/features/lab/actions';
import { getLabWorklist } from '@/features/lab/data';
import type { WorklistRow } from '@/features/lab/data';
import { formatDateTime } from '@/lib/format';

export const metadata: Metadata = { title: 'Laboratory · Muna' };

/**
 * /lab (F4, Lab Technician): open requests, urgent first then oldest
 * (FR-4.2); mark sample taken, enter the result (+ optional JPG/PNG/PDF up to
 * 5 MB, FR-4.7), cancel with a reason. Results from the last 2 days can be
 * corrected with a reason (FR-4.6). Refreshes every 20 seconds.
 */
export default function LabPage() {
  return (
    <Suspense fallback={null}>
      <Lab />
    </Suspense>
  );
}

async function Lab() {
  await requireAccess('/lab');
  await connection();
  const t = await getTranslations();
  const fr = (await getLocale()) === 'fr';
  const rows = await getLabWorklist();
  const open = rows.filter((r) => r.status === 'requested' || r.status === 'sample_taken');
  const done = rows.filter((r) => r.status === 'result_ready' || r.status === 'reviewed');

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <AutoRefresh seconds={20} />
      <div>
        <h1 className="text-4xl text-forest">{t('lab.title')}</h1>
        <p className="mt-1 text-ink-muted">{t('lab.subtitle', { count: open.length })}</p>
      </div>

      {open.length === 0 ? (
        <EmptyState illustration={<LabTechnician size={170} />} title={t('lab.emptyTitle')}>
          {t('lab.emptyText')}
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-4">
          {open.map((r) => (
            <li key={r.request_id}>
              <Card className="flex flex-col gap-4">
                <Header row={r} fr={fr} />
                <div className="flex flex-wrap items-end gap-4">
                  {r.status === 'requested' && (
                    <ActionButton action={markSampleAction} fields={{ request_id: r.request_id }} label={t('lab.markSample')} />
                  )}
                </div>
                <ActionForm action={enterResultAction} submitLabel={t('lab.saveResult')} className="rounded-2xl bg-mist p-4">
                  <input type="hidden" name="request_id" value={r.request_id} />
                  <ValueField row={r} />
                  <FileField />
                </ActionForm>
                <details>
                  <summary className="cursor-pointer font-semibold text-forest">{t('lab.cancel')}</summary>
                  <ActionForm action={cancelLabRequestAction} submitLabel={t('lab.cancel')} submitVariant="danger" inline className="mt-3">
                    <input type="hidden" name="request_id" value={r.request_id} />
                    <TextField label={t('lab.reason')} name="reason" maxLength={300} required />
                  </ActionForm>
                </details>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {done.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-2xl font-bold text-forest">{t('lab.recentTitle')}</h2>
          <ul className="flex flex-col gap-3">
            {done.map((r) => (
              <li key={r.request_id}>
                <Card tone="mist" className="flex flex-col gap-3">
                  <Header row={r} fr={fr} />
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-lg">
                      {r.result_value} {r.unit ?? ''}
                    </span>
                    {r.is_abnormal && <Badge variant="danger">{t('lab.abnormal')}</Badge>}
                    {r.has_file && r.result_id && (
                      <ButtonLink href={`/files/lab/${r.result_id}`} variant="ghost">
                        {t('lab.openFile')}
                      </ButtonLink>
                    )}
                  </p>
                  <details>
                    <summary className="cursor-pointer font-semibold text-forest">{t('lab.correct')}</summary>
                    <ActionForm action={correctResultAction} submitLabel={t('lab.saveCorrection')} className="mt-3">
                      <input type="hidden" name="request_id" value={r.request_id} />
                      <ValueField row={r} />
                      <TextField label={t('lab.correctionReason')} name="reason" maxLength={300} required />
                      <FileField />
                    </ActionForm>
                  </details>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

async function Header({ row, fr }: { row: WorklistRow; fr: boolean }) {
  const t = await getTranslations();
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-xl font-bold text-forest">{fr ? row.test_name_fr : row.test_name_en}</span>
          {row.priority === 'urgent' && <Badge variant="danger">{t('labPriority.urgent')}</Badge>}
          <Badge variant="neutral" showIcon={false}>
            {t(`labStatus.${row.status}`)}
          </Badge>
        </p>
        <p className="mt-1">
          <Link href={`/patients/${row.patient_id}`} className="font-semibold underline-offset-4 hover:underline">
            {row.full_name}
          </Link>{' '}
          · <span className="font-mono">{row.muna_id}</span>
        </p>
      </div>
      <p className="font-mono text-sm text-ink-muted">{formatDateTime(row.created_at)}</p>
    </div>
  );
}

async function ValueField({ row }: { row: WorklistRow }) {
  const t = await getTranslations();
  if (row.result_type === 'pos_neg') {
    return (
      <SelectField
        label={t('lab.result')}
        name="value"
        required
        placeholder={t('lab.choose')}
        options={[
          { value: 'negative', label: t('lab.negative') },
          { value: 'positive', label: t('lab.positive') },
        ]}
        className="max-w-xs"
      />
    );
  }
  const range =
    row.normal_min !== null || row.normal_max !== null
      ? t('lab.normalRange', { min: row.normal_min ?? '…', max: row.normal_max ?? '…', unit: row.unit ?? '' })
      : undefined;
  return (
    <TextField
      label={row.unit ? `${t('lab.result')} (${row.unit})` : t('lab.result')}
      name="value"
      required
      maxLength={2000}
      inputMode={row.result_type === 'numeric' ? 'decimal' : undefined}
      mono={row.result_type === 'numeric'}
      hint={range}
      className="max-w-md"
    />
  );
}

async function FileField() {
  const t = await getTranslations();
  return (
    <label className="flex flex-col gap-1">
      <span className="font-semibold text-ink">
        {t('lab.file')} <span className="font-normal text-ink-muted">{t('common.optional')}</span>
      </span>
      <span className="text-sm text-ink-muted">{t('lab.fileHint')}</span>
      <input type="file" name="file" accept="image/jpeg,image/png,application/pdf" className="min-h-11 text-ink file:mr-3 file:min-h-11 file:rounded-full file:border-0 file:bg-mint file:px-4 file:font-semibold file:text-forest" />
    </label>
  );
}
