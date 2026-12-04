'use client';

/**
 * FR-1.5 / W6: possible duplicates found by the server. The user must choose:
 * open an existing record, go back and edit, or confirm that this is a
 * different person (createPatient / updatePatient again with confirmedNew: true).
 */
import { useTranslations } from 'next-intl';
import { useRef } from 'react';
import { Badge, Button, ButtonLink, Modal, Table } from '@/components/ui';
import type { TableColumn } from '@/components/ui';
import { formatDate, formatPhone } from '@/lib/format';
import type { PatientInput, PatientSummary } from './types';

export interface DuplicatesModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  matches: readonly PatientSummary[];
  /** What the user typed, to say why each row matched. */
  input: PatientInput | null;
  confirming: boolean;
  onConfirm: () => void;
  onBack: () => void;
}

export function DuplicatesModal({ open, mode, matches, input, confirming, onConfirm, onBack }: DuplicatesModalProps) {
  const t = useTranslations();
  const backButton = useRef<HTMLButtonElement>(null);

  const columns: TableColumn<PatientSummary>[] = [
    { id: 'name', header: t('patients.fields.fullName'), isRowHeader: true, cell: (p) => p.full_name },
    { id: 'munaId', header: t('patients.fields.munaId'), mono: true, className: 'whitespace-nowrap', cell: (p) => p.muna_id },
    {
      id: 'dob',
      header: t('patients.fields.dateOfBirth'),
      mono: true,
      cell: (p) => `${formatDate(p.date_of_birth)}${p.dob_is_estimated ? ` (${t('patients.record.estimated')})` : ''}`,
    },
    { id: 'phone', header: t('patients.fields.phone'), mono: true, className: 'whitespace-nowrap', cell: (p) => formatPhone(p.phone) },
    {
      id: 'reason',
      header: <span className="sr-only">{t('patients.duplicates.check')}</span>,
      cell: (p) => (
        <Badge variant="warning">
          {input && p.phone === input.phone
            ? t('patients.duplicates.matchReasonPhone')
            : t('patients.duplicates.matchReasonNameDob')}
        </Badge>
      ),
    },
    {
      id: 'open',
      header: <span className="sr-only">{t('patients.duplicates.openExisting')}</span>,
      cell: (p) => (
        <ButtonLink
          href={`/patients/${p.id}`}
          variant="secondary"
          aria-label={`${t('patients.duplicates.openExisting')}: ${p.full_name}`}
          className="whitespace-nowrap"
        >
          {t('patients.duplicates.openExisting')}
        </ButtonLink>
      ),
    },
  ];

  return (
    <Modal
      open={open}
      onClose={onBack}
      dismissible={false}
      role="alertdialog"
      size="lg"
      initialFocusRef={backButton}
      title={t('patients.duplicates.title')}
      description={`${t('patients.duplicates.message', { count: matches.length })} ${t('patients.duplicates.check')}`}
      footer={
        <>
          <Button ref={backButton} variant="ghost" onClick={onBack} disabled={confirming}>
            {t('patients.duplicates.goBack')}
          </Button>
          <Button variant="primary" loading={confirming} onClick={onConfirm}>
            {mode === 'create' ? t('patients.duplicates.confirmNew') : t('patients.duplicates.confirmChanges')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Table
          caption={t('patients.duplicates.tableCaption')}
          columns={columns}
          rows={matches}
          getRowKey={(p) => p.id}
        />
        <p className="text-ink">
          {mode === 'create' ? t('patients.duplicates.confirmNewHelp') : t('patients.duplicates.confirmChangesHelp')}
        </p>
      </div>
    </Modal>
  );
}
