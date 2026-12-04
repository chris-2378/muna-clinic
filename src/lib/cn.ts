/**
 * Joins class names, skipping falsy values: cn('a', isOn && 'b') -> 'a b'.
 * It does not resolve conflicting Tailwind classes, so components put
 * caller-provided `className` last and avoid overlapping defaults.
 */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}
