'use client';

/**
 * Left part of /login (55% on desktop; stacked above the form on tablet portrait).
 *   - a thick forest swirl sweeps in from the left edge, behind the headline and
 *     characters, and off the bottom (draws itself in once, 1.2 s)
 *   - big Bricolage headline, max 3 lines on desktop (48–64px)
 *   - 3 tilted stickers placed in the layout flow, so they can never cover the
 *     headline or a face at any width
 *   - characters walk in from the bottom-left, 150 ms apart, then idle-wobble
 * Everything decorative stops with prefers-reduced-motion.
 */
import { ArrowLeft } from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Doctor, MotherWithBaby, Receptionist, Sticker, Swirl } from '@/components/illustrations';
import { ICON_STROKE } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useMotionSafe, walkIn } from '@/lib/motion';

// Character heights: phone 128px · tablet portrait 150px · tablet landscape 220px · desktop 270px
const CHARACTER_SIZE = 'h-24 w-auto sm:h-32 md:h-[150px] lg:h-[220px] xl:h-[270px]';

export function LoginHero({ className }: { className?: string }) {
  const t = useTranslations('login.hero');
  const tCommon = useTranslations('common');
  const { entrance, key } = useMotionSafe();

  return (
    <section
      className={cn(
        'relative isolate flex flex-col overflow-hidden bg-sand px-6 pt-6 md:px-10 md:pt-8 lg:px-14 lg:pt-12',
        className,
      )}
    >
      <Swirl variant="hero" strokeWidth={22} className="pointer-events-none absolute inset-0 -z-10 h-full w-full" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-forest underline-offset-4 halo-text [--halo-width:7px] hover:underline"
        >
          <ArrowLeft aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
          <span>
            {tCommon('appName')} · {t('backHome')}
          </span>
        </Link>
        <Sticker rotate={-6} delay={0.5} className="hidden min-[400px]:inline-block">
          {t('stickerBilingual')}
        </Sticker>
      </div>

      {/* A tagline, not the page's <h1> (that is the login form title).
          The sand outline painted under the letters keeps them readable where the swirl passes behind. */}
      <p className="mt-3 max-w-[13ch] font-display text-[clamp(2rem,8vw,4rem)] md:mt-4 lg:text-[clamp(3rem,4.4vw,4rem)] font-extrabold leading-[0.95] tracking-tight text-forest halo-text [--halo-width:12px]">
        {t('headline')}
      </p>

      <div className="mt-5 hidden flex-wrap items-center gap-x-5 gap-y-3 md:flex">
        <Sticker rotate={4} delay={0.65}>
          {t('stickerPowerCuts')}
        </Sticker>
        <Sticker rotate={-3} delay={0.8}>
          {t('stickerMadeFor')}
        </Sticker>
      </div>

      <div className="mt-auto flex items-end pt-4" aria-hidden="true">
        <motion.div key={`${key}-receptionist`} variants={walkIn('bottomLeft', 0.2)} {...entrance}>
          <Receptionist pose="wave" className={CHARACTER_SIZE} />
        </motion.div>
        <motion.div key={`${key}-mother`} variants={walkIn('bottomLeft', 0.35)} {...entrance} className="-ml-3">
          <MotherWithBaby className={CHARACTER_SIZE} />
        </motion.div>
        <motion.div key={`${key}-doctor`} variants={walkIn('bottomLeft', 0.5)} {...entrance} className="-ml-3">
          <Doctor pose="thumbsUp" className={CHARACTER_SIZE} />
        </motion.div>
      </div>
    </section>
  );
}
