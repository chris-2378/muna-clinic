import { CharacterFrame } from './CharacterFrame';
import type { CharacterProps } from './CharacterFrame';
import { FOREST, FOREST_DARK, INK, LIME, MIST, OUTLINE, SKIN, WHITE } from './palette';
import { Fold, Hand, Head, Lean, Legs, Limb, NameBadge, Neck, Torso } from './parts';

const SKIN_TONE = SKIN.amber;

/** One key hanging from the ring. */
function Key({ x, y, angle, fill }: { x: number; y: number; angle: number; fill: string }) {
  return (
    <g transform={`rotate(${angle} ${x} ${y})`}>
      <path d={`M${x} ${y} V${y + 22} M${x} ${y + 16} h5 M${x} ${y + 21} h4`} stroke={INK} strokeWidth={3.5} strokeLinecap="round" />
      <circle cx={x} cy={y} r={5.5} fill={fill} {...OUTLINE} strokeWidth={2.5} />
    </g>
  );
}

/** Administrator: laptop under one arm, jingling the clinic keys with the other. */
export function Admin(frame: CharacterProps) {
  return (
    <CharacterFrame {...frame}>
      <Legs pose="stride" color={FOREST_DARK} />

      <Lean angle={-2}>
        <Neck skin={SKIN_TONE} />
        {/* White shirt with an open forest cardigan and a lanyard badge */}
        <Torso fill={WHITE} shape={{ bottom: 196 }} />
        <path d="M72 116 Q72 102 88 102 L96 102 L92 196 H78 Q72 196 72 189 Z" fill={FOREST} {...OUTLINE} />
        <path d="M128 116 Q128 102 112 102 L104 102 L108 196 H122 Q128 196 128 189 Z" fill={FOREST} {...OUTLINE} />
        <circle cx={111} cy={150} r={2.5} fill={LIME} />
        <circle cx={111} cy={170} r={2.5} fill={LIME} />
        <path d="M90 104 L100 138 L110 104" fill="none" stroke={LIME} strokeWidth={3} strokeLinecap="round" />
        <NameBadge x={100} y={145} />
        <Fold d="M80 180 Q84 188 80 194" color={LIME} />

        <Head skin={SKIN_TONE} hair="twists" turn={1} tilt={5} expression="grin" brows="raised" />

        {/* Laptop tucked under the left arm */}
        <g transform="rotate(-10 70 156)">
          <rect x={40} y={148} width={58} height={14} rx={4} fill={MIST} {...OUTLINE} />
          <path d="M44 155 H94" stroke={INK} strokeWidth={2} strokeLinecap="round" />
        </g>
        <Limb d="M76 112 Q58 138 72 158" color={FOREST} />
        <Hand x={74} y={160} skin={SKIN_TONE} />

        {/* Keys held up high */}
        <Limb d="M124 112 Q152 104 156 72" color={FOREST} />
        <circle cx={160} cy={80} r={8} fill="none" stroke={INK} strokeWidth={3} />
        <Key x={154} y={92} angle={10} fill={LIME} />
        <Key x={164} y={92} angle={-12} fill={WHITE} />
        <Key x={170} y={86} angle={-34} fill={FOREST} />
        <Hand x={157} y={66} skin={SKIN_TONE} />
        <path d="M176 58 l9 -7 M180 72 l11 0" stroke={FOREST} strokeWidth={3} strokeLinecap="round" />
      </Lean>
    </CharacterFrame>
  );
}
