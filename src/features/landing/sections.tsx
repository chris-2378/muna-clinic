/**
 * Landing page sections below the hero (server components). Text comes only
 * from messages/*.json and only states facts from the brief and the SRS:
 * no testimonials, logos or invented numbers.
 */
import {
  BadgeCheck,
  Clock,
  Eye,
  FileQuestion,
  FlaskConical,
  Info,
  Languages,
  ListOrdered,
  Lock,
  LockKeyhole,
  NotebookPen,
  Package,
  Pill,
  QrCode,
  Receipt,
  Scale,
  Stethoscope,
  TabletSmartphone,
  Users,
  ZapOff,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { FolderPile, Lantern, Nurse, Receptionist, RoleCharacter } from '@/components/illustrations';
import { LanguageSwitch } from '@/components/shell/LanguageSwitch';
import { ICON_STROKE } from '@/components/ui';
import { cn } from '@/lib/cn';
import type { Role } from '@/lib/roles';
import { Journey } from './Journey';
import { Reveal, RevealItem, RevealList } from './Reveal';
import { SectionHeading } from './SectionHeading';
import { StaffLoginLink } from './StaffLoginLink';

/** Lower sections render lazily (content-visibility) so the first screen paints fast on tablets. */
const LAZY = '[content-visibility:auto] [contain-intrinsic-size:auto_900px]';
const SECTION = 'scroll-mt-32 px-5 py-16 md:px-10 md:py-24 xl:scroll-mt-24';
const INNER = 'mx-auto flex max-w-7xl flex-col gap-10';

function IconBubble({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
  return (
    <span className={cn('inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full', className)}>
      <Icon aria-hidden="true" strokeWidth={ICON_STROKE} className="h-6 w-6" />
    </span>
  );
}

/* ---------- 3. The problem ---------- */

const PROBLEMS = [
  { key: 'waiting', icon: Clock },
  { key: 'lab', icon: FileQuestion },
  { key: 'pharmacy', icon: Package },
  { key: 'billing', icon: Receipt },
  { key: 'paper', icon: ZapOff },
] as const;

export async function ProblemSection() {
  const t = await getTranslations('landing.problem');
  return (
    <section aria-labelledby="problem-title" id="problem" className={cn(SECTION, 'bg-white')}>
      <div className={INNER}>
        <Reveal>
          <SectionHeading id="problem-title" eyebrow={t('eyebrow')} title={t('title')} intro={t('intro')} />
        </Reveal>
        <div className="grid items-start gap-8 lg:grid-cols-[0.8fr_1.2fr]">
          <Reveal className="flex items-end justify-center gap-0 rounded-2xl bg-mint px-4 pt-6" >
            <div aria-hidden="true" className="flex items-end">
              <Receptionist pose="search" size={210} animated={false} />
              <FolderPile size={190} className="-ml-6 mb-2" />
            </div>
          </Reveal>
          <RevealList className="grid gap-4 sm:grid-cols-2">
            {PROBLEMS.map(({ key, icon }) => (
              <RevealItem key={key} className={cn('flex gap-4 rounded-2xl border border-line bg-white p-5', key === 'paper' && 'sm:col-span-2')}>
                <IconBubble icon={icon} className="bg-warning-soft text-warning" />
                <div>
                  <h3 className="text-xl font-bold text-forest">{t(`${key}.title`)}</h3>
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

/* ---------- 4. How it works ---------- */

export async function JourneySection() {
  const t = await getTranslations('landing.journey');
  return (
    <section aria-labelledby="journey-title" id="how-it-works" className={cn(SECTION, 'bg-sand')}>
      <div className={INNER}>
        <Reveal>
          <SectionHeading id="journey-title" eyebrow={t('eyebrow')} title={t('title')} />
        </Reveal>
        <Journey />
      </div>
    </section>
  );
}

/* ---------- 5. Features ---------- */

const FEATURES = [
  { key: 'login', icon: LockKeyhole },
  { key: 'registration', icon: QrCode },
  { key: 'queue', icon: ListOrdered },
  { key: 'consultation', icon: Stethoscope },
  { key: 'lab', icon: FlaskConical },
  { key: 'pharmacy', icon: Pill },
  { key: 'paper', icon: NotebookPen },
  { key: 'language', icon: Languages },
] as const;

const FEATURE_TONES = [
  { card: 'bg-mist text-forest', bubble: 'bg-forest text-white', text: 'text-ink' },
  { card: 'bg-forest text-white', bubble: 'bg-lime text-forest', text: 'text-white' },
  { card: 'bg-mint text-forest', bubble: 'bg-forest text-white', text: 'text-ink' },
  { card: 'bg-lime text-forest', bubble: 'bg-forest text-lime', text: 'text-forest' },
] as const;

export async function FeaturesSection() {
  const t = await getTranslations('landing.features');
  return (
    <section aria-labelledby="features-title" id="features" className={cn(SECTION, LAZY, 'bg-white')}>
      <div className={INNER}>
        <Reveal>
          <SectionHeading id="features-title" eyebrow={t('eyebrow')} title={t('title')} />
        </Reveal>
        <RevealList className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ key, icon }, index) => {
            const tone = FEATURE_TONES[index % FEATURE_TONES.length] ?? FEATURE_TONES[0];
            return (
              <RevealItem
                key={key}
                className={cn('flex min-h-64 flex-col justify-between gap-8 rounded-2xl p-6', tone.card)}
              >
                <IconBubble icon={icon} className={tone.bubble} />
                <div>
                  <h3 className="font-display text-2xl font-extrabold leading-tight">{t(`${key}.title`)}</h3>
                  <p className={cn('mt-2', tone.text)}>{t(`${key}.text`)}</p>
                </div>
              </RevealItem>
            );
          })}
        </RevealList>
      </div>
    </section>
  );
}

/* ---------- 6. Built for Bamenda ---------- */

const CONDITIONS = [
  { key: 'power', icon: ZapOff },
  { key: 'tablets', icon: TabletSmartphone },
  { key: 'languages', icon: Languages },
  { key: 'busy', icon: Users },
] as const;

export async function BamendaSection() {
  const t = await getTranslations('landing.bamenda');
  return (
    <section
      aria-labelledby="bamenda-title"
      id="bamenda"
      data-surface="forest"
      className={cn(SECTION, LAZY, 'bg-forest text-white')}
    >
      <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="flex flex-col gap-10">
          <Reveal>
            <SectionHeading id="bamenda-title" eyebrow={t('eyebrow')} title={t('title')} onForest />
          </Reveal>
          <RevealList className="grid gap-6 sm:grid-cols-2">
            {CONDITIONS.map(({ key, icon }) => (
              <RevealItem key={key} className="flex gap-4">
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
          <div aria-hidden="true" className="flex items-end rounded-[48%] bg-mint px-8 pb-4 pt-10">
            <Lantern size={90} className="mb-6" />
            <Nurse pose="form" size={240} animated={false} />
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ---------- 7. Made for every role ---------- */

const ROLE_CARDS: readonly Exclude<Role, 'cashier'>[] = [
  'receptionist',
  'nurse',
  'doctor',
  'lab_tech',
  'pharmacist',
  'admin',
];

export async function RolesSection() {
  const t = await getTranslations('landing.roles');
  const tRoles = await getTranslations('roles');
  return (
    <section aria-labelledby="roles-title" id="roles" className={cn(SECTION, LAZY, 'bg-sand')}>
      <div className={INNER}>
        <Reveal>
          <SectionHeading id="roles-title" eyebrow={t('eyebrow')} title={t('title')} />
        </Reveal>
        <RevealList className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {ROLE_CARDS.map((role) => (
            <RevealItem key={role}>
              <article
                className={cn(
                  'flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white',
                  'transition-transform duration-200 ease-out motion-safe:hover:-translate-y-1.5 motion-safe:hover:-rotate-1',
                )}
              >
                <div aria-hidden="true" className="flex justify-center bg-mint pt-5">
                  <RoleCharacter role={role} size={170} animated={false} />
                </div>
                <div className="p-5">
                  <h3 className="text-xl font-bold text-forest">{tRoles(role)}</h3>
                  <p className="mt-1 text-ink">{t(role)}</p>
                </div>
              </article>
            </RevealItem>
          ))}
        </RevealList>
      </div>
    </section>
  );
}

/* ---------- 8. Security & privacy ---------- */

const SECURITY = [
  { key: 'access', icon: Lock },
  { key: 'log', icon: Eye },
  { key: 'transit', icon: BadgeCheck },
  { key: 'law', icon: Scale },
] as const;

export async function SecuritySection() {
  const t = await getTranslations('landing.security');
  return (
    <section aria-labelledby="security-title" id="security" className={cn(SECTION, LAZY, 'bg-white')}>
      <div className={INNER}>
        <Reveal>
          <SectionHeading id="security-title" eyebrow={t('eyebrow')} title={t('title')} />
        </Reveal>
        <RevealList className="grid gap-4 sm:grid-cols-2">
          {SECURITY.map(({ key, icon }) => (
            <RevealItem key={key} className="flex gap-4 rounded-2xl bg-mist p-6">
              <IconBubble icon={icon} className="bg-forest text-white" />
              <div>
                <h3 className="text-xl font-bold text-forest">{t(`${key}.title`)}</h3>
                <p className="mt-1 text-ink">{t(`${key}.text`)}</p>
              </div>
            </RevealItem>
          ))}
        </RevealList>
        <p className="flex items-start gap-2 text-ink-muted">
          <Info aria-hidden="true" strokeWidth={ICON_STROKE} className="mt-0.5 h-5 w-5 shrink-0" />
          {t('note')}
        </p>
      </div>
    </section>
  );
}

/* ---------- 9. Roadmap ---------- */

const ROADMAP = ['billing', 'maternity', 'sms', 'reports', 'offline'] as const;

export async function RoadmapSection() {
  const t = await getTranslations('landing.roadmap');
  return (
    <section aria-labelledby="roadmap-title" id="roadmap" className={cn(SECTION, LAZY, 'bg-sand')}>
      <div className={INNER}>
        <Reveal>
          <SectionHeading id="roadmap-title" eyebrow={t('eyebrow')} title={t('title')} />
        </Reveal>
        <RevealList className="relative flex max-w-3xl flex-col gap-6 border-l-4 border-line pl-8">
          <RevealItem className="relative">
            <span aria-hidden="true" className="absolute -left-[46px] top-1 h-6 w-6 rounded-full border-4 border-sand bg-forest" />
            <h3 className="text-xl font-bold text-forest">{t('now.title')}</h3>
            <p className="mt-1 text-ink">{t('now.text')}</p>
          </RevealItem>
          {ROADMAP.map((key) => (
            <RevealItem key={key} className="relative">
              <span aria-hidden="true" className="absolute -left-[46px] top-1 h-6 w-6 rounded-full border-4 border-sand bg-lime ring-2 ring-forest" />
              <p className="text-sm font-bold uppercase tracking-[0.14em] text-ink-muted">{t('later')}</p>
              <h3 className="text-xl font-bold text-forest">{t(`${key}.title`)}</h3>
              <p className="mt-1 text-ink">{t(`${key}.text`)}</p>
            </RevealItem>
          ))}
        </RevealList>
      </div>
    </section>
  );
}

/* ---------- 10. Team ---------- */

const TEAM = [
  { name: 'Eugene', role: 'scrumMaster', tone: 'bg-forest text-white' },
  { name: 'Nemia', role: 'developer', tone: 'bg-lime text-forest' },
  { name: 'Chris', role: 'developer', tone: 'bg-mint text-forest' },
  { name: 'Hansen', role: 'analystTester', tone: 'bg-forest text-lime' },
  { name: 'Kate', role: 'analystTester', tone: 'bg-mist text-forest' },
] as const;

export async function TeamSection() {
  const t = await getTranslations('landing.team');
  return (
    <section aria-labelledby="team-title" id="team" className={cn(SECTION, LAZY, 'bg-white')}>
      <div className={INNER}>
        <Reveal>
          <SectionHeading id="team-title" eyebrow={t('eyebrow')} title={t('title')} />
        </Reveal>
        <RevealList className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
          {TEAM.map((member) => (
            <RevealItem key={member.name} className="flex flex-col items-center gap-3 text-center">
              <span
                aria-hidden="true"
                className={cn(
                  'inline-flex h-24 w-24 items-center justify-center rounded-full border-2 border-forest font-display text-4xl font-extrabold',
                  member.tone,
                )}
              >
                {member.name.charAt(0)}
              </span>
              <div>
                <h3 className="text-xl font-bold text-forest">{member.name}</h3>
                <p className="text-ink">{t(member.role)}</p>
              </div>
            </RevealItem>
          ))}
        </RevealList>
      </div>
    </section>
  );
}

/* ---------- 11. Final call to action ---------- */

export async function FinalCtaSection() {
  const t = await getTranslations('landing.finalCta');
  return (
    <section aria-labelledby="cta-title" className="bg-lime px-5 py-16 md:px-10 md:py-20">
      <Reveal className="mx-auto flex max-w-7xl flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
        <div className="max-w-2xl">
          <h2 id="cta-title" className="font-display text-[clamp(2.25rem,4.5vw,3.75rem)] font-extrabold leading-[1.02] text-forest">
            {t('title')}
          </h2>
          <p className="mt-3 text-lg text-forest">{t('text')}</p>
        </div>
        <StaffLoginLink size="lg" />
      </Reveal>
    </section>
  );
}

/* ---------- 12. Footer ---------- */

export async function LandingFooter() {
  const t = await getTranslations('landing.footer');
  return (
    <footer data-surface="forest" className="bg-forest px-5 py-10 text-white md:px-10">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="font-display text-3xl font-extrabold text-lime">Muna</p>
          <p className="mt-2">{t('clinic')}</p>
          <p className="mt-1 text-white">{t('project')}</p>
        </div>
        <LanguageSwitch />
      </div>
    </footer>
  );
}
