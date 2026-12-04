'use client';

/**
 * Small motion wrappers built on src/lib/motion.ts. All respect reduced motion.
 * Use PageTransition in a route group's template.tsx; use Stagger/StaggerItem
 * for card rows and lists that should appear one after another on first load.
 */
import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { fadeSlide, stagger, staggerItem, useMotionSafe } from '@/lib/motion';

interface WrapperProps {
  children: ReactNode;
  className?: string;
}

/** Quick fade + 8px slide (200 ms) when a page mounts. */
export function PageTransition({ children, className }: WrapperProps) {
  const { entrance, key } = useMotionSafe();
  return (
    <motion.div key={key} variants={fadeSlide} {...entrance} className={className}>
      {children}
    </motion.div>
  );
}

/** Parent: children marked StaggerItem appear 40 ms apart. */
export function Stagger({ children, className }: WrapperProps) {
  const { entrance, key } = useMotionSafe();
  return (
    <motion.div key={key} variants={stagger} {...entrance} className={className}>
      {children}
    </motion.div>
  );
}

/** Child of Stagger. It inherits the hidden/visible state from its parent. */
export function StaggerItem({ children, className }: WrapperProps) {
  return (
    <motion.div variants={staggerItem} className={className}>
      {children}
    </motion.div>
  );
}
