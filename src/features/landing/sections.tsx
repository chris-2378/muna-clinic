/**
 * Landing page sections below the hero (server components; motion lives in
 * small client islands). The page speaks to patients and visitors of Santé
 * Plus: what the clinic offers and how a visit works. Every statement comes
 * from the SRS (roles, F1–F5, priority rules FR-2.2, what-ifs W5–W7, lab
 * catalogue Appendix B): no testimonials, logos, prices, hours or numbers we
 * cannot back up. Each section has its own layout so the page never repeats.
 */
import {
  Ban,
  Baby,
  Droplets,
  Eye,
  FlaskConical,
  Gauge,
  HeartHandshake,
  HeartPulse,
  Languages,
  Lock,
  MapPin,
  Person,
  Pill,
  Scale,
  ScanLine,
  Search,
  ShieldCheck,
  Siren,
  Stethoscope,
  Thermometer,
  UserRound,
  Weight,
  Wind,
  ZapOff,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Doctor, Lantern, MotherWithBaby, Nurse, Pharmacist, Receptionist, RoleCharacter } from '@/components/illustrations';
import { LanguageSwitch } from '@/components/shell/LanguageSwitch';
import { ICON_STROKE } from '@/components/ui';
import { cn } from '@/lib/cn';
import type { Role } from '@/lib/roles';
import { Journey } from './Journey';
import { Bob, Floaty, TiltCard } from './motion-bits';
import { EXAMPLE_MUNA_ID, MunaCardVisual } from './MunaCardVisual';
import { Reveal, RevealItem, RevealList } from './Reveal';
import { SectionHeading } from './SectionHeading';
import { StaffLoginLink } from './StaffLoginLink';

/** Lower sections render lazily (content-visibility) so the first screen paints fast on phones. */
const LAZY = '[content-visibility:auto] [contain-intrinsic-size:auto_1000px]';
const SECTION = 'scroll-mt-24 px-5 py-20 md:px-10 md:py-28';
const INNER = 'mx-auto flex max-w-7xl flex-col gap-10 md:gap-12';

function Icon({ icon: Glyph, className }: { icon: LucideIcon; className?: string }) {
  return <Glyph aria-hidden="true" strokeWidth={ICON_STROKE} className={cn('h-6 w-6 shrink-0', className)} />;
}

function IconBubble({ icon, className }: { icon: LucideIcon; className?: string }) {
  return (
    <span className={cn('inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl', className)}>
      <Icon icon={icon} />
    </span>
  );
}

/* ---------- Services: bento grid ---------- */

const VITALS = [
  { key: 'temp', icon: Thermometer },
  { key: 'bp', icon: Gauge },
  { key: 'pulse', icon: HeartPulse },
  { key: 'resp', icon: Wind },
  { key: 'weight', icon: Weight },
  { key: 'spo2', icon: Droplets },
] as const;

const LAB_TESTS = [
  'malariaRdt',
  'malariaFilm',
  'fbc',
  'hb',
  'glucose',
  'urine',
  'pregnancy',
  'hiv',
  'hepb',
  'syphilis',
  'typhoid',
  'stool',
  'bloodGroup',
  'creatinine',
] as const;

const PRIORITIES = [
  { key: 'emergency', icon: Siren, tone: 'bg-danger-soft text-danger' },
  { key: 'pregnant', icon: HeartHandshake, tone: 'bg-white text-forest' },
  { key: 'elderly', icon: Person, tone: 'bg-white text-forest' },
  { key: 'child', icon: Baby, tone: 'bg-white text-forest' },
] as const;

