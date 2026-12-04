/**
 * Who sees which menu item and who may open which route.
 * Source: SRS 2.1 (roles), SRS 10 (screens) and decision 15
 * (Lab, Pharmacy and Cashier can open /patients/[id] read-only, but have no
 * Patients menu item).
 *
 * Hiding a menu item is NOT security: RLS and Server Actions enforce access
 * (FR-9.3). canAccessPath() is for the middleware redirect to /forbidden and
 * for page guards.
 */
import { ROUTE_ROLES } from '@/lib/auth/routes';
import type { Role } from './roles';
import { ROLES } from './roles';

/** Keys under "nav" in messages/en.json and fr.json. */
export type NavKey =
  | 'dashboard'
  | 'patients'
  | 'registerPatient'
  | 'queue'
  | 'lab'
  | 'pharmacy'
  | 'drugLibrary'
  | 'alerts'
  | 'downtime'
  | 'staffAccounts'
  | 'accessLog'
  | 'billing'
  | 'profile';

/** "ready" = built and shown in the menu; "planned" = later sprint, hidden for now. */
export type NavStatus = 'ready' | 'planned';

export interface NavItem {
  key: NavKey;
  href: string;
  roles: readonly Role[];
  status: NavStatus;
}

const ALL_ROLES: readonly Role[] = ROLES;

/**
 * Who may open a static screen, from Chris's ROUTE_ROLES (SRS 10), so the menu
 * and his server-side guards can never disagree.
 */
function rolesFor(href: string): readonly Role[] {
  const roles = ROUTE_ROLES[href];
  if (!roles) throw new Error(`No ROUTE_ROLES entry for ${href} (src/lib/auth/routes.ts)`);
  return roles;
}

/** Menu order = order in this list. Flip status to "ready" as each feature ships. */
export const NAV_ITEMS: readonly NavItem[] = [
  { key: 'dashboard', href: '/dashboard', roles: rolesFor('/dashboard'), status: 'ready' },
  { key: 'patients', href: '/patients', roles: rolesFor('/patients'), status: 'ready' },
  { key: 'registerPatient', href: '/patients/new', roles: rolesFor('/patients/new'), status: 'ready' },
  { key: 'queue', href: '/queue', roles: rolesFor('/queue'), status: 'ready' },
  { key: 'lab', href: '/lab', roles: rolesFor('/lab'), status: 'ready' },
  { key: 'pharmacy', href: '/pharmacy', roles: rolesFor('/pharmacy'), status: 'ready' },
  { key: 'drugLibrary', href: '/pharmacy/drugs', roles: rolesFor('/pharmacy/drugs'), status: 'ready' },
  { key: 'alerts', href: '/pharmacy/alerts', roles: rolesFor('/pharmacy/alerts'), status: 'ready' },
  { key: 'downtime', href: '/downtime', roles: rolesFor('/downtime'), status: 'ready' },
  { key: 'staffAccounts', href: '/admin/users', roles: rolesFor('/admin/users'), status: 'ready' },
  { key: 'accessLog', href: '/admin/audit', roles: rolesFor('/admin/audit'), status: 'ready' },
  { key: 'billing', href: '/billing', roles: rolesFor('/billing'), status: 'planned' },
  // Every staff member's own profile (SRS v1.1 addition). Not a ROUTE_ROLES screen: all roles.
  { key: 'profile', href: '/profile', roles: ALL_ROLES, status: 'ready' },
];

/** Menu items for a role. Planned items are hidden unless includePlanned is true. */
export function getMenuForRole(role: Role, options: { includePlanned?: boolean } = {}): NavItem[] {
  return NAV_ITEMS.filter(
    (item) => item.roles.includes(role) && (options.includePlanned === true || item.status === 'ready'),
  );
}

interface RouteRule {
  pattern: RegExp;
  roles: readonly Role[];
}

/** First matching rule wins, so specific patterns come before general ones. */
const ROUTE_RULES: readonly RouteRule[] = [
  { pattern: /^\/dashboard\/?$/, roles: ALL_ROLES },
  { pattern: /^\/forbidden\/?$/, roles: ALL_ROLES },
  { pattern: /^\/profile\/?$/, roles: ALL_ROLES }, // own profile only: the data layer reads the session user
  { pattern: /^\/styleguide\/?$/, roles: ALL_ROLES }, // the page itself 404s in production
  { pattern: /^\/patients\/new\/?$/, roles: ['admin', 'receptionist'] },
  { pattern: /^\/patients\/[^/]+\/edit\/?$/, roles: ['admin', 'receptionist'] },
  { pattern: /^\/patients\/?$/, roles: ['admin', 'receptionist', 'nurse', 'doctor'] },
  { pattern: /^\/patients\/[^/]+\/?$/, roles: ALL_ROLES }, // read-only for lab, pharmacy, cashier
  { pattern: /^\/queue(\/.*)?$/, roles: ['receptionist', 'nurse', 'doctor'] },
  { pattern: /^\/visits\/[^/]+\/vitals\/?$/, roles: ['nurse'] },
  { pattern: /^\/visits\/[^/]+\/consultation\/?$/, roles: ['doctor'] },
  { pattern: /^\/lab(\/.*)?$/, roles: ['lab_tech'] },
  { pattern: /^\/files\/lab\/[^/]+\/?$/, roles: ['lab_tech', 'doctor'] }, // FR-4.7 signed link
  { pattern: /^\/pharmacy\/(drugs|alerts)(\/.*)?$/, roles: ['admin', 'pharmacist'] },
  { pattern: /^\/pharmacy\/?$/, roles: ['pharmacist'] },
  { pattern: /^\/downtime(\/.*)?$/, roles: ['admin', 'receptionist', 'doctor'] },
  { pattern: /^\/admin\/(users|audit)(\/.*)?$/, roles: ['admin'] },
  { pattern: /^\/billing(\/.*)?$/, roles: ['admin', 'cashier'] },
];

/**
 * Whether a logged-in user with this role may open the path.
 * Unknown paths are denied (deny by default). Public paths (/login) are
 * handled by isPublicPath() in src/lib/auth/routes.ts before this is called.
 */
export function canAccessPath(role: Role, pathname: string): boolean {
  const rule = ROUTE_RULES.find((r) => r.pattern.test(pathname));
  return rule !== undefined && rule.roles.includes(role);
}

/** FR-1.6: only Receptionist and Admin edit patient details. */
export function canEditPatient(role: Role): boolean {
  return role === 'admin' || role === 'receptionist';
}

/** Only Receptionist and Admin register patients (SRS 10, /patients/new). */
export function canRegisterPatient(role: Role): boolean {
  return role === 'admin' || role === 'receptionist';
}
