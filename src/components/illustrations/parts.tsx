'use client';

/**
 * Drawing kit shared by every character. Canvas: 200 × 320.
 *   head centre (100, 60) · shoulders y ≈ 104 · hips (100, 192) · feet y ≈ 300
 * Limbs are thick outlined strokes, so a pose is just a different path.
 * Upper bodies lean by rotating around the hips (<Lean>); heads tilt around the chin.
 */
import { motion } from 'motion/react';
import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { idleBlink } from '@/lib/motion';
import { BLUSH, DETAIL, FOREST, HAIR, INK, LIME, OUTLINE, WHITE } from './palette';

/* ---------- Context: idle motion + per-instance SVG ids ---------- */

export interface IllustrationIds {
  /** Lime fabric with forest zigzags and dots (mother's wrapper). */
  wrapper: string;
  /** Forest fabric with lime dots (head wraps). */
  dots: string;
  /** Forest fabric with lime diagonal stripes (baby carrier). */
  stripes: string;
}

export interface IllustrationContextValue {
  live: boolean;
  ids: IllustrationIds;
}

export const IllustrationContext = createContext<IllustrationContextValue>({
  live: false,
  ids: { wrapper: 'muna-wrapper', dots: 'muna-dots', stripes: 'muna-stripes' },
});

export function useIllustration(): IllustrationContextValue {
  return useContext(IllustrationContext);
}

/** Pattern fills, defined once per character in <defs>. */
export function FabricPatterns({ ids }: { ids: IllustrationIds }) {
  return (
    <>
      <pattern id={ids.wrapper} patternUnits="userSpaceOnUse" width={16} height={16}>
        <rect width={16} height={16} fill={LIME} />
        <path d="M0 12 L4 8 L8 12 L12 8 L16 12" fill="none" stroke={FOREST} strokeWidth={2} strokeLinejoin="round" />
        <circle cx={8} cy={3} r={1.7} fill={FOREST} />
      </pattern>
      <pattern id={ids.dots} patternUnits="userSpaceOnUse" width={14} height={14}>
        <rect width={14} height={14} fill={FOREST} />
        <circle cx={3.5} cy={3.5} r={1.8} fill={LIME} />
        <circle cx={10.5} cy={10.5} r={1.8} fill={LIME} />
      </pattern>
      <pattern id={ids.stripes} patternUnits="userSpaceOnUse" width={10} height={10} patternTransform="rotate(35)">
        <rect width={10} height={10} fill={FOREST} />
        <rect width={3} height={10} fill={LIME} />
      </pattern>
    </>
  );
}

/* ---------- Limbs, hands, feet ---------- */

