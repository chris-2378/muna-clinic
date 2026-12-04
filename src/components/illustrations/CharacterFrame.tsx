'use client';

import { motion } from 'motion/react';
import { useId, useMemo } from 'react';
import type { ReactNode } from 'react';
import { idleWobble, useMotionSafe } from '@/lib/motion';
import { FabricPatterns, IllustrationContext } from './parts';
import type { IllustrationContextValue } from './parts';

export interface CharacterProps {
  /** Height in px (the width follows the 200:320 canvas). Default 240. */
  size?: number;
  /**
   * Accessible description. Leave it out for decorative use (the usual case):
   * the character is then hidden from screen readers.
   */
  title?: string;
  /** Idle wobble and blink. Always off when the user prefers reduced motion. */
  animated?: boolean;
  className?: string;
}

export const VIEW_WIDTH = 200;
export const VIEW_HEIGHT = 320;

/**
 * The SVG canvas every character is drawn on. It adds:
 *   - a subtle "hand-drawn" wobble (an SVG displacement filter) so lines look drawn, not geometric
 *   - fabric patterns (unique ids per instance)
 *   - the gentle idle animation (wobble + blink), off with reduced motion
 */
export function CharacterFrame({
  size = 240,
  title,
  animated = true,
  className,
  children,
}: CharacterProps & { children: ReactNode }) {
  const { reduced, key } = useMotionSafe();
  const live = animated && !reduced;
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const titleId = `${uid}-title`;
  const filterId = `${uid}-sketch`;

  const context = useMemo<IllustrationContextValue>(
    () => ({
      live,
      ids: { wrapper: `${uid}-wrapper`, dots: `${uid}-dots`, stripes: `${uid}-stripes` },
    }),
    [live, uid],
  );

  return (
    <IllustrationContext.Provider value={context}>
      <motion.svg
        key={key}
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
        height={size}
        width={Math.round((size * VIEW_WIDTH) / VIEW_HEIGHT)}
        overflow="visible"
        focusable="false"
        role={title ? 'img' : undefined}
        aria-labelledby={title ? titleId : undefined}
        aria-hidden={title ? undefined : true}
        className={className}
        style={{ originX: 0.5, originY: 1 }}
        animate={live ? idleWobble : undefined}
      >
        {title && <title id={titleId}>{title}</title>}
        <defs>
          <filter id={filterId} filterUnits="userSpaceOnUse" x={-60} y={-60} width={320} height={440}>
            <feTurbulence type="fractalNoise" baseFrequency={0.04} numOctaves={2} seed={7} result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale={2.6} xChannelSelector="R" yChannelSelector="G" />
          </filter>
          <FabricPatterns ids={context.ids} />
        </defs>
        <g filter={`url(#${filterId})`}>{children}</g>
      </motion.svg>
    </IllustrationContext.Provider>
  );
}
