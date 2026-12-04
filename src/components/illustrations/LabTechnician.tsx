import { CharacterFrame } from './CharacterFrame';
import type { CharacterProps } from './CharacterFrame';
import { FOREST, LIME, MINT, OUTLINE, SKIN, WHITE } from './palette';
import { Fold, Hand, Head, Lean, Legs, Limb, NameBadge, Neck, Torso } from './parts';

const SKIN_TONE = SKIN.honey;

/** Coloured samples in the rack, left to right. */
const TUBES = [
  { x: 72, fill: LIME, level: 140 },
  { x: 90, fill: MINT, level: 134 },
  { x: 108, fill: FOREST, level: 144 },
  { x: 126, fill: LIME, level: 130 },
] as const;

/** Lab technician striding in with a rack of test tubes, goggles up, a wink. */
export function LabTechnician(frame: CharacterProps) {
  return (
    <CharacterFrame {...frame}>
      <Legs pose="stride" color={FOREST} />

      <Lean angle={5}>
        <Neck skin={SKIN_TONE} />
        <Torso fill={WHITE} shape={{ bottom: 216, hip: 31 }} />
        <path d="M88 102 L100 122 L112 102 Z" fill={MINT} {...OUTLINE} strokeWidth={2.5} />
        <Fold d="M100 124 V214" />
        <circle cx={104} cy={192} r={2.5} fill={FOREST} />
        <circle cx={104} cy={206} r={2.5} fill={FOREST} />
        <Fold d="M74 196 Q78 206 74 212" />
        <NameBadge x={118} y={128} angle={-5} />

        <Head
          skin={SKIN_TONE}
          hair="locsUp"
          turn={1}
          tilt={6}
          expression="wink"
          brows="raised"
          earrings
        />
        {/* Goggles pushed up on the forehead (follow the head tilt) */}
        <g transform="rotate(6 100 90)">
          <rect x={72} y={38} width={56} height={12} rx={6} fill={LIME} {...OUTLINE} strokeWidth={3} />
          <circle cx={89} cy={44} r={6.5} fill={WHITE} {...OUTLINE} strokeWidth={2.5} />
          <circle cx={111} cy={44} r={6.5} fill={WHITE} {...OUTLINE} strokeWidth={2.5} />
        </g>

        {/* Test-tube rack held in both hands */}
        <Limb d="M76 112 Q54 140 62 156" color={WHITE} />
        <Limb d="M124 112 Q150 138 150 156" color={WHITE} />
        <rect x={62} y={160} width={98} height={12} rx={3} fill={FOREST} {...OUTLINE} strokeWidth={3} />
        {TUBES.map((tube) => (
          <g key={tube.x}>
            <rect x={tube.x} y={116} width={13} height={52} rx={6.5} fill={WHITE} />
            <path d={`M${tube.x} ${tube.level} H${tube.x + 13} V161.5 a6.5 6.5 0 0 1 -13 0 Z`} fill={tube.fill} />
            <rect x={tube.x} y={116} width={13} height={52} rx={6.5} fill="none" {...OUTLINE} strokeWidth={2.5} />
          </g>
        ))}
        <rect x={62} y={140} width={98} height={8} rx={3} fill={FOREST} {...OUTLINE} strokeWidth={3} />
        <Hand x={62} y={158} skin={SKIN_TONE} />
        <Hand x={152} y={158} skin={SKIN_TONE} />
      </Lean>
    </CharacterFrame>
  );
}
