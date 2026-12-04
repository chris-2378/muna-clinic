/**
 * Status icons (lucide-react). They always sit next to text, because colour
 * is never the only signal (NFR-6). Decorative: lucide sets aria-hidden.
 */
import { CircleCheck, Info, OctagonAlert, TriangleAlert } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export type StatusVariant = 'success' | 'warning' | 'danger' | 'info';

/** A slightly heavier stroke than lucide's default, for the "solid" brand feel. */
export const ICON_STROKE = 2.25;

export const STATUS_ICONS: Record<StatusVariant, LucideIcon> = {
  success: CircleCheck,
  warning: TriangleAlert,
  danger: OctagonAlert,
  info: Info,
};
