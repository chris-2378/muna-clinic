import type { Role } from "@/lib/auth/roles";
import { ROUTE_ROLES } from "@/lib/auth/routes";
import type { MessageKey } from "@/lib/i18n/messages";

/**
 * Menu entries per role (FR-9.2: menus show only what the role allows),
 * derived from ROUTE_ROLES so the menu and the page guards cannot drift.
 * Only screens that exist are listed; add an entry when its page is built.
 */
const MENU: { href: keyof typeof ROUTE_ROLES; label: MessageKey }[] = [
  { href: "/dashboard", label: "nav.dashboard" },
  { href: "/patients", label: "nav.patients" },
  { href: "/patients/new", label: "nav.registerPatient" },
  { href: "/admin/audit", label: "nav.accessLog" },
];

export function menuFor(role: Role) {
  return MENU.filter((m) => ROUTE_ROLES[m.href]?.includes(role));
}
