'use client';

import { motion } from 'motion/react';
import { EASE_OUT, useMotionSafe } from '@/lib/motion';
import { FOREST, INK, LIME, MINT } from './palette';

interface Piece {
  dx: number;
  dy: number;
  spin: number;
  color: string;
  shape: 'rect' | 'circle';
}

const COLORS = [LIME, FOREST, LIME, MINT];
const COUNT = 14;

// Fixed layout (no randomness), so server and client render the same thing.
const PIECES: readonly Piece[] = Array.from({ length: COUNT }, (_, i) => {
  const angle = (i / COUNT) * Math.PI * 2;
  const distance = i % 2 === 0 ? 82 : 60;
  return {
    dx: Math.round(Math.cos(angle) * distance),
    dy: Math.round(Math.sin(angle) * distance),
    spin: i % 2 === 0 ? 160 : -120,
    color: COLORS[i % COLORS.length] ?? LIME,
    shape: i % 3 === 0 ? 'circle' : 'rect',
  };
});

/**
 * One small lime confetti burst (≈0.9 s). Only for the "patient registered"
 * moment. It plays once on mount: change its `key` to replay it.
 * With reduced motion it renders nothing.
 */
export function ConfettiBurst({ size = 220, className }: { size?: number; className?: string }) {
  const { reduced } = useMotionSafe();
  if (reduced) return null;

  return (
    <svg
      viewBox="-110 -110 220 220"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className={className}
      style={{ pointerEvents: 'none' }}
    >
      {PIECES.map((piece, index) => {
        const motionProps = {
          initial: { x: 0, y: 0, scale: 0, rotate: 0, opacity: 1 },
          animate: { x: piece.dx, y: piece.dy, scale: 1, rotate: piece.spin, opacity: [1, 1, 0] },
          transition: { duration: 0.9, ease: EASE_OUT },
        };
        return piece.shape === 'circle' ? (
          <motion.circle key={index} r={5} fill={piece.color} stroke={INK} strokeWidth={1.5} {...motionProps} />
        ) : (
          <motion.rect
            key={index}
            x={-4}
            y={-7}
            width={8}
            height={14}
            rx={2}
            fill={piece.color}
            stroke={INK}
            strokeWidth={1.5}
            {...motionProps}
          />
        );
      })}
    </svg>
  );
}