export async function ServicesSection() {
  const t = await getTranslations('landing.services');
  const tests = LAB_TESTS.map((key) => t(`lab.tests.${key}`));

  return (
    <section aria-labelledby="services-title" id="services" className={cn(SECTION, 'bg-white')}>
      <div className={INNER}>
        <Reveal>
          <SectionHeading id="services-title" eyebrow={t('eyebrow')} title={t('title')} intro={t('intro')} />
        </Reveal>

        <RevealList className="grid gap-4 md:grid-cols-6">
          {/* Consultation: the big forest tile with the doctor */}
          <RevealItem className="relative flex min-h-80 flex-col justify-between overflow-hidden rounded-[2rem] bg-forest p-6 text-white md:col-span-4 md:p-8">
            <span aria-hidden="true" className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-forest-dark" />
            <div className="relative max-w-[62%] sm:max-w-md">
              <IconBubble icon={Stethoscope} className="bg-lime text-forest" />
              <h3 className="mt-6 font-display text-3xl font-extrabold leading-tight md:text-4xl">{t('consult.title')}</h3>
              <p className="mt-3 text-lg text-white">{t('consult.text')}</p>
            </div>
            <div aria-hidden="true" className="absolute -bottom-3 right-2 md:right-8">
              <Bob amount={5}>
                <Doctor pose="point" size={230} className="h-44 w-auto sm:h-56 md:h-64" />
              </Bob>
            </div>
          </RevealItem>

          {/* Priority: stacked queue tickets */}
          <RevealItem className="flex flex-col gap-5 rounded-[2rem] bg-lime p-6 md:col-span-2">
            <div>
              <h3 className="font-display text-2xl font-extrabold text-forest">{t('priority.title')}</h3>
              <p className="mt-2 text-forest">{t('priority.text')}</p>
            </div>
            <ol className="flex flex-col gap-2">
              {PRIORITIES.map(({ key, icon, tone }, index) => (
                <li
                  key={key}
                  className={cn(
                    'flex items-center gap-3 rounded-2xl px-3 py-2.5 shadow-soft transition-transform duration-200 motion-safe:hover:translate-x-1',
                    tone,
                  )}
                  style={{ marginLeft: `${index * 6}px` }}
                >
                  <Icon icon={icon} className="h-5 w-5" />
                  <span className="font-semibold text-ink">{t(`priority.${key}`)}</span>
                  <span className="ml-auto font-mono text-sm font-semibold text-ink-muted">{index + 1}</span>
                </li>
              ))}
            </ol>
          </RevealItem>

          {/* Nursing: vital-sign chips */}
          <RevealItem className="flex flex-col gap-5 rounded-[2rem] border border-line bg-white p-6 md:col-span-3">
            <div className="flex items-start gap-4">
              <IconBubble icon={HeartPulse} className="bg-mint text-forest" />
              <div>
                <h3 className="font-display text-2xl font-extrabold text-forest">{t('nursing.title')}</h3>
                <p className="mt-1 text-ink">{t('nursing.text')}</p>
              </div>
            </div>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {VITALS.map(({ key, icon }) => (
                <li key={key} className="flex items-center gap-2 rounded-xl bg-mist px-3 py-2.5 font-semibold text-forest">
                  <Icon icon={icon} className="h-5 w-5" />
                  <span className="text-base">{t(`nursing.vitals.${key}`)}</span>
                </li>
              ))}
            </ul>
          </RevealItem>

          {/* Laboratory: scrolling test chips (a plain list for screen readers) */}
          <RevealItem className="flex flex-col gap-5 overflow-hidden rounded-[2rem] bg-mint p-6 md:col-span-3">
            <div className="flex items-start gap-4">
              <IconBubble icon={FlaskConical} className="bg-forest text-lime" />
              <div>
                <h3 className="font-display text-2xl font-extrabold text-forest">{t('lab.title')}</h3>
                <p className="mt-1 text-ink">{t('lab.text')}</p>
              </div>
            </div>
            <div>
              <p className="sr-only">{t('lab.listLabel')}</p>
              <ul className="sr-only">
                {tests.map((test) => (
                  <li key={test}>{test}</li>
                ))}
              </ul>
              <div
                aria-hidden="true"
                className="-mx-6 flex flex-col gap-2 [mask-image:linear-gradient(90deg,transparent,black_10%,black_90%,transparent)]"
              >
                {[tests.slice(0, 7), tests.slice(7)].map((half, row) => (
                  <div key={row} className="flex w-max">
                    <div className={cn('marquee flex gap-2 pr-2', row === 1 && '[--marquee-duration:46s] [animation-direction:reverse]')}>
                      {[...half, ...half].map((test, index) => (
                        <span key={`${test}-${index}`} className="whitespace-nowrap rounded-full bg-white px-4 py-2 font-semibold text-forest">
                          {test}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </RevealItem>

          {/* Pharmacy: pharmacist beside the text */}
          <RevealItem className="relative flex min-h-72 flex-col overflow-hidden rounded-[2rem] bg-mist p-6 md:col-span-3">
            <div className="relative z-10 max-w-[60%]">
              <IconBubble icon={Pill} className="bg-lime text-forest" />
              <h3 className="mt-5 font-display text-2xl font-extrabold text-forest">{t('pharmacy.title')}</h3>
              <p className="mt-1 text-ink">{t('pharmacy.text')}</p>
            </div>
            <div aria-hidden="true" className="absolute -bottom-2 right-3">
              <Bob delay={0.8} amount={5}>
                <Pharmacist size={220} className="h-48 w-auto sm:h-56" />
              </Bob>
            </div>
          </RevealItem>

          {/* Records: a search bar that finds the card */}
          <RevealItem className="flex flex-col justify-between gap-6 rounded-[2rem] bg-sand p-6 md:col-span-3">
            <div>
              <h3 className="font-display text-2xl font-extrabold text-forest">{t('records.title')}</h3>
              <p className="mt-1 text-ink">{t('records.text')}</p>
            </div>
            <div aria-hidden="true" className="flex flex-col gap-2">
              <div className="glass flex min-h-14 items-center gap-3 rounded-2xl px-4">
                <Icon icon={Search} className="text-forest" />
                <span className="font-mono text-lg text-ink">SP-2026-0000</span>
                <span className="-ml-2 h-6 w-0.5 bg-forest motion-safe:animate-pulse" />
                <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-forest px-3 py-1 text-sm font-semibold text-white">
                  <Icon icon={ScanLine} className="h-4 w-4" />
                  QR
                </span>
              </div>
              <div className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-soft">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-mint text-forest">
                  <Icon icon={UserRound} className="h-5 w-5" />
                </span>
                <span className="font-mono font-semibold text-forest">{EXAMPLE_MUNA_ID}</span>
                <span className="ml-auto h-2.5 w-2.5 rounded-full bg-forest" />
              </div>
            </div>
            <p className="sr-only">{t('records.searchLabel')}</p>
          </RevealItem>
        </RevealList>
      </div>
    </section>
  );
}

/* ---------- Your visit: journey ---------- */

export async function VisitSection() {
  const t = await getTranslations('landing.visit');
  return (
    <section aria-labelledby="visit-title" id="visit" className={cn(SECTION, 'relative overflow-hidden bg-sand')}>
      <span aria-hidden="true" className="blob pointer-events-none absolute -right-32 top-20 h-80 w-80 bg-mint" />
      <div className={cn(INNER, 'relative')}>
        <Reveal>
          <SectionHeading id="visit-title" eyebrow={t('eyebrow')} title={t('title')} />
        </Reveal>
        <Journey />
      </div>
    </section>
  );
}

/* ---------- Your Muna card ---------- */

const CARD_POINTS = [
  { key: 'fast', icon: Search },
  { key: 'lost', icon: ScanLine },
  { key: 'dob', icon: UserRound },
  { key: 'family', icon: Baby },
] as const;

export async function CardSection() {
  const t = await getTranslations('landing.card');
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
        LAZY,
        'bg-mint [background-image:radial-gradient(rgb(17_87_64/0.12)_1.5px,transparent_1.5px)] [background-size:22px_22px]',
      )}
    >
      <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[0.9fr_1.1fr]">
        <Reveal className="flex flex-col items-center gap-4">
          <Floaty>
            <TiltCard max={14}>
              <MunaCardVisual labels={labels} className="max-w-[calc(100vw-2.5rem)]" />
            </TiltCard>
          </Floaty>
          <p aria-hidden="true" className="hidden text-sm font-semibold text-forest md:block">
            {t('tilt')}
          </p>
        </Reveal>
        <div className="flex flex-col gap-8">
          <Reveal>
            <SectionHeading id="card-title" eyebrow={t('eyebrow')} title={t('title')} intro={t('text')} />
          </Reveal>
          <RevealList className="grid gap-3 sm:grid-cols-2">
            {CARD_POINTS.map(({ key, icon }, index) => (
              <RevealItem
                key={key}
                className={cn(
                  'flex gap-4 rounded-3xl bg-white p-5 shadow-soft transition-transform duration-200 motion-safe:hover:-translate-y-1',
                  index % 2 === 1 && 'sm:translate-y-6',
                )}
              >
                <IconBubble icon={icon} className="bg-forest text-lime" />
                <div>
                  <h3 className="text-lg font-bold text-forest">{t(`${key}.title`)}</h3>
                  <p className="mt-1 text-ink">{t(`${key}.text`)}</p>
                </div>
              </RevealItem>
            ))}
          </RevealList>
        </div>
      </div>
    </section>
  );
}

/* ---------- Safe care: forest glass ---------- */

const CARE = [
  { key: 'power', icon: ZapOff },
  { key: 'results', icon: FlaskConical },
  { key: 'medicine', icon: Ban },
  { key: 'language', icon: Languages },
] as const;

export async function CareSection() {
  const t = await getTranslations('landing.care');
  return (
    <section
      aria-labelledby="care-title"
      id="care"
      data-surface="forest"
      className={cn(SECTION, LAZY, 'relative overflow-hidden bg-forest text-white')}
    >
      <span aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 h-80 w-80 rounded-full border-[40px] border-white/5" />
      <div className="relative mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="flex flex-col gap-10">
          <Reveal>
            <SectionHeading id="care-title" eyebrow={t('eyebrow')} title={t('title')} onForest />
          </Reveal>
          <RevealList className="grid gap-4 sm:grid-cols-2">
            {CARE.map(({ key, icon }) => (
              <RevealItem key={key} className="glass-forest flex flex-col gap-4 rounded-3xl p-6">
                <IconBubble icon={icon} className="bg-lime text-forest" />
                <div>
                  <h3 className="text-xl font-bold text-white">{t(`${key}.title`)}</h3>
                  <p className="mt-1 text-white">{t(`${key}.text`)}</p>
                </div>
              </RevealItem>
            ))}
          </RevealList>
        </div>
        <Reveal className="flex justify-center">
          <div
            aria-hidden="true"
            className="relative flex items-end rounded-full bg-mint px-8 pb-6 pt-12 shadow-[0_0_0_18px_rgb(255_255_255/0.06),0_0_0_36px_rgb(255_255_255/0.04)]"
          >
            <Lantern size={90} className="mb-6" />
            <Bob amount={4}>
              <Nurse pose="form" size={240} className="h-52 w-auto sm:h-60" />
            </Bob>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ---------- Care team: swipe carousel on phones, a row on desktop ---------- */

const TEAM: ReadonlyArray<{ role: Exclude<Role, 'admin' | 'cashier'>; tone: string }> = [
  { role: 'receptionist', tone: 'bg-mint' },
  { role: 'nurse', tone: 'bg-lime' },
  { role: 'doctor', tone: 'bg-mist' },
  { role: 'lab_tech', tone: 'bg-mint' },
  { role: 'pharmacist', tone: 'bg-lime' },
];

export async function TeamSection() {
  const t = await getTranslations('landing.team');
  const tRoles = await getTranslations('roles');
  return (
    <section aria-labelledby="team-title" id="team" className={cn('scroll-mt-24 bg-white py-20 md:py-28', LAZY)}>
      <Reveal className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-4 px-5 md:px-10">
        <SectionHeading id="team-title" eyebrow={t('eyebrow')} title={t('title')} />
        <p aria-hidden="true" className="font-semibold text-ink-muted lg:hidden">
          {t('swipe')} →
        </p>
      </Reveal>
      <ul
        tabIndex={0}
        aria-label={t('title')}
        className="no-scrollbar mt-10 flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-6 md:scroll-px-10 md:px-10 lg:mx-auto lg:grid lg:max-w-7xl lg:grid-cols-5 lg:overflow-visible"
      >
        {TEAM.map(({ role, tone }, index) => (
          <li key={role} className="w-[78%] shrink-0 snap-start min-[480px]:w-[45%] md:w-[31%] lg:w-auto">
            <article className="flex h-full flex-col overflow-hidden rounded-[2rem] border border-line bg-white transition-transform duration-300 ease-out motion-safe:hover:-translate-y-2 motion-safe:hover:-rotate-1">
              <div aria-hidden="true" className={cn('relative flex justify-center overflow-hidden pt-6', tone)}>
                <span className="absolute -bottom-6 h-16 w-40 rounded-[50%] bg-white/50" />
                <Bob delay={index * 0.35} amount={5}>
                  <RoleCharacter role={role} size={180} />
                </Bob>
              </div>
              <div className="flex flex-1 flex-col gap-1 p-5">
                <h3 className="text-xl font-bold text-forest">{tRoles(role)}</h3>
                <p className="text-ink">{t(role)}</p>
              </div>
            </article>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------- Privacy: emblem + numbered list ---------- */

const PRIVACY = [
  { key: 'access', icon: Lock },
  { key: 'log', icon: Eye },
  { key: 'transit', icon: ShieldCheck },
  { key: 'law', icon: Scale },
] as const;

export async function PrivacySection() {
  const t = await getTranslations('landing.privacy');
  return (
    <section aria-labelledby="privacy-title" id="privacy" className={cn(SECTION, LAZY, 'bg-sand')}>
      <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[0.8fr_1.2fr]">
        <Reveal className="flex flex-col items-start gap-8">
          <SectionHeading id="privacy-title" eyebrow={t('eyebrow')} title={t('title')} intro={t('intro')} />
          <div aria-hidden="true" className="relative mx-auto flex h-36 w-36 items-center justify-center md:h-48 md:w-48 lg:mx-0">
            <span className="absolute inset-0 rounded-full bg-mint [animation-duration:3s] motion-safe:animate-ping" />
            <span className="absolute inset-4 rounded-full bg-mint" />
            <span className="absolute inset-10 rounded-full bg-forest shadow-[0_20px_40px_-15px_rgb(17_87_64/0.8)]" />
            <ShieldCheck strokeWidth={1.75} className="relative h-14 w-14 text-lime" />
          </div>
        </Reveal>
        <RevealList className="flex flex-col divide-y divide-line overflow-hidden rounded-[2rem] bg-white">
          {PRIVACY.map(({ key, icon }, index) => (
            <RevealItem key={key} className="flex gap-4 p-6 transition-colors duration-200 hover:bg-mist md:gap-6 md:p-7">
              <span
                aria-hidden="true"
                className="w-14 shrink-0 font-display text-4xl font-extrabold text-mint [-webkit-text-stroke:1.5px_var(--color-forest)] md:w-20 md:text-5xl"
              >
                {String(index + 1).padStart(2, '0')}
              </span>
              <div className="flex-1">
                <h3 className="flex items-center gap-2 text-xl font-bold text-forest">
                  <Icon icon={icon} className="h-5 w-5" />
                  {t(`${key}.title`)}
                </h3>
                <p className="mt-1 text-ink">{t(`${key}.text`)}</p>
              </div>
            </RevealItem>
          ))}
        </RevealList>
      </div>
    </section>
  );
}

/* ---------- Questions: accordion (native details/summary: keyboard and screen reader friendly) ---------- */

const FAQ = ['card', 'emergency', 'results', 'power', 'language', 'dob'] as const;

export async function FaqSection() {
  const t = await getTranslations('landing.faq');
  return (
    <section aria-labelledby="faq-title" id="faq" className={cn(SECTION, LAZY, 'bg-white')}>
      <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[0.8fr_1.2fr]">
        <Reveal className="flex flex-col gap-6">
          <SectionHeading id="faq-title" eyebrow={t('eyebrow')} title={t('title')} />
          <div aria-hidden="true" className="hidden w-fit rounded-[2rem] bg-mint px-10 pt-6 lg:block">
            <Bob amount={5}>
              <Receptionist pose="wave" size={240} />
            </Bob>
          </div>
        </Reveal>
        <RevealList className="flex flex-col gap-3">
          {FAQ.map((key) => (
            <RevealItem key={key}>
              <details className="group rounded-3xl border border-line bg-white transition-colors open:border-forest open:bg-mist">
                <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-lg font-bold text-forest [&::-webkit-details-marker]:hidden">
                  {t(`${key}.q`)}
                  <span
                    aria-hidden="true"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-mint text-2xl leading-none text-forest transition-transform duration-200 group-open:rotate-45 group-open:bg-forest group-open:text-lime"
                  >
                    +
                  </span>
                </summary>
                <p className="px-5 pb-5 text-ink">{t(`${key}.a`)}</p>
              </details>
            </RevealItem>
          ))}
        </RevealList>
      </div>
    </section>
  );
}

/* ---------- Final call to action: a floating lime card ---------- */

export async function FinalCtaSection() {
  const t = await getTranslations('landing.finalCta');
  return (
    <section aria-labelledby="cta-title" className="bg-white px-3 pb-3 md:px-6 md:pb-6">
      <Reveal className="relative mx-auto grid max-w-7xl items-end gap-8 overflow-hidden rounded-[2.5rem] bg-lime px-6 pt-12 md:px-12 lg:grid-cols-[1fr_auto_0.8fr]">
        <span aria-hidden="true" className="absolute -left-20 -top-24 h-72 w-72 rounded-full bg-white/40" />
        <div className="relative flex flex-col gap-4 pb-2 lg:pb-14">
          <h2 id="cta-title" className="font-display text-[clamp(2.25rem,6vw,4rem)] font-extrabold leading-[1.02] text-forest">
            {t('title')}
          </h2>
          <p className="flex items-start gap-2 text-lg text-forest">
            <Icon icon={MapPin} className="mt-0.5" />
            {t('text')}
          </p>
        </div>
        <div aria-hidden="true" className="relative -mb-2 hidden justify-center sm:flex">
          <Bob amount={6}>
            <MotherWithBaby size={260} />
          </Bob>
        </div>
        <div className="glass relative mb-6 flex flex-col gap-3 rounded-3xl p-6 lg:mb-14">
          <h3 className="text-xl font-bold text-forest">{t('staffTitle')}</h3>
          <p className="text-ink">{t('staffText')}</p>
          <StaffLoginLink size="lg" fullWidth />
        </div>
      </Reveal>
    </section>
  );
}

/* ---------- Footer ---------- */

const FOOTER_LINKS = [
  { id: 'services', key: 'services' },
  { id: 'visit', key: 'visit' },
  { id: 'card', key: 'card' },
  { id: 'faq', key: 'faq' },
] as const;

export async function LandingFooter() {
  const t = await getTranslations('landing.footer');
  const tNav = await getTranslations('landing.nav');
  return (
    <footer data-surface="forest" className="bg-forest px-5 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-14 text-white md:px-10">
      <div className="mx-auto flex max-w-7xl flex-col gap-10">
        <div className="grid gap-10 md:grid-cols-[1.2fr_1fr_auto]">
          <div>
            <p className="font-display text-5xl font-extrabold text-lime">Muna</p>
            <p className="mt-3 text-lg font-semibold">{t('clinic')}</p>
            <p className="flex items-center gap-2 text-white">
              <Icon icon={MapPin} className="h-5 w-5" />
              {t('city')}
            </p>
            <p className="mt-3 text-white">{t('tagline')}</p>
          </div>
          <nav aria-label={tNav('label')}>
            <ul className="grid grid-cols-2 gap-x-6">
              {FOOTER_LINKS.map((link) => (
                <li key={link.id}>
                  <a href={`#${link.id}`} className="flex min-h-11 items-center font-semibold text-white underline-offset-4 hover:underline">
                    {tNav(link.key)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="flex flex-col items-start gap-4">
            <LanguageSwitch />
            <StaffLoginLink variant="accent" />
          </div>
        </div>
        <p className="border-t border-white/20 pt-6 text-sm text-white">
          Muna · {t('clinic')}, {t('city')}
        </p>
      </div>
    </footer>
  );
}
