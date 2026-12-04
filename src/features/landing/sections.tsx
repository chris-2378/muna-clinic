/**
 * Landing page sections below the hero (server components; motion lives in
 * small client islands). The page speaks to patients and visitors of Santé
 * Plus: what the clinic offers and how a visit works. Every statement comes
 * from the SRS (roles, F1–F5, priority rules FR-2.2, what-ifs W5–W7, lab
 * catalogue Appendix B): no testimonials, logos, prices, hours or numbers we
 * cannot back up. Each section has its own layout so the page never repeats.
 */
import { MapPin } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { MotherWithBaby, RoleCharacter } from '@/components/illustrations';
import { LanguageSwitch } from '@/components/shell/LanguageSwitch';
import { ICON_STROKE } from '@/components/ui';
import { cn } from '@/lib/cn';
import type { Role } from '@/lib/roles';
import { Journey } from './Journey';
import { Bob } from './motion-bits';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';
import { StaffLoginLink } from './StaffLoginLink';

/** Lower sections render lazily (content-visibility) so the first screen paints fast on phones. */
const LAZY = '[content-visibility:auto] [contain-intrinsic-size:auto_1000px]';
const SECTION = 'scroll-mt-24 px-5 py-20 md:px-10 md:py-28';
const INNER = 'mx-auto flex max-w-7xl flex-col gap-10 md:gap-12';

function Icon({ icon: Glyph, className }: { icon: LucideIcon; className?: string }) {
  return <Glyph aria-hidden="true" strokeWidth={ICON_STROKE} className={cn('h-6 w-6 shrink-0', className)} />;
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
  { id: 'team', key: 'team' },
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
