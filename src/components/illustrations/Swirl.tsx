'use client';

import { motion } from 'motion/react';
import { drawLine, useMotionSafe } from '@/lib/motion';
import { FOREST } from './palette';

/**
 * corner = a loose loop for a card or page corner
 * landing = the public landing page hero (sweeps under the text, loops behind the cast)
 * hero   = a big sweep for the login hero: in from the left edge below the
 *          stickers, a curl up beside the headline (behind its line, never
 *          through the words), a loop behind the characters, off the bottom.
 *          Anchored top-left so it keeps its place next to the text at every width.
 */
const VARIANTS = {
  corner: {
    viewBox: '0 0 400 600',
    aspect: 'xMidYMid slice',
    d: 'M300 -20 C 380 60, 380 160, 300 190 S 180 160, 210 110 S 320 100, 330 210 S 250 380, 330 450 S 430 520, 380 620',
  },
  hero: {
    viewBox: '0 0 800 900',
    aspect: 'xMinYMin slice',
    d: 'M-40 450 C 120 400, 300 470, 470 420 S 690 280, 640 190 S 500 160, 540 270 S 700 470, 600 560 S 380 620, 420 720 S 560 860, 480 960',
  },
  /** Landing hero: low sweep under the headline, a big loop behind the characters on the right. */
  landing: {
    viewBox: '0 0 1440 820',
    aspect: 'xMidYMid slice',
    d: 'M-60 700 C 220 640, 420 760, 640 690 S 900 520, 980 380 S 1180 120, 1290 230 S 1200 470, 1080 420 S 1180 220, 1380 300 S 1520 560, 1500 860',
  },
} as const;

export interface SwirlProps {
  variant?: keyof typeof VARIANTS;
  className?: string;
  color?: string;
  strokeWidth?: number;
  /** Draws itself in once (1.2 s), then stays still. Off with reduced motion. */
  animated?: boolean;
}

/** A thick, hand-drawn forest line. Decorative. */
export function Swirl({ variant = 'corner', className, color = FOREST, strokeWidth = 14, animated = true }: SwirlProps) {
  const { entrance, key } = useMotionSafe();
  const motionProps = animated ? entrance : ({ initial: false, animate: 'visible' } as const);
  const { viewBox, aspect, d } = VARIANTS[variant];

  return (
    <svg
      viewBox={viewBox}
      preserveAspectRatio={aspect}
      fill="none"
      overflow="visible"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <motion.path
        key={key}
        d={d}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        variants={drawLine}
        {...motionProps}
      />
    </svg>
  );
}
