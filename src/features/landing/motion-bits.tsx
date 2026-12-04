'use client';

/**
 * Small decorative motion helpers for the landing page only. Every one of them
 * renders a still element when the user prefers reduced motion.
 */
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';
import type { PointerEvent, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useMotionSafe } from '@/lib/motion';

/**
 * Characters "alive" on screen: a slow bob, a little sway, and (sway="wave")
 * a slightly bigger swing for characters who are waving. Offsets per delay so
 * a group never moves in sync.
 */
export function Bob({
  children,
  delay = 0,
  amount = 6,
  className,
}: {
  children: ReactNode;
  delay?: number;
  amount?: number;
  className?: string;
}) {
  const { loop, key } = useMotionSafe();
  return (
    <motion.div
      key={key}
      className={className}
      style={{ originX: 0.5, originY: 1 }}
      animate={loop({
        y: [0, -amount, 0],
        rotate: [0, 1.2, 0, -1.2, 0],
        transition: { duration: 3.6, ease: 'easeInOut', repeat: Infinity, delay },
      })}
    >
      {children}
    </motion.div>
  );
}

/**
 * A card that tilts toward the pointer in 3D (mouse and pen only; touch scrolls
 * normally). Springs back when the pointer leaves.
 */
export function TiltCard({ children, className, max = 10 }: { children: ReactNode; className?: string; max?: number }) {
  const { reduced } = useMotionSafe();
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const rotateY = useSpring(useTransform(px, [0, 1], [-max, max]), { stiffness: 220, damping: 20 });
  const rotateX = useSpring(useTransform(py, [0, 1], [max, -max]), { stiffness: 220, damping: 20 });
  const glare = useTransform(
    px,
    (x) => `radial-gradient(circle at ${Math.round(x * 100)}% 20%, rgb(255 255 255 / 0.9), transparent 55%)`,
  );

  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    if (reduced || event.pointerType === 'touch') return;
    const rect = event.currentTarget.getBoundingClientRect();
    px.set((event.clientX - rect.left) / rect.width);
    py.set((event.clientY - rect.top) / rect.height);
  };
  const reset = () => {
    px.set(0.5);
    py.set(0.5);
  };

  return (
    <div className={cn('[perspective:1000px]', className)} onPointerMove={onMove} onPointerLeave={reset}>
      <motion.div
        style={reduced ? undefined : { rotateX, rotateY, transformStyle: 'preserve-3d' }}
        className="relative"
      >
        {children}
        {!reduced && (
          <motion.span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-60 mix-blend-soft-light"
            style={{ background: glare }}
          />
        )}
      </motion.div>
    </div>
  );
}

/** Floats a child gently up and down forever (badges, the hero card). */
export function Floaty({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  const { loop, key } = useMotionSafe();
  return (
    <motion.div
      key={key}
      className={className}
      animate={loop({ y: [0, -10, 0], transition: { duration: 5, ease: 'easeInOut', repeat: Infinity, delay } })}
    >
      {children}
    </motion.div>
  );
}
