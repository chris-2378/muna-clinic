import { CharacterFrame } from './CharacterFrame';
import type { CharacterProps } from './CharacterFrame';
import { FOREST, INK, LIME, MINT, OUTLINE, SKIN, WHITE } from './palette';
import { Fold, Hand, Head, Lean, Legs, Limb, NameBadge, Neck, Torso } from './parts';

/**
 * stethoscope = walking briskly, stethoscope round the neck; coffee = a calm coffee break (empty queue);
 * form = reading a paper form held in both hands (power-cut scene on the landing page).
 */
export type NursePose = 'stethoscope' | 'coffee' | 'form';

const SKIN_TONE = SKIN.ebony;

function Scrubs() {
  return (
    <>
      <Torso fill={FOREST} shape={{ bottom: 196 }} />
      <path d="M86 102 L100 124 L114 102 Z" fill={MINT} {...OUTLINE} strokeWidth={2.5} />
      {/* Chest pocket with pens */}
      <rect x={111} y={131} width={4} height={11} rx={1.5} fill={LIME} {...OUTLINE} strokeWidth={2} />
      <rect x={117} y={133} width={4} height={9} rx={1.5} fill={WHITE} {...OUTLINE} strokeWidth={2} />
      <path d="M108 140 h18 v14 h-18 z" fill={FOREST} {...OUTLINE} strokeWidth={2.5} />
      <NameBadge x={84} y={140} angle={4} />
      <Fold d="M80 176 Q86 184 82 192" color={MINT} />
      <Fold d="M120 178 Q116 186 120 192" color={MINT} />
      {/* Stethoscope */}
      <Limb d="M84 106 Q76 146 100 154 Q124 146 116 106" color={WHITE} width={4} />
      <circle cx={100} cy={159} r={7} fill={LIME} {...OUTLINE} strokeWidth={2.5} />
    </>
  );
}

export function Nurse({ pose = 'stethoscope', ...frame }: CharacterProps & { pose?: NursePose }) {
  return (
    <CharacterFrame {...frame}>
      <Legs pose={pose === 'stethoscope' ? 'stride' : 'relaxed'} color={FOREST} />

      <Lean angle={pose === 'stethoscope' ? 4 : -3}>
        <Neck skin={SKIN_TONE} />
        <Scrubs />

        {pose === 'stethoscope' && (
          <>
            <Head skin={SKIN_TONE} hair="braids" turn={1} tilt={3} expression="smile" brows="raised" />
            <Limb d="M76 112 Q60 146 54 170" color={FOREST} />
            <Hand x={52} y={174} skin={SKIN_TONE} />
            <Limb d="M124 112 Q140 148 150 172" color={FOREST} />
            <Hand x={152} y={176} skin={SKIN_TONE} />
          </>
        )}

        {pose === 'form' && (
          <>
            <Head skin={SKIN_TONE} hair="braids" turn={1} tilt={10} expression="smile" brows="soft" />
            <Limb d="M76 112 Q62 146 82 160" color={FOREST} />
            <Limb d="M124 112 Q140 146 124 158" color={FOREST} />
            {/* The paper form, tilted towards her */}
            <g transform="rotate(-8 104 150)">
              <rect x={78} y={124} width={50} height={60} rx={3} fill={WHITE} {...OUTLINE} strokeWidth={3} />
              <path d="M86 136 h32 M86 146 h26 M86 156 h30 M86 166 h18" stroke={INK} strokeWidth={2} strokeLinecap="round" />
              <path d="M110 170 l5 5 l9 -11" fill="none" stroke={FOREST} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
            </g>
            <Hand x={82} y={162} skin={SKIN_TONE} />
            <Hand x={124} y={158} skin={SKIN_TONE} />
          </>
        )}

        {pose === 'coffee' && (
          <>
            <Head skin={SKIN_TONE} hair="braids" turn={-1} tilt={-8} expression="happy" brows="soft" />
            <Limb d="M76 112 Q52 146 74 170" color={FOREST} />
            <Hand x={76} y={172} skin={SKIN_TONE} />
            <path d="M142 108 q-5 -8 0 -14 M152 108 q-5 -8 0 -14" fill="none" stroke={INK} strokeWidth={2.5} strokeLinecap="round" />
            <path d="M134 116 h26 l-3 30 h-20 z" fill={WHITE} {...OUTLINE} />
            <path d="M160 122 q10 0 8 11 q-2 7 -10 5" fill="none" {...OUTLINE} strokeWidth={3} />
            <path d="M136 126 h22" stroke={LIME} strokeWidth={4} />
            <Limb d="M124 112 Q150 154 134 142" color={FOREST} />
            <Hand x={136} y={140} skin={SKIN_TONE} />
          </>
        )}
      </Lean>
    </CharacterFrame>
  );
}
