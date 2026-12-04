import Image from 'next/image';
import { cn } from '@/lib/cn';

/** "Nfor Paul" -> "NP". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.charAt(0) ?? '';
  const last = parts.length > 1 ? (parts.at(-1)?.charAt(0) ?? '') : '';
  return `${first}${last}`.toUpperCase();
}

/**
 * Staff photo, or initials on a mint circle when there is none. Decorative by
 * default (the name is always written next to it); pass `alt` when it stands alone.
 */
export function Avatar({
  name,
  photo,
  size = 44,
  alt,
  className,
}: {
  name: string;
  photo: string | null;
  size?: number;
  alt?: string;
  className?: string;
}) {
  const style = { width: size, height: size };
  if (photo) {
    return (
      <Image
        src={photo}
        alt={alt ?? ''}
        width={size}
        height={size}
        unoptimized
        className={cn('shrink-0 rounded-full object-cover ring-2 ring-white', className)}
        style={style}
      />
    );
  }
  return (
    <span
      role={alt ? 'img' : undefined}
      aria-label={alt}
      aria-hidden={alt ? undefined : true}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-mint font-display font-extrabold text-forest ring-2 ring-white',
        className,
      )}
      style={{ ...style, fontSize: Math.round(size * 0.38) }}
    >
      {initials(name)}
    </span>
  );
}
