/**
 * Compact landing sections (v1.2): pictures and icons first, a few words
 * each. Replaces the longer services, card, safe-care, privacy and FAQ
 * sections. Every statement still comes from the SRS.
 */
import { FlaskConical, HeartPulse, Languages, Lock, Pill, QrCode, Search, Siren, Stethoscope, ZapOff } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Doctor, LabTechnician, Nurse, Pharmacist, Receptionist } from '@/components/illustrations';
import { ICON_STROKE } from '@/components/ui';
import { cn } from '@/lib/cn';
import { Bob, Floaty, TiltCard } from './motion-bits';
import { MunaCardVisual } from './MunaCardVisual';
import { Reveal, RevealItem, RevealList } from './Reveal';
import { SectionHeading } from './SectionHeading';

const SECTION = 'scroll-mt-24 px-5 py-16 md:px-10 md:py-24';

/* ---------- What we do: five characters, one line each ---------- */

const SERVICES = [
  { key: 'records', icon: Search, tone: 'bg-mint', art: <Receptionist pose="search" size={150} /> },
  { key: 'nursing', icon: HeartPulse, tone: 'bg-lime', art: <Nurse size={150} /> },
  { key: 'consult', icon: Stethoscope, tone: 'bg-mist', art: <Doctor size={150} /> },
  { key: 'lab', icon: FlaskConical, tone: 'bg-mint', art: <LabTechnician size={150} /> },
  { key: 'pharmacy', icon: Pill, tone: 'bg-lime', art: <Pharmacist size={150} /> },
] as const;

export async function ServicesStrip() {
  const t = await getTranslations('landing.quick');
  return (
    <section aria-labelledby="services-title" id="services" className={cn(SECTION, 'bg-white')}>
      <div className="mx-auto flex max-w-7xl flex-col gap-10">
        <Reveal>
          <SectionHeading id="services-title" eyebrow={t('eyebrow')} title={t('title')} />
        </Reveal>
        <RevealList className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {SERVICES.map(({ key, icon: Icon, tone, art }, index) => (
            <RevealItem key={key} className="flex flex-col overflow-hidden rounded-[2rem] border border-line bg-white">
              <div aria-hidden="true" className={cn('flex h-40 items-end justify-center overflow-hidden pt-4', tone)}>
                <Bob delay={index * 0.3} amount={4}>
                  {art}
                </Bob>
              </div>
              <div className="flex items-center gap-3 p-4">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest text-lime">
                  <Icon aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
                </span>
                <h3 className="text-lg font-bold leading-tight text-forest">{t(key)}</h3>
              </div>
            </RevealItem>
          ))}
        </RevealList>
      </div>
    </section>
  );
}

/* ---------- Why Muna: the card + five icon chips ---------- */

const POINTS = [
  { key: 'card', icon: QrCode, tone: 'bg-forest text-lime' },
  { key: 'urgent', icon: Siren, tone: 'bg-danger-soft text-danger' },
  { key: 'bilingual', icon: Languages, tone: 'bg-lime text-forest' },
  { key: 'private', icon: Lock, tone: 'bg-white text-forest' },
  { key: 'power', icon: ZapOff, tone: 'bg-white text-forest' },
] as const satisfies ReadonlyArray<{ key: string; icon: LucideIcon; tone: string }>;

export async function TrustSection() {
  const t = await getTranslations('landing.trust');
  const tHero = await getTranslations('landing.hero');
  const tCommon = await getTranslations('common');
  const labels = {
    clinic: tCommon('clinicName'),
    title: tHero('cardTitle'),
    idLabel: tHero('cardId'),
    hint: tHero('cardHint'),
    qr: tHero('cardQr'),
  };
  return (
    <section
      aria-labelledby="card-title"
      id="card"
      className={cn(
        SECTION,
        'bg-mint [background-image:radial-gradient(rgb(17_87_64/0.12)_1.5px,transparent_1.5px)] [background-size:22px_22px]',
      )}
    >
      <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[1fr_1fr]">
        <Reveal className="flex justify-center">
          <Floaty>
            <TiltCard max={14}>
              <MunaCardVisual labels={labels} className="max-w-[calc(100vw-2.5rem)]" />
            </TiltCard>
          </Floaty>
        </Reveal>
        <div className="flex flex-col gap-6">
          <Reveal>
            <SectionHeading id="card-title" eyebrow={t('eyebrow')} title={t('title')} />
          </Reveal>
          <RevealList className="flex flex-wrap gap-3">
            {POINTS.map(({ key, icon: Icon, tone }) => (
              <RevealItem key={key} className={cn('flex items-center gap-3 rounded-full py-2 pl-2 pr-5 shadow-soft', tone)}>
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/70">
                  <Icon aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
                </span>
                <span className="font-bold">{t(key)}</span>
              </RevealItem>
            ))}
          </RevealList>
        </div>
      </div>
    </section>
  );
}
