import { FileText, FlaskConical, HeartPulse, History, Pill } from 'lucide-react';
import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { Doctor } from '@/components/illustrations';
import { ActionButton, ActionForm } from '@/components/forms/ActionForm';
import { CheckboxField, SelectField, TextField } from '@/components/forms/Fields';
import { Badge, ButtonLink, Card, EmptyState, ICON_STROKE } from '@/components/ui';
import { requireAccess } from '@/features/auth/session';
import { cancelPrescriptionAction, requestLabTestsAction, reviewLabResultAction } from '@/features/clinic/actions';
import { ConsultationEditor } from '@/features/clinic/ConsultationEditor';
import { getClinicalSummary, getConsultation, getVisitContext, searchIcd10 } from '@/features/clinic/data';
import type { Diagnosis, Vitals } from '@/features/clinic/data';
import { PriorityBadge, StatusBadge } from '@/features/clinic/labels';
import { PrescriptionEditor } from '@/features/clinic/PrescriptionEditor';
import { cancelLabRequestAction } from '@/features/lab/actions';
import { listLabTests } from '@/features/lab/data';
import { listDrugs } from '@/features/pharmacy/data';
import { formatAge, formatDate, formatDateTime } from '@/lib/format';

export const metadata: Metadata = { title: 'Consultation · Muna' };

/**
 * /visits/[id]/consultation (F3, F4 request, F5 prescribe; Doctor only).
 * Left: today's vitals and the note. Right: history (FR-3.3), lab results
 * with review, prescriptions. Paper visits (PB-6) use the same screen.
 */
export default function ConsultationPage({ params }: PageProps<'/visits/[id]/consultation'>) {
  return (
    <Suspense fallback={null}>
      <Consultation params={params} />
    </Suspense>
  );
}

