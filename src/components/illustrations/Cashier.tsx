'use client';

import { CharacterFrame } from './CharacterFrame';
import type { CharacterProps } from './CharacterFrame';
import { FOREST, INK, LIME, MINT, OUTLINE, SKIN, WHITE } from './palette';
import { Fold, Hand, Head, Lean, Legs, Limb, Neck, Torso, useIllustration } from './parts';

const SKIN_TONE = SKIN.umber;

/** Calculator keys: a 3 × 3 grid. */
const KEYS = [0, 1, 2].flatMap((row) => [0, 1, 2].map((col) => ({ x: 61 + col * 9, y: 148 + row * 8 })));

/** Cashier: calculator in one hand, a long receipt curling down from the other. */
export function Cashier(frame: CharacterProps) {
  return (
    <CharacterFrame {...frame}>
      <CashierDrawing />
    </CharacterFrame>
  );
}

function CashierDrawing() {
  const { ids } = useIllustration();
  return (
    <>
      <Legs pose="stand" color={FOREST} />

      <Lean angle={2}>
        <Neck skin={SKIN_TONE} />
        <Torso fill={LIME} shape={{ bottom: 196 }} />
        <Fold d="M86 102 L100 116 L114 102" />
        <Fold d="M82 172 Q88 182 84 192" color={FOREST} />
        <Fold d="M118 172 Q112 182 116 192" color={FOREST} />

        <Head
          skin={SKIN_TONE}
          hair="wrap"
          wrapFill={`url(#${ids.dots})`}
          turn={-1}
          tilt={6}
          expression="smile"
          brows="raised"
          earrings
        />

        {/* Calculator */}
        <rect x={54} y={124} width={36} height={50} rx={6} fill={INK} {...OUTLINE} />
        <rect x={59} y={130} width={26} height={11} rx={2} fill={MINT} />
        {KEYS.map((key, index) => (
          <rect key={index} x={key.x} y={key.y} width={6} height={5} rx={1.5} fill={index === 8 ? LIME : WHITE} />
        ))}
        <Limb d="M76 112 Q52 150 70 170" color={LIME} />
        <Hand x={72} y={172} skin={SKIN_TONE} />

        {/* Receipt curling down */}
        <path
          d="M148 128 H170 Q175 170 168 196 Q162 220 176 242 L168 238 L162 244 L156 238 L150 243 Q138 220 146 196 Q153 170 148 128 Z"
          fill={WHITE}
          {...OUTLINE}
        />
        <path d="M154 148 h12 M153 158 h14 M152 168 h10 M150 184 h14" stroke={FOREST} strokeWidth={2.5} strokeLinecap="round" />
        <Limb d="M124 112 Q148 138 156 130" color={LIME} />
        <Hand x={159} y={128} skin={SKIN_TONE} />
      </Lean>
    </>
  );
}
