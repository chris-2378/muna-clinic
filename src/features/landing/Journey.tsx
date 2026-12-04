'use client';

/**
 * A patient's visit in 8 steps: a vertical timeline on phones and tablets, one
 * row of 8 from 1280px. As the section scrolls past, a forest line draws
 * between the steps and a lime "you are here" marker travels along it; each
 * step icon pops in. With reduced motion the line is simply complete.
 */
import {
  ClipboardCheck,
  DoorOpen,
  FlaskConical,
  HeartPulse,
  ListOrdered,
  Pill,
  QrCode,
  Stethoscope,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { motion, useScroll, useTransform } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useRef } from 'react';
import { ICON_STROKE } from '@/components/ui';
import { popIn, useMotionSafe } from '@/lib/motion';

type StepKey = 'arrive' | 'register' | 'queue' | 'vitals' | 'consult' | 'lab' | 'pharmacy' | 'close';

const STEPS: ReadonlyArray<{ key: StepKey; icon: LucideIcon }> = [
  { key: 'arrive', icon: DoorOpen },
  { key: 'register', icon: QrCode },
  { key: 'queue', icon: ListOrdered },
  { key: 'vitals', icon: HeartPulse },
  { key: 'consult', icon: Stethoscope },
  { key: 'lab', icon: FlaskConical },
  { key: 'pharmacy', icon: Pill },
  { key: 'close', icon: ClipboardCheck },
];

export function Journey() {
  const t = useTranslations('landing.visit');
  const ref = useRef<HTMLDivElement>(null);
  const { reduced, key } = useMotionSafe();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 80%', 'end 55%'] });
  const progress = reduced ? 1 : scrollYProgress;
  const markerTop = useTransform(scrollYProgress, [0, 1], ['0%', '100%']);
  const markerLeft = useTransform(scrollYProgress, [0, 1], ['0%', '100%']);

  return (
    <div ref={ref} className="relative">
      {/* Vertical track (below 1280px) */}
      <div aria-hidden="true" className="absolute bottom-8 left-[27px] top-8 w-1.5 rounded-full bg-white xl:hidden">
        <motion.div className="h-full w-full origin-top rounded-full bg-forest" style={{ scaleY: progress }} />
        {!reduced && (
          <motion.span
            className="absolute -left-[9px] h-6 w-6 -translate-y-1/2 rounded-full border-4 border-forest bg-lime shadow-[0_0_0_6px_rgb(211_252_156/0.45)]"
            style={{ top: markerTop }}
          />
        )}
      </div>
      {/* Horizontal track (from 1280px) */}
      <div aria-hidden="true" className="absolute left-[6.25%] right-[6.25%] top-[27px] hidden h-1.5 rounded-full bg-white xl:block">
        <motion.div className="h-full w-full origin-left rounded-full bg-forest" style={{ scaleX: progress }} />
        {!reduced && (
          <motion.span
            className="absolute -top-[9px] h-6 w-6 -translate-x-1/2 rounded-full border-4 border-forest bg-lime shadow-[0_0_0_6px_rgb(211_252_156/0.45)]"
            style={{ left: markerLeft }}
          />
        )}
      </div>

      <ol className="relative grid gap-5 xl:grid-cols-8 xl:gap-3">
        {STEPS.map((step, index) => {
          const Icon = step.icon;
          return (
            <li key={step.key} className="relative flex gap-4 xl:flex-col xl:items-center xl:gap-4 xl:text-center">
              <motion.span
                key={`${key}-${step.key}`}
                variants={popIn(0, 0)}
                initial={reduced ? false : 'hidden'}
                whileInView="visible"
                viewport={{ once: true, amount: 0.6 }}
                className="relative z-10 inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-forest text-lime shadow-[0_10px_24px_-10px_rgb(17_87_64/0.7)] ring-4 ring-sand"
              >
                <Icon aria-hidden="true" strokeWidth={ICON_STROKE} className="h-6 w-6" />
              </motion.span>
              <div className="glass flex-1 rounded-2xl p-4 xl:w-full xl:flex-none">
                <span className="font-mono text-sm font-semibold text-ink-muted">{String(index + 1).padStart(2, '0')}</span>
                <h3 className="text-lg font-bold leading-snug text-forest">{t(`${step.key}.title`)}</h3>
                <p className="mt-1 text-base text-ink">{t(`${step.key}.text`)}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
