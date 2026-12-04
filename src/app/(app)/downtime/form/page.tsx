import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { PrintButton } from '@/components/forms/PrintButton';
import { requireAccess } from '@/features/auth/session';

export const metadata: Metadata = { title: 'Paper form · Muna' };

/**
 * /downtime/form (PB-1): the blank A5 paper form, printed in advance and
 * kept at reception for when the system is down. Same fields as the screens,
 * so catching up is copy-typing.
 */
export default function PaperFormPage() {
  return (
    <Suspense fallback={null}>
      <PaperForm />
    </Suspense>
  );
}

async function PaperForm() {
  await requireAccess('/downtime/form');
  const t = await getTranslations('paperForm');
  const lines = (n: number) => Array.from({ length: n }, (_, i) => <span key={i} className="block h-7 border-b border-ink/40" />);
  const box = (label: string, n = 1) => (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-semibold">{label}</span>
      {lines(n)}
    </div>
  );

  return (
    <div className="mx-auto flex max-w-[148mm] flex-col gap-4">
      <div className="no-print flex justify-end">
        <PrintButton label={t('print')} />
      </div>
      <article className="flex flex-col gap-4 bg-white p-6 text-ink print:p-0">
        <header className="flex items-start justify-between border-b-2 border-ink pb-2">
          <div>
            <p className="text-lg font-bold">Santé Plus Polyclinic · Bamenda</p>
            <p className="text-sm">{t('title')}</p>
          </div>
          <p className="text-sm">{t('formNo')} ________</p>
        </header>
        <section className="grid grid-cols-2 gap-3">
          {box(t('date'))}
          {box(t('time'))}
          {box(t('munaId'))}
          {box(t('queueNo'))}
        </section>
        {box(t('name'))}
        <section className="grid grid-cols-3 gap-3">
          {box(t('sex'))}
          {box(t('dob'))}
          {box(t('phone'))}
        </section>
        <section>
          <p className="mb-1 font-bold">{t('vitals')}</p>
          <div className="grid grid-cols-4 gap-3">
            {box('T °C')}
            {box('BP mmHg')}
            {box(t('pulse'))}
            {box(t('weight'))}
          </div>
        </section>
        {box(t('symptoms'), 3)}
        {box(t('diagnosis'), 2)}
        {box(t('labTests'), 2)}
        {box(t('prescription'), 4)}
        <section className="grid grid-cols-2 gap-3">
          {box(t('doctor'))}
          {box(t('enteredBy'))}
        </section>
      </article>
    </div>
  );
}
