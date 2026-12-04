import { CharacterFrame } from './CharacterFrame';
import type { CharacterProps } from './CharacterFrame';
import { FOREST, LIME, MINT, OUTLINE, SKIN, WHITE } from './palette';
import { Fold, Hand, Head, Lean, Legs, Limb, Neck, ThumbsUp, Torso } from './parts';

/** bottle = holding a pill bottle up high; thumbsUp = all good (no stock alerts). */
export type PharmacistPose = 'bottle' | 'thumbsUp';

const SKIN_TONE = SKIN.ebony;

/** Mint shirt with a white apron: straps, a pocket and a forest cross. */
function Apron() {
  return (
    <>
      <Torso fill={MINT} shape={{ bottom: 196 }} />
      <Fold d="M88 102 L100 114 L112 102" />
      <path d="M76 124 H124 L129 216 H71 Z" fill={WHITE} {...OUTLINE} />
      <Fold d="M80 124 L84 104 M120 124 L116 104" />
      <path d="M100 140 v18 M91 149 h18" stroke={FOREST} strokeWidth={4.5} strokeLinecap="round" />
      <path d="M86 176 h28 v16 h-28 z" fill={WHITE} {...OUTLINE} strokeWidth={2.5} />
      <Fold d="M78 200 Q82 208 78 214" />
    </>
  );
}

export function Pharmacist({ pose = 'bottle', ...frame }: CharacterProps & { pose?: PharmacistPose }) {
  return (
    <CharacterFrame {...frame}>
      <Legs pose="relaxed" color={FOREST} />

      <Lean angle={-3}>
        <Neck skin={SKIN_TONE} />
        <Apron />
        <Head skin={SKIN_TONE} hair="bald" turn={-1} tilt={-5} expression="grin" brows="raised" facialHair="beard" />

        {/* Hand on the hip */}
        <Limb d="M76 112 Q52 146 74 170" color={MINT} />
        <Hand x={76} y={172} skin={SKIN_TONE} />

        {pose === 'bottle' && (
          <>
            <Limb d="M124 112 Q150 92 152 60" color={MINT} />
            <rect x={138} y={20} width={28} height={36} rx={6} fill={LIME} {...OUTLINE} />
            <rect x={140} y={10} width={24} height={12} rx={3} fill={FOREST} {...OUTLINE} strokeWidth={3} />
            <rect x={143} y={30} width={18} height={14} rx={2} fill={WHITE} {...OUTLINE} strokeWidth={2.5} />
            <path d="M174 22 l9 -5 M176 36 l10 0" stroke={FOREST} strokeWidth={3} strokeLinecap="round" />
            <Hand x={152} y={58} skin={SKIN_TONE} />
          </>
        )}

        {pose === 'thumbsUp' && (
          <>
            <Limb d="M124 112 Q156 134 156 96" color={MINT} />
            <ThumbsUp x={157} y={88} skin={SKIN_TONE} />
          </>
        )}
      </Lean>
    </CharacterFrame>
  );
}
