'use client';

/**
 * Printable patient card (FR-1.3, W7): clinic name, patient name, Muna ID in
 * big mono text and as a QR code. "Print card" first records the print with
 * logPatientAccess(id, "print") and opens the print dialog ONLY when that
 * returns { status: "logged" } (FR-9.4, decision 6). Reprints work the same way.
 * Printing shows only this card (globals.css, [data-print-card]).
 */
import { Printer } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { AlertBanner, Button, ICON_STROKE } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { logPatientAccess } from './data';
import { QrCode } from './QrCode';
import type { Patient } from './types';

export type PatientCardData = Pick<Patient, 'id' | 'muna_id' | 'full_name' | 'date_of_birth' | 'dob_is_estimated'>;

export function PatientCard({ patient, reprint = false }: { patient: PatientCardData; reprint?: boolean }) {
  const t = useTranslations();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  const print = async () => {
    setFailed(false);
    setPending(true);
    try {
      const result = await logPatientAccess(patient.id, 'print');
      if (result.status !== 'logged') {
        setFailed(true);
        return;
      }
      window.print();
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div
        data-print-card
        className="flex w-full max-w-[360px] items-center gap-4 rounded-2xl border border-line bg-white p-4 text-ink"
      >
        <QrCode value={patient.muna_id} label={t('patients.card.qrAlt', { munaId: patient.muna_id })} size={120} />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-sm font-semibold text-forest">
            {t('common.appName')} · {t('common.clinicName')}
          </p>
          <p className="break-words text-lg font-bold leading-tight">{patient.full_name}</p>
          <p className="font-mono text-xl font-medium tracking-wide">{patient.muna_id}</p>
          <p className="text-sm">
            {t('patients.fields.dateOfBirth')}:{' '}
            <span className="font-mono">{formatDate(patient.date_of_birth)}</span>
            {patient.dob_is_estimated && ` (${t('patients.record.estimated')})`}
          </p>
          <p className="text-sm text-ink-muted">{t('patients.card.instructions')}</p>
        </div>
      </div>

      {failed && (
        <AlertBanner variant="danger" className="no-print">
          {t('patients.card.printLogFailed')}
        </AlertBanner>
      )}

      <div className="no-print">
        <Button variant="secondary" loading={pending} onClick={() => void print()}>
          {!pending && <Printer aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />}
          {pending ? t('patients.card.printing') : reprint ? t('patients.record.reprintCard') : t('patients.card.print')}
        </Button>
      </div>
    </div>
  );
}
