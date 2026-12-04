import { CharacterFrame } from './CharacterFrame';
import type { CharacterProps } from './CharacterFrame';
import { FOREST, FOREST_DARK, LIME, OUTLINE, SKIN, WHITE } from './palette';
import { Fold, Hand, Head, Lean, Legs, Limb, Neck, OpenHand, PointingHand, ThumbsUp, Torso } from './parts';

/**
 * thumbsUp = success moments (patient registered), greeting
 * point    = striding and pointing at something
 * stop     = a raised palm, politely (forbidden page)
 */
export type DoctorPose = 'thumbsUp' | 'point' | 'stop';

const SKIN_TONE = SKIN.umber;

/** Long white coat over a lime shirt and forest tie, with pockets and folds. */
function Coat() {
  return (
    <>
      <Torso fill={WHITE} shape={{ bottom: 238, hip: 36 }} />
      <path d="M88 102 L100 140 L112 102 Z" fill={LIME} {...OUTLINE} strokeWidth={2.5} />
      <path d="M97 110 L103 110 L106 136 L100 144 L94 136 Z" fill={FOREST} {...OUTLINE} strokeWidth={2.5} />
      <path d="M82 104 L96 152 M118 104 L104 152" fill="none" {...OUTLINE} strokeWidth={3} />
      <Fold d="M100 150 V236" />
      <rect x={74} y={130} width={18} height={14} rx={2} fill={WHITE} {...OUTLINE} strokeWidth={2.5} />
      <path d="M79 130 V122" stroke={FOREST} strokeWidth={3} strokeLinecap="round" />
      <Fold d="M74 198 h20 M106 198 h20" />
      <Fold d="M72 220 Q76 230 72 236" />
      <Fold d="M128 218 Q124 228 128 236" />
    </>
  );
}

export function Doctor({ pose = 'thumbsUp', ...frame }: CharacterProps & { pose?: DoctorPose }) {
  const legs = pose === 'point' ? 'stride' : 'stand';
  const lean = pose === 'point' ? 6 : pose === 'thumbsUp' ? -2 : 0;

  return (
    <CharacterFrame {...frame}>
      <Legs pose={legs} color={FOREST_DARK} />

      <Lean angle={lean}>
        <Neck skin={SKIN_TONE} />
        <Coat />

        {pose === 'thumbsUp' && (
          <>
            <Head skin={SKIN_TONE} hair="short" turn={1} tilt={6} expression="grin" brows="raised" glasses facialHair="goatee" />
            {/* Hand tucked in the coat pocket */}
            <Limb d="M76 112 Q62 150 82 196" color={WHITE} />
            <path d="M72 198 h22" fill="none" {...OUTLINE} />
            <Limb d="M124 112 Q156 134 156 96" color={WHITE} />
            <ThumbsUp x={157} y={88} skin={SKIN_TONE} />
          </>
        )}

        {pose === 'point' && (
          <>
            <Head skin={SKIN_TONE} hair="short" turn={1} tilt={2} expression="smile" brows="raised" glasses facialHair="goatee" />
            <Limb d="M76 112 Q62 148 58 172" color={WHITE} />
            <Hand x={56} y={176} skin={SKIN_TONE} />
            <Limb d="M124 112 Q160 112 178 98" color={WHITE} />
            <PointingHand x={180} y={96} skin={SKIN_TONE} angle={-20} />
          </>
        )}

        {pose === 'stop' && (
          <>
            <Head skin={SKIN_TONE} hair="short" turn={0} tilt={-7} expression="smile" brows="soft" glasses facialHair="goatee" />
            <Limb d="M76 112 Q62 150 66 182" color={WHITE} />
            <Hand x={66} y={186} skin={SKIN_TONE} />
            <Limb d="M124 112 Q156 104 156 70" color={WHITE} />
            <OpenHand x={156} y={58} skin={SKIN_TONE} />
          </>
        )}
      </Lean>
    </CharacterFrame>
  );
}
