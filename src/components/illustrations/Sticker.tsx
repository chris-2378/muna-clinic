'use client';

import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { float, popIn, useMotionSafe } from '@/lib/motion';

export interface StickerProps {
  /** Translated label. */
  children: ReactNode;
  /** Tilt in degrees, e.g. -6 or 4. */
  rotate?: number;
  /** Entrance delay in seconds, so several stickers pop in one after another. */
  delay?: number;
  className?: string;
}

/** Small black pill label, tilted, that pops in and then floats gently. */
export function Sticker({ children, rotate = 0, delay = 0, className }: StickerProps) {
  const { entrance, loop, key } = useMotionSafe();
  return (
    <motion.span key={key} variants={popIn(delay, rotate)} {...entrance} className={cn('inline-block', className)}>
      <motion.span
        animate={loop(float(delay))}
        className="inline-block whitespace-nowrap rounded-full bg-ink px-4 py-1.5 text-sm font-semibold text-white shadow-soft"
      >
        {children}
      </motion.span>
    </motion.span>
  );
}