const ROUND = { strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** An arm or leg: an outlined tube along path `d` (outline ≈ 3.5px each side). */
export function Limb({ d, color, width = 16 }: { d: string; color: string; width?: number }) {
  return (
    <>
      <path d={d} fill="none" stroke={INK} strokeWidth={width + 7} {...ROUND} />
      <path d={d} fill="none" stroke={color} strokeWidth={width} {...ROUND} />
    </>
  );
}

/** A big round fist. */
export function Hand({ x, y, skin, r = 11 }: { x: number; y: number; skin: string; r?: number }) {
  return <circle cx={x} cy={y} r={r} fill={skin} {...OUTLINE} />;
}

/** Fingers drawn as small outlined strokes, used by the open and pointing hands. */
function Finger({ d, skin }: { d: string; skin: string }) {
  return (
    <>
      <path d={d} fill="none" stroke={INK} strokeWidth={10} {...ROUND} />
      <path d={d} fill="none" stroke={skin} strokeWidth={4.5} {...ROUND} />
    </>
  );
}

/** Open hand, fingers up (waving, "stop"). `angle` rotates it. */
export function OpenHand({ x, y, skin, angle = 0 }: { x: number; y: number; skin: string; angle?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <Finger d="M-8 -6 L-12 -21" skin={skin} />
      <Finger d="M-3 -9 L-4 -26" skin={skin} />
      <Finger d="M3 -9 L4 -26" skin={skin} />
      <Finger d="M8 -6 L12 -20" skin={skin} />
      <Finger d="M-10 3 L-20 -5" skin={skin} />
      <ellipse cx={0} cy={0} rx={12} ry={12.5} fill={skin} {...OUTLINE} />
    </g>
  );
}

/** Fist with the index finger pointing along `angle` (0 = to the right). */
export function PointingHand({ x, y, skin, angle = 0 }: { x: number; y: number; skin: string; angle?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <Finger d="M6 -4 L24 -6" skin={skin} />
      <circle cx={0} cy={0} r={11} fill={skin} {...OUTLINE} />
    </g>
  );
}

/** A proud thumbs up. */
export function ThumbsUp({ x, y, skin, angle = 0 }: { x: number; y: number; skin: string; angle?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <rect x={-10} y={-30} width={12} height={26} rx={6} fill={skin} {...OUTLINE} />
      <rect x={-13} y={-10} width={27} height={22} rx={9} fill={skin} {...OUTLINE} />
      <path d="M-1 -3 h12 M-1 4 h12" {...DETAIL} />
    </g>
  );
}

export function Shoe({ x, y, angle = 0, color = INK }: { x: number; y: number; angle?: number; color?: string }) {
  return <ellipse cx={x} cy={y} rx={16} ry={7.5} fill={color} transform={`rotate(${angle} ${x} ${y})`} />;
}

/**
 * stand   = feet apart, weight even
 * stride  = mid-stride walking to the right (back leg pushing off, front knee bent)
 * relaxed = weight on one leg, the other knee bent outward
 */
export type LegPose = 'stand' | 'stride' | 'relaxed';

/** Long legs (exaggerated) from the hips to the feet. Width 18 = trousers, 13 = bare legs. */
export function Legs({ pose, color, width = 18 }: { pose: LegPose; color: string; width?: number }) {
  switch (pose) {
    case 'stand':
      return (
        <>
          <Limb d="M90 188 Q87 244 84 296" color={color} width={width} />
          <Limb d="M110 188 Q114 244 118 296" color={color} width={width} />
          <Shoe x={78} y={302} angle={-4} />
          <Shoe x={124} y={302} angle={4} />
        </>
      );
    case 'stride':
      return (
        <>
          <Limb d="M94 188 Q84 246 66 292" color={color} width={width} />
          <Limb d="M108 188 Q134 236 138 296" color={color} width={width} />
          <Shoe x={58} y={296} angle={-28} />
          <Shoe x={146} y={302} angle={6} />
        </>
      );
    case 'relaxed':
      return (
        <>
          <Limb d="M92 188 Q93 244 94 298" color={color} width={width} />
          <Limb d="M110 188 Q132 240 120 296" color={color} width={width} />
          <Shoe x={88} y={304} angle={-3} />
          <Shoe x={128} y={301} angle={10} />
        </>
      );
  }
}

/* ---------- Body ---------- */

/** Rotates the upper body (torso, arms, head) around the hips: + leans right, − leans left. */
export function Lean({ angle, children }: { angle: number; children: ReactNode }) {
  return <g transform={`rotate(${angle} 100 192)`}>{children}</g>;
}

export function Neck({ skin }: { skin: string }) {
  return <rect x={91} y={82} width={18} height={26} rx={4} fill={skin} {...OUTLINE} />;
}

export interface TorsoShape {
  top?: number;
  bottom?: number;
  shoulder?: number;
  hip?: number;
}

/** A soft trapezoid torso. Bigger `hip` than `shoulder` makes a flared coat or dress. */
export function torsoPath({ top = 102, bottom = 196, shoulder = 28, hip = 27 }: TorsoShape = {}): string {
  const l = 100 - shoulder;
  const r = 100 + shoulder;
  const hl = 100 - hip;
  const hr = 100 + hip;
  return [
    `M${l} ${top + 14}`,
    `Q${l} ${top} ${l + 16} ${top}`,
    `L${r - 16} ${top}`,
    `Q${r} ${top} ${r} ${top + 14}`,
    `L${hr} ${bottom - 7}`,
    `Q${hr} ${bottom} ${hr - 8} ${bottom}`,
    `L${hl + 8} ${bottom}`,
    `Q${hl} ${bottom} ${hl} ${bottom - 7}`,
    'Z',
  ].join(' ');
}

export function Torso({ fill, shape, d }: { fill: string; shape?: TorsoShape; d?: string }) {
  return <path d={d ?? torsoPath(shape)} fill={fill} {...OUTLINE} strokeWidth={4} />;
}

/** A thin fold or seam line. */
export function Fold({ d, color = INK }: { d: string; color?: string }) {
  return <path d={d} {...DETAIL} stroke={color} />;
}

/** Small lime name badge with a "name" line. */
export function NameBadge({ x, y, angle = 0 }: { x: number; y: number; angle?: number }) {
  return (
    <g transform={`rotate(${angle} ${x} ${y})`}>
      <rect x={x - 10} y={y - 6} width={20} height={12} rx={2.5} fill={LIME} {...OUTLINE} strokeWidth={2.5} />
      <path d={`M${x - 5} ${y} h10`} stroke={FOREST} strokeWidth={2} strokeLinecap="round" />
    </g>
  );
}

/* ---------- Head ---------- */

export type HairStyle = 'puff' | 'braids' | 'short' | 'twists' | 'bald' | 'locsUp' | 'wrap';
export type Expression = 'smile' | 'grin' | 'wink' | 'open' | 'happy';
export type Brows = 'raised' | 'soft';
export type FacialHair = 'none' | 'goatee' | 'beard';

export interface HeadProps {
  skin: string;
  hair: HairStyle;
  /** Fill for the 'wrap' hair style (a colour or a pattern url). */
  wrapFill?: string;
  /** −1 = three-quarter turn to the viewer's left, 1 = to the right, 0 = front. */
  turn?: -1 | 0 | 1;
  /** Head tilt in degrees around the chin. */
  tilt?: number;
  expression?: Expression;
  brows?: Brows;
  glasses?: boolean;
  facialHair?: FacialHair;
  earrings?: boolean;
}

function HairBack({ hair }: { hair: HairStyle }) {
  switch (hair) {
    case 'puff':
      return <circle cx={106} cy={22} r={17} fill={HAIR} {...OUTLINE} />;
    case 'braids':
      return (
        <>
          <Limb d="M76 52 Q64 96 70 142" color={HAIR} width={9} />
          <Limb d="M124 52 Q138 96 132 142" color={HAIR} width={9} />
          <circle cx={70} cy={148} r={5} fill={LIME} {...OUTLINE} strokeWidth={2.5} />
          <circle cx={132} cy={148} r={5} fill={LIME} {...OUTLINE} strokeWidth={2.5} />
        </>
      );
    case 'locsUp':
      return (
        <>
          <Limb d="M88 32 Q78 6 96 4" color={HAIR} width={8} />
          <Limb d="M100 30 Q100 0 114 6" color={HAIR} width={8} />
          <Limb d="M110 32 Q126 10 130 24" color={HAIR} width={8} />
          <rect x={94} y={24} width={20} height={8} rx={4} fill={LIME} {...OUTLINE} strokeWidth={2.5} />
        </>
      );
    case 'wrap':
      return (
        <>
          <path d="M108 22 Q132 -2 144 16 Q134 28 116 28 Z" fill={FOREST} {...OUTLINE} />
          <path d="M98 24 Q82 2 70 14 Q78 28 94 28 Z" fill={FOREST} {...OUTLINE} />
        </>
      );
    default:
      return null;
  }
}

function HairFront({ hair, wrapFill }: { hair: HairStyle; wrapFill: string }) {
  switch (hair) {
    case 'puff':
      return (
        <path
          d="M73 60 Q69 30 100 29 Q131 30 127 60 Q122 46 108 42 Q96 50 80 46 Q74 52 73 60 Z"
          fill={HAIR}
          {...OUTLINE}
        />
      );
    case 'braids':
      return (
        <>
          <path d="M72 62 Q68 28 100 28 Q132 28 128 62 Q120 44 100 42 Q80 44 72 62 Z" fill={HAIR} {...OUTLINE} />
          <path d="M100 30 L98 42" stroke={WHITE} strokeOpacity={0.35} strokeWidth={2} strokeLinecap="round" />
        </>
      );
    case 'short':
    case 'locsUp':
      return (
        <path d="M73 56 Q72 30 100 30 Q128 30 127 56 Q120 42 104 42 Q86 40 73 56 Z" fill={HAIR} {...OUTLINE} />
      );
    case 'twists':
      return (
        <path
          d="M72 58 Q66 40 76 34 Q78 22 90 24 Q96 14 106 20 Q118 16 122 28 Q134 32 128 58 Q118 42 100 42 Q82 42 72 58 Z"
          fill={HAIR}
          {...OUTLINE}
        />
      );
    case 'bald':
      return (
        <path
          d="M78 44 Q88 34 100 33"
          fill="none"
          stroke={WHITE}
          strokeOpacity={0.35}
          strokeWidth={4}
          strokeLinecap="round"
        />
      );
    case 'wrap':
      return (
        <>
          <path d="M70 64 Q62 18 100 16 Q140 18 130 64 Q120 46 100 46 Q80 46 70 64 Z" fill={wrapFill} {...OUTLINE} />
          <path d="M80 40 Q100 30 122 38" {...DETAIL} />
        </>
      );
  }
}

/** Head with neck-free face, hair, expression and optional glasses / facial hair. */
export function Head({
  skin,
  hair,
  wrapFill = LIME,
  turn = 0,
  tilt = 0,
  expression = 'smile',
  brows = 'soft',
  glasses = false,
  facialHair = 'none',
  earrings = false,
}: HeadProps) {
  const { live } = useIllustration();
  const s = turn * 5; // features shift toward the side the head turns to
  const leftEye = 90 + s;
  const rightEye = 110 + s;
  const farEyeIsRight = turn === 1;
  const eyeRx = (isFar: boolean) => (turn !== 0 && isFar ? 2.9 : 3.5);

  const closedEye = (x: number) => `M${x - 4.5} 64 Q${x} 58 ${x + 4.5} 64`;
  const browPath = (x: number) =>
    brows === 'raised' ? `M${x - 5} 50 Q${x} 44 ${x + 5} 49` : `M${x - 5} 54 Q${x} 51 ${x + 5} 54`;

  const nose =
    turn === 0
      ? 'M99 65 Q104 71 98 74'
      : `M${100 + s + turn * 2} 64 Q${100 + s + turn * 10} 72 ${100 + s + turn * 1} 75`;

  return (
    <g transform={`rotate(${tilt} 100 90)`}>
      <HairBack hair={hair} />

      {/* Ears: both when facing front, only the back one when turned */}
      {turn !== 1 && <circle cx={127} cy={64} r={7} fill={skin} {...OUTLINE} />}
      {turn !== -1 && <circle cx={73} cy={64} r={7} fill={skin} {...OUTLINE} />}
      {earrings && turn !== -1 && <circle cx={72} cy={74} r={3.5} fill={LIME} {...OUTLINE} strokeWidth={2} />}
      {earrings && turn !== 1 && <circle cx={128} cy={74} r={3.5} fill={LIME} {...OUTLINE} strokeWidth={2} />}

      <ellipse cx={100} cy={60} rx={27} ry={30} fill={skin} {...OUTLINE} strokeWidth={4} />

      {facialHair === 'goatee' && <path d="M90 88 Q100 102 110 88 Q100 94 90 88 Z" fill={HAIR} {...OUTLINE} />}
      {facialHair === 'beard' && (
        <path d="M74 66 Q76 100 100 101 Q124 100 126 66 Q120 92 100 93 Q80 92 74 66 Z" fill={HAIR} {...OUTLINE} />
      )}

      <HairFront hair={hair} wrapFill={wrapFill} />

      {/* Cheeks */}
      <ellipse cx={82 + s} cy={74} rx={5} ry={3} fill={BLUSH} opacity={0.35} />
      <ellipse cx={118 + s} cy={74} rx={5} ry={3} fill={BLUSH} opacity={0.35} />

      {/* Eyebrows */}
      <path d={browPath(leftEye)} {...DETAIL} strokeWidth={3} />
      <path d={browPath(rightEye)} {...DETAIL} strokeWidth={3} />

      {/* Eyes (open eyes blink; closed/winking eyes are arcs) */}
      {expression === 'happy' ? (
        <>
          <path d={closedEye(leftEye)} {...DETAIL} strokeWidth={3} />
          <path d={closedEye(rightEye)} {...DETAIL} strokeWidth={3} />
        </>
      ) : (
        <>
          <motion.g animate={live ? idleBlink : undefined}>
            <ellipse cx={leftEye} cy={62} rx={eyeRx(!farEyeIsRight)} ry={4.6} fill={INK} />
            <circle cx={leftEye + 1.3} cy={60.4} r={1.4} fill={WHITE} />
            {expression !== 'wink' && (
              <>
                <ellipse cx={rightEye} cy={62} rx={eyeRx(farEyeIsRight)} ry={4.6} fill={INK} />
                <circle cx={rightEye + 1.3} cy={60.4} r={1.4} fill={WHITE} />
              </>
            )}
          </motion.g>
          {expression === 'wink' && <path d={closedEye(rightEye)} {...DETAIL} strokeWidth={3} />}
        </>
      )}

      {glasses && (
        <>
          <circle cx={leftEye} cy={62} r={9} fill="none" {...OUTLINE} strokeWidth={2.5} />
          <circle cx={rightEye} cy={62} r={9} fill="none" {...OUTLINE} strokeWidth={2.5} />
          <path d={`M${leftEye + 9} 62 L${rightEye - 9} 62`} {...DETAIL} />
        </>
      )}

      <path d={nose} {...DETAIL} />

      {/* Mouth */}
      {expression === 'grin' && (
        <>
          <path d={`M${89 + s} 78 Q${100 + s} 96 ${111 + s} 78 Z`} fill={INK} {...OUTLINE} strokeWidth={2.5} />
          <path d={`M${92 + s} 80 L${108 + s} 80`} stroke={WHITE} strokeWidth={2.5} strokeLinecap="round" />
          <ellipse cx={100 + s} cy={88} rx={5} ry={2.6} fill={BLUSH} />
        </>
      )}
      {expression === 'open' && <ellipse cx={100 + s} cy={83} rx={4.5} ry={5.5} fill={INK} />}
      {expression === 'wink' && <path d={`M${91 + s} 80 Q${102 + s} 89 ${111 + s} 77`} {...DETAIL} strokeWidth={3} />}
      {(expression === 'smile' || expression === 'happy') && (
        <path d={`M${90 + s} 79 Q${100 + s} ${expression === 'happy' ? 90 : 87} ${110 + s} 79`} {...DETAIL} strokeWidth={3} />
      )}
    </g>
  );
}
