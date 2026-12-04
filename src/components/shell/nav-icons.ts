import {
  BellRing,
  ClipboardList,
  FlaskConical,
  LayoutDashboard,
  ListOrdered,
  NotebookPen,
  Pill,
  Receipt,
  ScrollText,
  UserCog,
  UserPlus,
  UserRound,
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { NavKey } from '@/lib/nav';

/** One lucide icon per menu item (always next to its text label, NFR-6). */
export const NAV_ICONS: Record<NavKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  patients: Users,
  registerPatient: UserPlus,
  queue: ListOrdered,
  lab: FlaskConical,
  pharmacy: Pill,
  drugLibrary: ClipboardList,
  alerts: BellRing,
  downtime: NotebookPen,
  staffAccounts: UserCog,
  accessLog: ScrollText,
  billing: Receipt,
  profile: UserRound,
};

