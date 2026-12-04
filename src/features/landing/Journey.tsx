'use client';

/**
 * The patient journey as 8 steps: one row from 1024px, a vertical list below.
 * A forest line draws between the steps as the section scrolls past, and each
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
import { motion, useScroll } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useRef } from 'react';
import { ICON_STROKE } from '@/components/ui';
import { popIn, useMotionSafe } from '@/lib/motion';
import { Reveal } from './Reveal';

const STEPS: ReadonlyArray<{ key: 'arrive' | 'register' | 'queue' | 'vitals' | 'consult' | 'lab' | 'pharmacy' | 'close'; icon: LucideIcon }> = [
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
  const t = useTranslations('landing.journey');
  const listRef = useRef<HTMLDivElement>(null);
  const { reduced, key } = useMotionSafe();
  const { scrollYProgress } = useScroll({ target: listRef, offset: ['start 85%', 'end 60%'] });
  const progress = reduced ? 1 : scrollYProgress;

  return (
    <div ref={listRef} className="relative">
      {/* Track + drawn line: vertical below 1024px, horizontal from 1024px */}
      <div aria-hidden="true" className="absolute bottom-7 left-[26px] top-7 w-1 rounded-full bg-line lg:hidden">
        <motion.div className="h-full w-full origin-top rounded-full bg-forest" style={{ scaleY: progress }} />
      </div>
      <div aria-hidden="true" className="absolute left-[6.25%] right-[6.25%] top-[26px] hidden h-1 rounded-full bg-line lg:block">
        <motion.div className="h-full w-full origin-left rounded-full bg-forest" style={{ scaleX: progress }} />
      </div>

      <ol className="relative grid gap-8 lg:grid-cols-8 lg:gap-4">
      {STEPS.map((step, index) => {
        const Icon = step.icon;
        return (
          <li key={step.key} className="relative flex gap-4 lg:flex-col lg:items-center lg:gap-3 lg:text-center">
            <motion.span
              key={`${key}-${step.key}`}
              variants={popIn(0, 0)}
              initial={reduced ? false : 'hidden'}
              whileInView="visible"
              viewport={{ once: true, amount: 0.6 }}
              className="relative z-10 inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-forest text-lime ring-4 ring-sand"
            >
              <Icon aria-hidden="true" strokeWidth={ICON_STROKE} className="h-6 w-6" />
            </motion.span>
            <Reveal className="flex flex-col gap-1 pt-1 lg:pt-0">
              <span className="font-mono text-sm text-ink-muted">{String(index + 1).padStart(2, '0')}</span>
              <h3 className="text-lg font-bold leading-snug text-forest">{t(`${step.key}.title`)}</h3>
              <p className="text-base text-ink">{t(`${step.key}.text`)}</p>
            </Reveal>
          </li>
        );
      })}
      </ol>
    </div>
  );
}
