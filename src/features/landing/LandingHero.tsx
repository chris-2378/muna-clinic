'use client';

/**
 * Landing hero: huge headline, subline, two calls to action, three tilted
 * stickers that pop in and float, the cast walking in from the bottom left,
 * and a thick forest swirl that draws itself in once. The swirl passes behind
 * the text (a sand outline keeps letters readable) and never over faces: the
 * characters have their own column. All decorative motion stops with
 * prefers-reduced-motion.
 */
import { motion } from 'motion/react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Doctor, MotherWithBaby, Nurse, Receptionist, Sticker, Swirl } from '@/components/illustrations';
import { ButtonLink } from '@/components/ui';
import { useMotionSafe, walkIn } from '@/lib/motion';

const CHARACTER = 'h-36 w-auto sm:h-44 md:h-56 xl:h-[240px] 2xl:h-[270px]';

export function LandingHero({ loginButton }: { loginButton: ReactNode }) {
  const t = useTranslations('landing');
  const tStickers = useTranslations('login.hero');
  const { entrance, key } = useMotionSafe();

  const cast = [
    { id: 'receptionist', art: <Receptionist pose="wave" className={CHARACTER} />, delay: 0.2 },
    { id: 'mother', art: <MotherWithBaby className={CHARACTER} />, delay: 0.35 },
    { id: 'nurse', art: <Nurse className={CHARACTER} />, delay: 0.5 },
    { id: 'doctor', art: <Doctor pose="thumbsUp" className={CHARACTER} />, delay: 0.65 },
  ];

  return (
    <section id="top" aria-labelledby="hero-title" className="relative isolate overflow-hidden bg-sand">
      <Swirl variant="landing" strokeWidth={26} className="pointer-events-none absolute inset-0 -z-10 h-full w-full" />

      <div className="mx-auto grid max-w-7xl items-end gap-6 px-5 pt-8 md:px-10 md:pt-12 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] xl:pt-16">
        <div className="flex min-w-0 flex-col gap-6 pb-2 xl:pb-20">
          <div>
            <Sticker rotate={-5} delay={0.4}>
              {tStickers('stickerBilingual')}
            </Sticker>
          </div>
          <h1
            id="hero-title"
            className="max-w-[14ch] font-display text-[clamp(2.75rem,7.5vw,5.25rem)] font-extrabold leading-[0.92] tracking-tight text-forest halo-text [--halo-width:14px]"
          >
            {t('hero.headline')}
          </h1>
          <p className="max-w-xl text-xl text-ink halo-text [--halo-width:6px]">{t('hero.subline')}</p>
          <div className="flex flex-wrap gap-3">
            {loginButton}
            <ButtonLink href="#how-it-works" variant="secondary" size="lg">
              {t('cta.seeHow')}
            </ButtonLink>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-3 pt-2">
            <Sticker rotate={4} delay={0.55}>
              {tStickers('stickerPowerCuts')}
            </Sticker>
            <Sticker rotate={-3} delay={0.7}>
              {tStickers('stickerMadeFor')}
            </Sticker>
          </div>
        </div>

        <div className="flex min-w-0 items-end justify-center xl:justify-end" aria-hidden="true">
          {cast.map((member, index) => (
            <motion.div
              key={`${key}-${member.id}`}
              variants={walkIn('bottomLeft', member.delay)}
              {...entrance}
              className={index === 0 ? '' : '-ml-5 md:-ml-6'}
            >
              {member.art}
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
