'use client';

/**
 * FR-5.6: the doctor prescribes from the drug library (drug, dose,
 * frequency, duration, quantity in base units). Sent to the pharmacy queue.
 */
import { Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { AlertBanner, Button, ICON_STROKE, Input, Select } from '@/components/ui';
import { prescribeAction } from './actions';

type Translate = (key: string, values?: Record<string, string | number>) => string;


/** Stable React keys for rows added on this page (not data). */
let keySeq = 0;
const newKey = (): number => ++keySeq;

export interface DrugOption {
  id: string;
  label: string;
  baseUnit: string;
}

interface Row {
  key: number;
  drugId: string;
  dose: string;
  frequency: string;
  durationDays: string;
  quantityUnits: string;
}

export function PrescriptionEditor({ visitId, drugs }: { visitId: string; drugs: DrugOption[] }) {
  const t = useTranslations() as unknown as Translate;
  const blank = (): Row => ({ key: newKey(), drugId: '', dose: '', frequency: '', durationDays: '', quantityUnits: '' });
  const [rows, setRows] = useState<Row[]>(() => [blank()]);
  const [message, setMessage] = useState<{ variant: 'success' | 'danger'; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const update = (i: number, patch: Partial<Row>) => {
    setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    setMessage(null);
  };

  const submit = () => {
    startTransition(async () => {
      try {
        const result = await prescribeAction(
          visitId,
          rows.map((r) => ({
            drugId: r.drugId,
            dose: r.dose,
            frequency: r.frequency,
            durationDays: Number(r.durationDays),
            quantityUnits: Number(r.quantityUnits),
          })),
        );
        if (result.status === 'ok') {
          setRows([blank()]);
          setMessage({ variant: 'success', text: t(result.key ?? 'consultation.prescribed') });
        } else if (result.status === 'error') {
          setMessage({ variant: 'danger', text: t(`errors.${result.code}`) });
        }
      } catch {
        setMessage({ variant: 'danger', text: t('common.errorNetwork') });
      }
    });
  };

  const options = drugs.map((d) => ({ value: d.id, label: d.label }));

  return (
    <div className="flex flex-col gap-3">
      {rows.map((r, i) => {
        const unit = drugs.find((d) => d.id === r.drugId)?.baseUnit;
        return (
          <fieldset key={r.key} className="grid gap-3 rounded-2xl bg-mist p-3 md:grid-cols-6">
            <legend className="sr-only">{t('consultation.rxItem', { n: i + 1 })}</legend>
            <label className="flex flex-col gap-1 md:col-span-2">
              <span className="text-sm font-semibold">{t('consultation.drug')}</span>
              <Select value={r.drugId} options={options} placeholder={t('consultation.chooseDrug')} onChange={(e) => update(i, { drugId: e.target.value })} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sm font-semibold">{t('consultation.dose')}</span>
              <Input value={r.dose} maxLength={60} placeholder="1 tab" onChange={(e) => update(i, { dose: e.target.value })} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sm font-semibold">{t('consultation.frequency')}</span>
              <Input value={r.frequency} maxLength={60} placeholder="3×/day" onChange={(e) => update(i, { frequency: e.target.value })} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sm font-semibold">{t('consultation.days')}</span>
              <Input value={r.durationDays} inputMode="numeric" mono onChange={(e) => update(i, { durationDays: e.target.value })} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-sm font-semibold">{t('consultation.quantity', { unit: unit ?? '' })}</span>
              <span className="flex gap-2">
                <Input value={r.quantityUnits} inputMode="numeric" mono onChange={(e) => update(i, { quantityUnits: e.target.value })} />
                {rows.length > 1 && (
                  <Button type="button" variant="ghost" aria-label={t('consultation.removeItem')} onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                    <Trash2 aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
                  </Button>
                )}
              </span>
            </label>
          </fieldset>
        );
      })}
      {message && <AlertBanner variant={message.variant}>{message.text}</AlertBanner>}
      <div className="flex flex-wrap gap-3">
        {rows.length < 20 && (
          <Button type="button" variant="secondary" onClick={() => setRows([...rows, blank()])}>
            <Plus aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
            {t('consultation.addItem')}
          </Button>
        )}
        <Button type="button" loading={pending} onClick={submit}>
          {t('consultation.sendToPharmacy')}
        </Button>
      </div>
    </div>
  );
}
