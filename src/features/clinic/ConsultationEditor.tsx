'use client';

/**
 * FR-3.2 consultation note: symptoms, notes and up to 10 diagnoses (ICD-10
 * from the short list, or free text). Autosaves the draft every 30 seconds
 * while something changed (FR-3.6, NFR-7), and on "Save draft". "Finish"
 * makes it final and sets the visit to Done or Waiting for lab.
 */
import { Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState, useTransition } from 'react';
import { AlertBanner, Button, ICON_STROKE, Input, Select } from '@/components/ui';
import { fieldClasses } from '@/components/ui/Input';
import { cn } from '@/lib/cn';
import { saveConsultationAction } from './actions';

type Translate = (key: string, values?: Record<string, string | number>) => string;


/** Stable React keys for rows added on this page (not data). */
let keySeq = 0;
const newKey = (): number => ++keySeq;

export interface IcdOption {
  code: string;
  label: string;
}

interface Dx {
  key: number;
  code: string;
  text: string;
}

export interface ConsultationEditorProps {
  visitId: string;
  initialSymptoms: string;
  initialNotes: string;
  initialDiagnoses: { code: string | null; text: string | null }[];
  status: 'draft' | 'final' | null;
  canEdit: boolean;
  icd: IcdOption[];
  authorName: string | null;
}

const AUTOSAVE_MS = 30_000;

export function ConsultationEditor(props: ConsultationEditorProps) {
  const t = useTranslations() as unknown as Translate;
  const [symptoms, setSymptoms] = useState(props.initialSymptoms);
  const [notes, setNotes] = useState(props.initialNotes);
  const [dx, setDx] = useState<Dx[]>(() =>
    props.initialDiagnoses.map((d) => ({ key: newKey(), code: d.code ?? '', text: d.text ?? '' })),
  );
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<{ variant: 'success' | 'danger'; text: string } | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState(props.status);

  const payload = useCallback(
    (finalize: boolean, outcome: 'done' | 'waiting_for_lab' | null) => ({
      visitId: props.visitId,
      symptoms,
      notes,
      diagnoses: dx.map((d) => ({ code: d.code || null, text: d.text.trim() || null })),
      finalize,
      outcome,
      refresh: status === null,
    }),
    [props.visitId, symptoms, notes, dx, status],
  );

  const save = useCallback(
    (finalize: boolean, outcome: 'done' | 'waiting_for_lab' | null, quiet = false) => {
      startTransition(async () => {
        try {
          const result = await saveConsultationAction(payload(finalize, outcome));
          if (result.status === 'ok') {
            setDirty(false);
            setSavedAt(new Date());
            setStatus((s) => (finalize ? 'final' : (s ?? 'draft')));
            if (!quiet && result.key) setMessage({ variant: 'success', text: t(result.key) });
          } else if (result.status === 'error') {
            setMessage({ variant: 'danger', text: t(`errors.${result.code}`) });
          }
        } catch {
          setMessage({ variant: 'danger', text: t('common.errorNetwork') });
        }
      });
    },
    [payload, t],
  );

  // Autosave the draft (never auto-finalise).
  useEffect(() => {
    if (!props.canEdit || !dirty) return;
    const id = window.setTimeout(() => save(false, null, true), AUTOSAVE_MS);
    return () => window.clearTimeout(id);
  }, [dirty, props.canEdit, save]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const change = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setDirty(true);
    setMessage(null);
  };
  const disabled = !props.canEdit;
  const icdOptions = props.icd.map((c) => ({ value: c.code, label: `${c.code} · ${c.label}` }));

  return (
    <div className="flex flex-col gap-4">
      {!props.canEdit && <AlertBanner variant="info">{t('consultation.readOnly', { name: props.authorName ?? '' })}</AlertBanner>}
      {status === 'final' && props.canEdit && <AlertBanner variant="info">{t('consultation.finalHint')}</AlertBanner>}

      <label className="flex flex-col gap-1">
        <span className="font-semibold text-ink">{t('consultation.symptoms')}</span>
        <textarea
          value={symptoms}
          onChange={(e) => change(setSymptoms)(e.target.value)}
          maxLength={5000}
          disabled={disabled}
          className={cn(fieldClasses(false), 'min-h-28 py-3')}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-semibold text-ink">{t('consultation.notes')}</span>
        <textarea
          value={notes}
          onChange={(e) => change(setNotes)(e.target.value)}
          maxLength={10000}
          disabled={disabled}
          className={cn(fieldClasses(false), 'min-h-40 py-3')}
        />
      </label>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 font-semibold text-ink">{t('consultation.diagnoses')}</legend>
        {dx.length === 0 && <p className="text-ink-muted">{t('consultation.noDiagnosis')}</p>}
        {dx.map((d, i) => (
          <div key={d.key} className="flex flex-wrap items-end gap-2 rounded-2xl bg-mist p-3">
            <div className="flex min-w-56 flex-1 flex-col gap-1">
              <label htmlFor={`dx-code-${d.key}`} className="text-sm font-semibold">
                {t('consultation.icd')}
              </label>
              <Select
                id={`dx-code-${d.key}`}
                value={d.code}
                disabled={disabled}
                placeholder={t('consultation.icdNone')}
                options={icdOptions}
                onChange={(e) => change(setDx)(dx.map((x, j) => (j === i ? { ...x, code: e.target.value } : x)))}
              />
            </div>
            <div className="flex min-w-56 flex-1 flex-col gap-1">
              <label htmlFor={`dx-text-${d.key}`} className="text-sm font-semibold">
                {t('consultation.freeText')}
              </label>
              <Input
                id={`dx-text-${d.key}`}
                value={d.text}
                maxLength={300}
                disabled={disabled}
                onChange={(e) => change(setDx)(dx.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
              />
            </div>
            {!disabled && (
              <Button
                type="button"
                variant="ghost"
                aria-label={t('consultation.removeDiagnosis')}
                onClick={() => change(setDx)(dx.filter((_, j) => j !== i))}
              >
                <Trash2 aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
              </Button>
            )}
          </div>
        ))}
        {!disabled && dx.length < 10 && (
          <Button
            type="button"
            variant="secondary"
            className="self-start"
            onClick={() => change(setDx)([...dx, { key: newKey(), code: '', text: '' }])}
          >
            <Plus aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
            {t('consultation.addDiagnosis')}
          </Button>
        )}
      </fieldset>

      {message && (
        <AlertBanner variant={message.variant}>
          {message.text}
        </AlertBanner>
      )}

      {!disabled && (
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="secondary" loading={pending} onClick={() => save(false, null)}>
            {t('consultation.saveDraft')}
          </Button>
          <Button type="button" loading={pending} onClick={() => save(true, 'done')}>
            {t('consultation.finishDone')}
          </Button>
          <Button type="button" variant="accent" loading={pending} onClick={() => save(true, 'waiting_for_lab')}>
            {t('consultation.finishLab')}
          </Button>
          <span className="text-sm text-ink-muted" aria-live="polite">
            {dirty ? t('consultation.unsaved') : savedAt ? t('consultation.savedAt', { time: savedAt.toLocaleTimeString() }) : ''}
          </span>
        </div>
      )}
    </div>
  );
}
