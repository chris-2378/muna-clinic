import { create } from 'qrcode';

/**
 * The Muna ID as a QR code (FR-1.3), drawn as one SVG path: sharp at any print
 * size, no canvas, no images, works on the server and in the browser.
 * The quiet zone (4 modules of white) is part of the drawing so scanners can read it.
 */
const QUIET_ZONE = 4;

export function QrCode({ value, label, size = 160 }: { value: string; label: string; size?: number }) {
  const { modules } = create(value, { errorCorrectionLevel: 'M' });
  const count = modules.size;
  const total = count + QUIET_ZONE * 2;

  let path = '';
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (modules.get(row, col)) path += `M${col + QUIET_ZONE} ${row + QUIET_ZONE}h1v1h-1z`;
    }
  }

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${total} ${total}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      className="shrink-0 bg-white"
    >
      <rect width={total} height={total} fill="#ffffff" />
      <path d={path} fill="#000000" />
    </svg>
  );
}
