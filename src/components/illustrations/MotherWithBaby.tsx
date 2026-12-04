'use client';

import { CharacterFrame } from './CharacterFrame';
import type { CharacterProps } from './CharacterFrame';
import { FOREST, HAIR, INK, LIME, OUTLINE, SKIN } from './palette';
import { Fold, Hand, Head, Lean, Legs, Limb, Neck, Torso, useIllustration } from './parts';

const MOTHER_SKIN = SKIN.umber;
const BABY_SKIN = SKIN.honey;

/** The baby, peeking over the mother's shoulder from the carrier on her back. */
function Baby() {
  return (
    <>
      <circle cx={70} cy={96} r={16} fill={BABY_SKIN} {...OUTLINE} />
      <path d="M60 86 Q70 74 80 86" fill={HAIR} {...OUTLINE} strokeWidth={2.5} />
      <ellipse cx={68} cy={97} rx={2.2} ry={2.8} fill={INK} />
      <ellipse cx={78} cy={97} rx={2.2} ry={2.8} fill={INK} />
      <path d="M70 104 Q74 108 78 104" fill="none" stroke={INK} strokeWidth={2.5} strokeLinecap="round" />
      <circle cx={56} cy={118} r={6} fill={BABY_SKIN} {...OUTLINE} strokeWidth={2.5} />
    </>
  );
}

/** A patient: a mother mid-stride, baby on her back, in a patterned wrapper and head wrap. */
export function MotherWithBaby(frame: CharacterProps) {
  return (
    <CharacterFrame {...frame}>
      <MotherDrawing />
    </CharacterFrame>
  );
}

function MotherDrawing() {
  const { ids } = useIllustration();
  const wrapper = `url(#${ids.wrapper})`;
  const stripes = `url(#${ids.stripes})`;

  return (
    <>
      <Legs pose="stride" color={MOTHER_SKIN} width={13} />

      <Lean angle={3}>
        <Baby />
        <Neck skin={MOTHER_SKIN} />
        <Torso fill={wrapper} shape={{ bottom: 252, hip: 37, shoulder: 27 }} />
        <path d="M64 246 Q100 255 136 246" fill="none" stroke={FOREST} strokeWidth={5} strokeLinecap="round" />
        <Fold d="M70 190 Q100 198 130 190" color={FOREST} />
        {/* Baby carrier cloth across the chest */}
        <path d="M70 150 Q102 132 130 108 L134 128 Q106 152 74 172 Z" fill={stripes} {...OUTLINE} />

        <Head skin={MOTHER_SKIN} hair="wrap" wrapFill={wrapper} turn={1} tilt={4} expression="smile" brows="soft" earrings />

        <Limb d="M76 112 Q62 140 78 150" color={LIME} />
        <Hand x={80} y={152} skin={MOTHER_SKIN} />
        <Limb d="M124 112 Q142 148 150 170" color={LIME} />
        <Hand x={152} y={174} skin={MOTHER_SKIN} />
      </Lean>
    </>
  );
}