async function Consultation({ params }: { params: PageProps<'/visits/[id]/consultation'>['params'] }) {
  const { id } = await params;
  const user = await requireAccess(`/visits/${id}/consultation`);
  await connection();
  const t = await getTranslations();
  const tFormat = await getTranslations('format');
  const locale = await getLocale();
  const fr = locale === 'fr';

  const ctx = await getVisitContext(id);
  if (!ctx) {
    return (
      <EmptyState illustration={<Doctor size={170} />} title={t('common.errorNotFound')}>
        <ButtonLink href="/queue" variant="secondary">
          {t('common.back')}
        </ButtonLink>
      </EmptyState>
    );
  }
  const [consultation, summary, tests, icd, drugs] = await Promise.all([
    getConsultation(id),
    getClinicalSummary(ctx.patient.id),
    listLabTests(),
    searchIcd10(''),
    listDrugs(),
  ]);
  const c = consultation?.consultation ?? null;
  const canEdit = consultation?.can_edit ?? false;
  const open = ctx.visit.source === 'paper' || ['in_consultation', 'waiting_for_lab', 'done'].includes(ctx.visit.status);
  const visitLabs = (summary?.labs ?? []).filter((l) => l.visit_id === id);
  const otherLabs = (summary?.labs ?? []).filter((l) => l.visit_id !== id);
  const visitRx = (summary?.prescriptions ?? []).filter((p) => p.visit_id === id);
  const pastVisits = (summary?.visits ?? []).filter((v) => v.id !== id);
  const dxLabel = (d: Diagnosis) => [d.code, d.code ? (fr ? d.label_fr : d.label_en) : null, d.text].filter(Boolean).join(' · ');
  const isAuthor = !c || c.doctor_id === user.id;

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-ink-muted">{ctx.visit.source === 'paper' ? t('consultation.paperTitle') : t('consultation.title')}</p>
          <h1 className="text-4xl text-forest">{ctx.patient.full_name}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-3">
            <span className="font-mono">{ctx.patient.muna_id}</span>
            {ctx.visit.queue_label && <span className="font-mono font-bold">{ctx.visit.queue_label}</span>}
            <span>{t(`patients.fields.${ctx.patient.sex}`)}</span>
            <span>{formatAge(ctx.patient.date_of_birth, ctx.patient.dob_is_estimated, tFormat)}</span>
            <PriorityBadge priority={ctx.visit.priority} />
            <StatusBadge status={ctx.visit.status} />
            <span className="text-ink-muted">{formatDateTime(ctx.visit.occurred_at)}</span>
          </p>
        </div>
        <ButtonLink href="/queue" variant="ghost">
          {t('common.back')}
        </ButtonLink>
      </div>

      {!open && (
        <Card tone="mist">
          <p>{t('consultation.notOpen')}</p>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <Section icon={HeartPulse} title={t('consultation.vitalsToday')}>
            {ctx.vitals ? <VitalsList vitals={ctx.vitals} /> : <p className="text-ink-muted">{t('consultation.noVitals')}</p>}
          </Section>

          {open && (
            <Section icon={FileText} title={t('consultation.note')}>
              <ConsultationEditor
                visitId={id}
                initialSymptoms={c?.symptoms ?? ''}
                initialNotes={c?.notes ?? ''}
                initialDiagnoses={consultation?.diagnoses ?? []}
                status={c?.status ?? null}
                canEdit={canEdit}
                authorName={c?.doctor_name ?? null}
                icd={icd.map((i) => ({ code: i.code, label: fr ? i.label_fr : i.label_en }))}
              />
            </Section>
          )}

          {open && isAuthor && ctx.visit.status !== 'no_show' && ctx.visit.status !== 'cancelled' && (
            <Section icon={FlaskConical} title={t('consultation.labTitle')}>
              <ActionForm action={requestLabTestsAction} submitLabel={t('consultation.requestLab')} resetOnSuccess>
                <input type="hidden" name="visit_id" value={id} />
                <div className="grid gap-1 sm:grid-cols-2">
                  {tests.map((test) => (
                    <CheckboxField key={test.id} name="test_id" value={test.id} label={fr ? test.name_fr : test.name_en} />
                  ))}
                </div>
                <SelectField
                  label={t('consultation.labPriority')}
                  name="priority"
                  defaultValue="normal"
                  options={[
                    { value: 'normal', label: t('labPriority.normal') },
                    { value: 'urgent', label: t('labPriority.urgent') },
                  ]}
                  className="max-w-xs"
                />
              </ActionForm>
            </Section>
          )}

          {open && c && isAuthor && (
            <Section icon={Pill} title={t('consultation.rxTitle')}>
              <PrescriptionEditor
                visitId={id}
                drugs={drugs.map((d) => ({ id: d.id, label: `${d.name} ${d.strength} (${t(`drugForm.${d.form}`)})`, baseUnit: d.base_unit }))}
              />
            </Section>
          )}
          {open && !c && <p className="text-ink-muted">{t('consultation.saveFirst')}</p>}
        </div>

        <div className="flex flex-col gap-6">
          <Section icon={FlaskConical} title={t('consultation.labThisVisit')}>
            {visitLabs.length === 0 ? (
              <p className="text-ink-muted">{t('consultation.noLabs')}</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {visitLabs.map((l) => (
                  <li key={l.id} className="flex flex-col gap-2 rounded-2xl border border-line p-3">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{fr ? l.name_fr : l.name_en}</span>
                      {l.priority === 'urgent' && <Badge variant="danger">{t('labPriority.urgent')}</Badge>}
                      <Badge variant="neutral">{t(`labStatus.${l.status}`)}</Badge>
                    </span>
                    {l.value !== null && (
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-lg">
                          {l.value} {l.unit ?? ''}
                        </span>
                        {l.is_abnormal && <Badge variant="danger">{t('lab.abnormal')}</Badge>}
                      </span>
                    )}
                    <span className="flex flex-wrap gap-2">
                      {l.has_file && l.result_id && (
                        <ButtonLink href={`/files/lab/${l.result_id}`} variant="ghost">
                          {t('lab.openFile')}
                        </ButtonLink>
                      )}
                      {l.status === 'result_ready' && (
                        <ActionButton action={reviewLabResultAction} fields={{ request_id: l.id, visit_id: id }} label={t('consultation.markReviewed')} />
                      )}
                      {(l.status === 'requested' || l.status === 'sample_taken') && (
                        <ActionForm action={cancelLabRequestAction} submitLabel={t('lab.cancel')} submitVariant="ghost" inline>
                          <input type="hidden" name="request_id" value={l.id} />
                          <input type="hidden" name="visit_id" value={id} />
                          <TextField label={t('lab.reason')} name="reason" maxLength={300} required />
                        </ActionForm>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {visitRx.length > 0 && (
            <Section icon={Pill} title={t('consultation.rxThisVisit')}>
              <ul className="flex flex-col gap-3">
                {visitRx.map((p) => (
                  <li key={p.id} className="flex flex-col gap-2 rounded-2xl border border-line p-3">
                    <Badge variant="neutral">{t(`rxStatus.${p.status}`)}</Badge>
                    <ul className="flex flex-col gap-1">
                      {(p.items ?? []).map((it, i) => (
                        <li key={i}>
                          <span className="font-semibold">
                            {it.drug} {it.strength}
                          </span>{' '}
                          · {it.dose}, {it.frequency}, {t('consultation.forDays', { days: it.duration_days })} ·{' '}
                          <span className="font-mono">
                            {it.dispensed_units}/{it.quantity_units} {it.base_unit}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {p.status === 'pending' && (
                      <ActionButton
                        action={cancelPrescriptionAction}
                        fields={{ prescription_id: p.id, visit_id: id }}
                        label={t('consultation.cancelRx')}
                        variant="ghost"
                        confirmText={t('consultation.confirmCancelRx')}
                      />
                    )}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <Section icon={History} title={t('consultation.history')}>
            {pastVisits.length === 0 ? (
              <p className="text-ink-muted">{t('consultation.noHistory')}</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {pastVisits.map((v) => (
                  <li key={v.id} className="flex flex-col gap-1 rounded-2xl bg-mist p-3">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold">{formatDate(v.occurred_at)}</span>
                      <StatusBadge status={v.status} />
                      {v.source === 'paper' && <Badge variant="info" showIcon={false}>{t('consultation.paper')}</Badge>}
                    </span>
                    {(v.diagnoses ?? []).length > 0 && <span>{(v.diagnoses ?? []).map(dxLabel).join('; ')}</span>}
                    {v.vitals && <VitalsList vitals={v.vitals} compact />}
                  </li>
                ))}
              </ul>
            )}
            {otherLabs.length > 0 && (
              <div className="mt-4 flex flex-col gap-2">
                <h3 className="font-bold text-forest">{t('consultation.pastLabs')}</h3>
                <ul className="flex flex-col gap-1">
                  {otherLabs.slice(0, 15).map((l) => (
                    <li key={l.id} className="flex flex-wrap gap-2">
                      <span className="font-mono text-ink-muted">{formatDate(l.created_at)}</span>
                      <span>{fr ? l.name_fr : l.name_en}:</span>
                      <span className="font-mono">{l.value ?? t(`labStatus.${l.status}`)}</span>
                      {l.is_abnormal && <Badge variant="danger">{t('lab.abnormal')}</Badge>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}

function Section({ icon: Icon, title, children }: { icon: typeof Pill; title: string; children: React.ReactNode }) {
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="flex items-center gap-2 text-xl font-bold text-forest">
        <Icon aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
        {title}
      </h2>
      {children}
    </Card>
  );
}

async function VitalsList({ vitals, compact = false }: { vitals: Vitals; compact?: boolean }) {
  const t = await getTranslations('vitals');
  const items = [
    { label: t('temp'), value: vitals.temp_c, unit: '°C' },
    { label: t('bp'), value: vitals.bp_sys !== null ? `${vitals.bp_sys}/${vitals.bp_dia}` : null, unit: 'mmHg' },
    { label: t('pulse'), value: vitals.pulse, unit: '/min' },
    { label: t('resp'), value: vitals.resp_rate, unit: '/min' },
    { label: t('spo2'), value: vitals.spo2, unit: '%' },
    { label: t('weight'), value: vitals.weight_kg, unit: 'kg' },
  ].filter((i) => i.value !== null && i.value !== undefined);
  return (
    <dl className={compact ? 'flex flex-wrap gap-x-4 gap-y-1 text-sm' : 'grid grid-cols-2 gap-3 sm:grid-cols-3'}>
      {items.map((i) => (
        <div key={i.label} className={compact ? 'flex gap-1' : 'rounded-2xl bg-mint p-3'}>
          <dt className={compact ? 'text-ink-muted' : 'text-sm text-ink-muted'}>{i.label}</dt>
          <dd className={compact ? 'font-mono' : 'font-mono text-xl font-semibold text-forest'}>
            {i.value} {i.unit}
          </dd>
        </div>
      ))}
    </dl>
  );
}
