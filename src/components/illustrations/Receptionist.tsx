import { CharacterFrame } from './CharacterFrame';
import type { CharacterProps } from './CharacterFrame';
import { FOREST, INK, LIME, MINT, OUTLINE, SKIN, WHITE } from './palette';
import { Fold, Hand, Head, Lean, Legs, Limb, NameBadge, Neck, OpenHand, PointingHand, Torso } from './parts';

/**
 * wave   = clipboard on the hip, other arm waving high, a wink (login hero, greeting)
 * search = leaning in with a huge magnifying glass (no search results)
 * clock  = pointing up at an alarm clock (session timeout warning)
 */
export type ReceptionistPose = 'wave' | 'search' | 'clock';

const SKIN_TONE = SKIN.amber;

function Skirt() {
  return (
    <>
      <path d="M71 180 L129 180 L134 236 Q100 243 66 236 Z" fill={FOREST} {...OUTLINE} strokeWidth={4} />
      <Fold d="M118 214 L121 236" color={LIME} />
    </>
  );
}

function Blouse() {
  return (
    <>
      <Torso fill={MINT} shape={{ bottom: 190 }} />
      <path d="M84 102 L99 120 L92 102 Z" fill={WHITE} {...OUTLINE} strokeWidth={2.5} />
      <path d="M116 102 L101 120 L108 102 Z" fill={WHITE} {...OUTLINE} strokeWidth={2.5} />
      <Fold d="M84 168 Q90 176 86 184" />
      <Fold d="M116 166 Q110 174 114 184" />
      <Fold d="M100 122 L100 182" />
      <NameBadge x={114} y={136} angle={-6} />
    </>
  );
}

export function Receptionist({ pose = 'wave', ...frame }: CharacterProps & { pose?: ReceptionistPose }) {
  const legs = pose === 'search' ? 'stride' : pose === 'clock' ? 'stand' : 'relaxed';
  const lean = pose === 'search' ? 7 : pose === 'clock' ? -3 : -4;

  return (
    <CharacterFrame {...frame}>
      <Legs pose={legs} color={SKIN_TONE} width={13} />
      <Skirt />

      <Lean angle={lean}>
        <Neck skin={SKIN_TONE} />
        <Blouse />

        {pose === 'wave' && (
          <>
            <Head skin={SKIN_TONE} hair="puff" turn={1} tilt={7} expression="wink" brows="raised" earrings />
            <g transform="rotate(-14 84 168)">
              <rect x={64} y={142} width={40} height={52} rx={4} fill={WHITE} {...OUTLINE} />
              <rect x={74} y={137} width={20} height={9} rx={3} fill={FOREST} {...OUTLINE} strokeWidth={2.5} />
              <path d="M71 158 H97 M71 168 H97 M71 178 H89" stroke={FOREST} strokeWidth={3} strokeLinecap="round" />
            </g>
            <Limb d="M76 112 Q56 150 78 166" color={MINT} />
            <Hand x={80} y={166} skin={SKIN_TONE} />
            <Limb d="M124 112 Q150 86 156 44" color={MINT} />
            <OpenHand x={158} y={32} skin={SKIN_TONE} angle={10} />
            <path d="M184 18 Q192 28 186 38 M192 8 Q204 24 194 44" fill="none" stroke={FOREST} strokeWidth={3} strokeLinecap="round" />
          </>
        )}

        {pose === 'search' && (
          <>
            <Head skin={SKIN_TONE} hair="puff" turn={1} tilt={4} expression="open" brows="raised" earrings />
            <Limb d="M76 112 Q52 146 74 170" color={MINT} />
            <Hand x={76} y={172} skin={SKIN_TONE} />
            <Limb d="M124 112 Q148 140 160 128" color={MINT} />
            <path d="M163 122 L175 104" stroke={INK} strokeWidth={9} strokeLinecap="round" />
            <path d="M163 122 L175 104" stroke={FOREST} strokeWidth={4} strokeLinecap="round" />
            <circle cx={186} cy={86} r={22} fill={MINT} fillOpacity={0.55} stroke={INK} strokeWidth={5} />
            <path d="M174 80 Q177 71 186 69" fill="none" stroke={WHITE} strokeWidth={3} strokeLinecap="round" />
            <Hand x={161} y={127} skin={SKIN_TONE} />
          </>
        )}

        {pose === 'clock' && (
          <>
            <Head skin={SKIN_TONE} hair="puff" turn={1} tilt={-6} expression="open" brows="raised" earrings />
            <circle cx={152} cy={12} r={7} fill={LIME} {...OUTLINE} strokeWidth={2.5} />
            <circle cx={182} cy={12} r={7} fill={LIME} {...OUTLINE} strokeWidth={2.5} />
            <circle cx={167} cy={32} r={22} fill={WHITE} {...OUTLINE} />
            <path d="M167 32 V19 M167 32 L177 38" stroke={INK} strokeWidth={3} strokeLinecap="round" />
            <Limb d="M76 112 Q62 150 66 180" color={MINT} />
            <Hand x={66} y={184} skin={SKIN_TONE} />
            <Limb d="M124 112 Q146 100 147 80" color={MINT} />
            <PointingHand x={148} y={74} skin={SKIN_TONE} angle={-58} />
          </>
        )}
      </Lean>
    </CharacterFrame>
  );
}
