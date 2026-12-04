'use client';

/**
 * Landing hero. Phones: headline, subline, two full-width buttons, stickers,
 * then the cast with the floating Muna card. From 1280px: text left, art right.
 * The cast walks in, then keeps gently moving (bob, wobble, blink); stickers
 * pop and float; colour blobs drift; the forest swirl draws itself in once.
 * Everything decorative stops with prefers-reduced-motion.
 */
import { motion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { Doctor, MotherWithBaby, Nurse, Receptionist, Sticker, Swirl } from '@/components/illustrations';
import { ButtonLink } from '@/components/ui';
import { useMotionSafe, walkIn } from '@/lib/motion';
import { Bob, Floaty, TiltCard } from './motion-bits';
import { MunaCardVisual } from './MunaCardVisual';

const CHARACTER = 'h-32 w-auto min-[400px]:h-36 sm:h-48 md:h-56 xl:h-[250px]';

export function LandingHero({ clinic }: { clinic: string }) {
  const t = useTranslations('landing');
  const { entrance, key } = useMotionSafe();

  const cast = [
    { id: 'receptionist', art: <Receptionist pose="wave" className={CHARACTER} />, delay: 0.2 },
    { id: 'mother', art: <MotherWithBaby className={CHARACTER} />, delay: 0.35 },
    { id: 'nurse', art: <Nurse className={CHARACTER} />, delay: 0.5 },
    { id: 'doctor', art: <Doctor pose="thumbsUp" className={CHARACTER} />, delay: 0.65 },
  ];

  const cardLabels = {
    clinic,
    title: t('hero.cardTitle'),
    idLabel: t('hero.cardId'),
    hint: t('hero.cardHint'),
    qr: t('hero.cardQr'),
  };

  return (
    <section id="top" aria-labelledby="hero-title" className="relative isolate -mt-[4.5rem] overflow-hidden bg-sand pt-[4.5rem]">
      {/* Atmosphere: drifting colour blobs and the swirl */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-20">
        <span className="blob absolute -left-24 top-10 h-72 w-72 bg-mint md:h-[28rem] md:w-[28rem]" />
        <span className="blob absolute right-0 top-1/3 h-64 w-64 bg-lime [animation-delay:-6s] md:h-96 md:w-96" />
      </div>
      <Swirl variant="landing" strokeWidth={22} className="pointer-events-none absolute inset-0 -z-10 h-full w-full opacity-90" />

      <div className="mx-auto grid max-w-7xl items-end gap-8 px-5 pt-10 md:px-10 md:pt-14 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] xl:pt-16">
        <div className="flex min-w-0 flex-col gap-5 md:gap-6 xl:pb-24">
          <p className="glass inline-flex w-fit items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-forest">
            <span aria-hidden="true" className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-forest opacity-50 motion-reduce:hidden" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-forest" />
            </span>
            {t('hero.eyebrow')}
          </p>
          <h1
            id="hero-title"
            className="font-display text-[clamp(2.6rem,10.5vw,5.5rem)] font-extrabold leading-[0.95] tracking-tight text-forest halo-text [--halo-width:12px] xl:text-[clamp(3.5rem,6vw,5.5rem)]"
          >
            {/* One sentence per line in every language ("Every patient." / "Every record." / "Never lost.") */}
            {t('hero.headline')
              .split(/(?<=\.)\s+/)
              .map((sentence) => (
                <span key={sentence} className="block">
                  {sentence}{' '}
                </span>
              ))}
          </h1>
          <p className="max-w-xl text-lg text-ink halo-text [--halo-width:6px] md:text-xl">{t('hero.subline')}</p>
          <div className="grid gap-3 min-[480px]:flex min-[480px]:flex-wrap">
            <ButtonLink href="#services" variant="accent" size="lg" className="shadow-[0_12px_30px_-12px_rgb(17_87_64/0.6)]">
              {t('cta.services')}
            </ButtonLink>
            <ButtonLink href="#visit" variant="glass" size="lg">
              {t('cta.visit')}
            </ButtonLink>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-3 pt-1">
            <Sticker rotate={-4} delay={0.4}>
              {t('hero.stickerLanguages')}
            </Sticker>
            <Sticker rotate={3} delay={0.55}>
              {t('hero.stickerPriority')}
            </Sticker>
            <Sticker rotate={-2} delay={0.7}>
              {t('hero.stickerCard')}
            </Sticker>
          </div>
        </div>

        <div className="relative flex min-w-0 flex-col items-center xl:items-end">
          {/* The card floats above the cast, never over a face */}
          <Floaty className="z-10 mb-4 self-end sm:mr-6 xl:mr-10">
            <TiltCard className="rotate-[4deg]">
              <MunaCardVisual labels={cardLabels} size="sm" />
            </TiltCard>
          </Floaty>
          <div className="flex items-end justify-center" aria-hidden="true">
            {cast.map((member, index) => (
              <motion.div
                key={`${key}-${member.id}`}
                variants={walkIn('bottomLeft', member.delay)}
                {...entrance}
                className={index === 0 ? '' : '-ml-4 md:-ml-6'}
              >
                <Bob delay={index * 0.45} amount={index % 2 === 0 ? 6 : 4}>
                  {member.art}
                </Bob>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
