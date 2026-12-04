/**
 * The 7 roles. Chris's src/lib/auth/roles.ts is the single definition (it will
 * be derived from the database enum once the generated types exist); this file
 * only re-exports it so front-end imports stay short.
 */
export { ROLES, isRole } from '@/lib/auth/roles';
export type { Role } from '@/lib/auth/roles';
