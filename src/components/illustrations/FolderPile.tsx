import { FOREST, INK, LIME, MINT, OUTLINE, WHITE } from './palette';

/**
 * A messy pile of paper folders, the "two-hour folder hunt" (landing page,
 * problem section). Decorative: hidden from screen readers.
 */
export function FolderPile({ size = 200, className }: { size?: number; className?: string }) {
  const folder = (x: number, y: number, angle: number, fill: string, key: string) => (
    <g key={key} transform={`rotate(${angle} ${x + 60} ${y + 20})`}>
      <path d={`M${x} ${y + 6} h40 l8 -8 h72 v44 h-120 z`} fill={fill} {...OUTLINE} strokeWidth={3} />
      <path d={`M${x + 10} ${y + 4} h96`} stroke={WHITE} strokeWidth={6} strokeLinecap="round" />
    </g>
  );

  return (
    <svg
      viewBox="0 0 240 220"
      width={size}
      height={(size * 220) / 240}
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {/* Loose sheets */}
      <g transform="rotate(-14 60 60)">
        <rect x={20} y={40} width={56} height={70} rx={3} fill={WHITE} {...OUTLINE} strokeWidth={3} />
        <path d="M30 56 h34 M30 68 h28 M30 80 h32" stroke={INK} strokeWidth={2} strokeLinecap="round" />
      </g>
      <g transform="rotate(18 190 50)">
        <rect x={160} y={20} width={52} height={64} rx={3} fill={WHITE} {...OUTLINE} strokeWidth={3} />
        <path d="M170 36 h30 M170 48 h24 M170 60 h28" stroke={INK} strokeWidth={2} strokeLinecap="round" />
      </g>
      {/* The pile, bottom to top */}
      {folder(30, 160, 2, '#e9c77b', 'f1')}
      {folder(70, 140, -6, MINT, 'f2')}
      {folder(20, 124, 8, LIME, 'f3')}
      {folder(64, 104, -3, '#e9c77b', 'f4')}
      {folder(40, 84, 10, MINT, 'f5')}
      {/* A question mark floating above the pile */}
      <path d="M150 18 q0 -14 14 -14 q14 0 14 12 q0 10 -12 14 v8" fill="none" stroke={FOREST} strokeWidth={5} strokeLinecap="round" />
      <circle cx={166} cy={50} r={4} fill={FOREST} />
    </svg>
  );
}
