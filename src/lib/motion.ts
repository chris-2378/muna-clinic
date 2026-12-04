/**
 * Motion presets (the "motion" library, formerly Framer Motion).
 *
 * Rules from the design brief:
 *   - Decorative motion only on the login hero, characters, greeting, empty states
 *     and the "patient registered" moment.
 *   - Work screens (forms, tables, queue, lab, pharmacy): NO decorative motion,
 *     only feedback under 200 ms. Staff never wait for an animation.
 *   - prefers-reduced-motion: no decorative motion or loops at all.
 *
 * Use with useMotionSafe(), which turns entrances and loops off when the user
 * asks for reduced motion:
 *
 *   const { entrance, loop, key } = useMotionSafe();
 *   <motion.span key={key} variants={popIn(0.2, -6)} {...entrance}> // entrance (once)
 *     <motion.span animate={loop(float())}>Sticker</motion.span>     // loop on a child
 *   </motion.span>
 *
 * Always put `key` on the outermost animated element: see useMotionSafe below.
 */
import { useSyncExternalStore } from 'react';
import type { TargetAndTransition, Variants } from 'motion/react';

/** Soft "ease-out-quint": quick start, gentle landing. */
export const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];

/** Page transitions and simple appearances: fade + 8px slide, 200 ms. */
export const fadeSlide: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.2, ease: 'easeOut' } },
};

/** Parent of a list/card row: children appear 40 ms apart (first load only). */
export const stagger: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.04 } },
};

/** Child of `stagger`. */
export const staggerItem: Variants = fadeSlide;

/** Stickers and badges: pop in with a tiny overshoot. */
export function popIn(delay = 0, rotate = 0): Variants {
  return {
    hidden: { opacity: 0, scale: 0.6, rotate },
    visible: {
      opacity: 1,
      scale: 1,
      rotate,
      transition: { type: 'spring', stiffness: 420, damping: 14, delay },
    },
  };
}

/** Characters entering from an edge of the screen: 600 ms ease-out. */
export function walkIn(from: 'left' | 'right' | 'bottomLeft', delay = 0): Variants {
  const start =
    from === 'bottomLeft' ? { x: -90, y: 70 } : { x: from === 'left' ? -120 : 120, y: 0 };
  return {
    hidden: { opacity: 0, ...start },
    visible: { opacity: 1, x: 0, y: 0, transition: { duration: 0.6, ease: EASE_OUT, delay } },
  };
}

/** SVG path that draws itself in (stroke-dashoffset via pathLength), 1.2 s. */
export const drawLine: Variants = {
  hidden: { pathLength: 0 },
  visible: { pathLength: 1, transition: { duration: 1.2, ease: 'easeInOut' } },
};

/** Endless slow float, about 4px up and down over 4 s. */
export function float(delay = 0): TargetAndTransition {
  return {
    y: [0, -4, 0],
    transition: { duration: 4, ease: 'easeInOut', repeat: Infinity, delay },
  };
}

/** Character idle: a 2° wobble every few seconds. */
export const idleWobble: TargetAndTransition = {
  rotate: [0, 2, -1.5, 0],
  transition: { duration: 1.4, ease: 'easeInOut', repeat: Infinity, repeatDelay: 4.5 },
};

/** Character idle: a quick blink every few seconds. */
export const idleBlink: TargetAndTransition = {
  scaleY: [1, 0.1, 1],
  transition: { duration: 0.22, repeat: Infinity, repeatDelay: 3.8 },
};

/** Buttons get their press scale (0.97) from CSS, so this is only for motion elements. */
export const pressScale = { scale: 0.97 } as const;

export interface MotionSafe {
  /** True when the user asked for reduced motion (always false during server render/hydration). */
  reduced: boolean;
  /**
   * React key for the outermost animated element. It changes when the preference
   * becomes known after hydration, so the element remounts straight into its final,
   * still state (no entrance, no loops) for reduced-motion users.
   */
  key: 'moving' | 'still';
  /**
   * Spread on a motion element that uses hidden/visible variants. With reduced
   * motion it starts directly in "visible" (no entrance animation).
   */
  entrance: { initial: 'hidden' | false; animate: 'visible' };
  /** Returns the looping animation, or undefined (no animation) when motion is reduced. */
  loop: <T>(animation: T) => T | undefined;
}

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeToMotionPreference(onChange: () => void): () => void {
  const query = window.matchMedia(REDUCED_MOTION_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/**
 * Hydration-safe: the server cannot know the user's preference, so the server
 * snapshot (also used while hydrating) is `false`; React re-renders with the real
 * value right after. (motion's own useReducedMotion reads it during the first
 * client render, which caused hydration mismatches.)
 */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeToMotionPreference,
    () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
    () => false,
  );
}

export function useMotionSafe(): MotionSafe {
  const reduced = usePrefersReducedMotion();
  return {
    reduced,
    key: reduced ? 'still' : 'moving',
    entrance: { initial: reduced ? false : 'hidden', animate: 'visible' },
    loop: (animation) => (reduced ? undefined : animation),
  };
}
