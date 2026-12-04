'use client';

/**
 * "Patient registered!" moment (FR-1.2, FR-1.3): the new Muna ID, the QR card
 * with "Print card", and the next steps. One of the few places with a
 * character and a little celebration (off with reduced motion).
 */
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { ConfettiBurst, MotherWithBaby } from '@/components/illustrations';
import { Button, ButtonLink, Card } from '@/components/ui';
import { PatientCard } from './PatientCard';
import type { Patient } from './types';

export function RegistrationSuccess({ patient, onRegisterAnother }: { patient: Patient; onRegisterAnother: () => void }) {
  const t = useTranslations('patients.form');
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <Card tone="mint" className="no-print flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
        <div className="relative shrink-0">
          <ConfettiBurst size={180} className="pointer-events-none absolute inset-0 m-auto" />
          <MotherWithBaby size={150} />
        </div>
        <div role="status">
          <h2 ref={heading} tabIndex={-1} className="font-display text-4xl font-extrabold text-forest">
            {t('createdTitle')}
          </h2>
          <p className="mt-2 text-lg text-ink">
            {t('created', { munaId: patient.muna_id })}
          </p>
          <p className="mt-2 font-mono text-3xl font-medium text-forest">{patient.muna_id}</p>
        </div>
      </Card>

      <PatientCard patient={patient} />

      <div className="no-print flex flex-col gap-3 sm:flex-row">
        <ButtonLink href={`/patients/${patient.id}`} size="lg">
          {t('openRecord')}
        </ButtonLink>
        <Button variant="secondary" size="lg" onClick={onRegisterAnother}>
          {t('registerAnother')}
        </Button>
      </div>
    </div>
  );
}
