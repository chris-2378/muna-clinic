import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { Nurse } from '@/components/illustrations';
import { ActionForm } from '@/components/forms/ActionForm';
import { TextField } from '@/components/forms/Fields';
import { ButtonLink, Card, EmptyState } from '@/components/ui';
import { requireAccess } from '@/features/auth/session';
import { recordVitalsAction } from '@/features/clinic/actions';
import { getVisitContext } from '@/features/clinic/data';
import { PriorityBadge, StatusBadge } from '@/features/clinic/labels';
import { formatAge, formatDate } from '@/lib/format';

export const metadata: Metadata = { title: 'Vital signs · Muna' };

/** /visits/[id]/vitals (FR-3.1): the Nurse records or corrects vital signs. */
export default function VitalsPage({ params }: PageProps<'/visits/[id]/vitals'>) {
  return (
    <Suspense fallback={null}>
      <Vitals params={params} />
    </Suspense>
  );
}

async function Vitals({ params }: { params: PageProps<'/visits/[id]/vitals'>['params'] }) {
  const { id } = await params;
  await requireAccess(`/visits/${id}/vitals`);
  await connection();
  const t = await getTranslations();
  const tFormat = await getTranslations('format');
  const ctx = await getVisitContext(id);

  if (!ctx) {
    return (
      <EmptyState illustration={<Nurse size={170} />} title={t('common.errorNotFound')}>
        <ButtonLink href="/queue" variant="secondary">
          {t('common.back')}
        </ButtonLink>
      </EmptyState>
    );
  }
  const v = ctx.vitals;
  const val = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));
  const age = formatAge(ctx.patient.date_of_birth, ctx.patient.dob_is_estimated, tFormat);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <p className="text-ink-muted">{t('vitals.title')}</p>
        <h1 className="text-4xl text-forest">{ctx.patient.full_name}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-3">
          <span className="font-mono">{ctx.patient.muna_id}</span>
          {ctx.visit.queue_label && <span className="font-mono font-bold">{ctx.visit.queue_label}</span>}
          <span>{t(`patients.fields.${ctx.patient.sex}`)}</span>
          <span>{age}</span>
          <PriorityBadge priority={ctx.visit.priority} />
          <StatusBadge status={ctx.visit.status} />
        </p>
        <p className="mt-1 text-sm text-ink-muted">{formatDate(ctx.visit.occurred_at)}</p>
      </div>

      <Card>
        <ActionForm action={recordVitalsAction} submitLabel={t('vitals.submit')}>
          <input type="hidden" name="visit_id" value={ctx.visit.id} />
          <p className="text-ink-muted">{t('vitals.hint')}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label={t('vitals.temp')} name="temp_c" inputMode="decimal" defaultValue={val(v?.temp_c)} hint="25 – 45 °C" mono />
            <TextField label={t('vitals.pulse')} name="pulse" inputMode="numeric" defaultValue={val(v?.pulse)} hint="20 – 250 /min" mono />
            <TextField label={t('vitals.bpSys')} name="bp_sys" inputMode="numeric" defaultValue={val(v?.bp_sys)} hint="40 – 300 mmHg" mono />
            <TextField label={t('vitals.bpDia')} name="bp_dia" inputMode="numeric" defaultValue={val(v?.bp_dia)} hint="20 – 200 mmHg" mono />
            <TextField label={t('vitals.resp')} name="resp_rate" inputMode="numeric" defaultValue={val(v?.resp_rate)} hint="4 – 80 /min" mono />
            <TextField label={t('vitals.spo2')} name="spo2" inputMode="numeric" defaultValue={val(v?.spo2)} hint="30 – 100 %" mono />
            <TextField label={t('vitals.weight')} name="weight_kg" inputMode="decimal" defaultValue={val(v?.weight_kg)} hint="0.3 – 400 kg" mono />
          </div>
        </ActionForm>
      </Card>
      <ButtonLink href="/queue" variant="ghost" className="self-start">
        {t('common.back')}
      </ButtonLink>
    </div>
  );
}
