'use client';

/**
 * Scroll reveals for the landing page: fade + 16px slide up, once, as a block
 * enters the viewport. Lists stagger their items 60 ms apart. With
 * prefers-reduced-motion everything renders in place, with no motion.
 */
import { motion } from 'motion/react';
import type { Variants } from 'motion/react';
import type { ReactNode } from 'react';
import { EASE_OUT, useMotionSafe } from '@/lib/motion';

const VIEWPORT = { once: true, amount: 0.15 } as const;

const rise: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE_OUT } },
};

const group: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.06 } },
};

interface RevealProps {
  children: ReactNode;
  className?: string;
}

/** A block that rises into place once. */
export function Reveal({ children, className }: RevealProps) {
  const { reduced, key } = useMotionSafe();
  if (reduced) return <div className={className}>{children}</div>;
  return (
    <motion.div key={key} className={className} variants={rise} initial="hidden" whileInView="visible" viewport={VIEWPORT}>
      {children}
    </motion.div>
  );
}

/** A list whose RevealItem children appear 60 ms apart. */
export function RevealList({ children, className }: RevealProps) {
  const { reduced, key } = useMotionSafe();
  if (reduced) return <ul className={className}>{children}</ul>;
  return (
    <motion.ul key={key} className={className} variants={group} initial="hidden" whileInView="visible" viewport={VIEWPORT}>
      {children}
    </motion.ul>
  );
}

export function RevealItem({ children, className }: RevealProps) {
  const { reduced } = useMotionSafe();
  if (reduced) return <li className={className}>{children}</li>;
  return (
    <motion.li className={className} variants={rise}>
      {children}
    </motion.li>
  );
}
