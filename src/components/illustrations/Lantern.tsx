'use client';

import { motion } from 'motion/react';
import { useMotionSafe } from '@/lib/motion';
import { FOREST_DARK, INK, LIME, OUTLINE, WHITE } from './palette';

/**
 * A hurricane lantern with a soft glow (power-cut scene). The glow breathes
 * slowly; it is still when the user prefers reduced motion. Decorative.
 */
export function Lantern({ size = 120, className }: { size?: number; className?: string }) {
  const { loop, key } = useMotionSafe();
  return (
    <svg
      viewBox="0 0 120 200"
      width={size}
      height={(size * 200) / 120}
      overflow="visible"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <motion.circle
        key={key}
        cx={60}
        cy={120}
        r={70}
        fill={LIME}
        initial={{ opacity: 0.22 }}
        animate={loop({ opacity: [0.22, 0.34, 0.22], transition: { duration: 3.2, repeat: Infinity, ease: 'easeInOut' } })}
      />
      <path d="M36 54 Q60 8 84 54" fill="none" {...OUTLINE} strokeWidth={4} />
      <rect x={34} y={54} width={52} height={14} rx={5} fill={FOREST_DARK} {...OUTLINE} strokeWidth={3} />
      <path d="M40 68 h40 l6 72 h-52 z" fill={WHITE} fillOpacity={0.85} {...OUTLINE} strokeWidth={3} />
      <path d="M60 128 q-12 -16 0 -34 q12 18 0 34 z" fill={LIME} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
      <rect x={28} y={140} width={64} height={16} rx={5} fill={FOREST_DARK} {...OUTLINE} strokeWidth={3} />
    </svg>
  );
}
