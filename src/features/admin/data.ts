import 'server-only';

/** F9 STAFF ACCOUNTS (Admin only): list, through the role-checked database function. */
import type { Role } from '@/lib/roles';
import { rpcRows } from '@/lib/supabase/rpc';
import { createAdminClient } from '@/lib/supabase/admin';

export interface StaffRow {
  id: string;
  full_name: string;
  role: Role;
  language: string;
  is_active: boolean;
  is_super_admin: boolean;
  created_at: string;
  email: string | null;
  last_sign_in_at: string | null;
}

/**
 * The database decides who may list staff (Admin). Emails and last sign-in
 * come from the auth service with the secret key, only after that check
 * succeeded, and only for the ids the database returned.
 */
export async function listStaff(): Promise<StaffRow[]> {
  const rows = await rpcRows<Omit<StaffRow, 'email' | 'last_sign_in_at'>>('admin_list_staff');
  if (rows.length === 0) return [];
  const emails = new Map<string, { email: string | null; last: string | null }>();
  try {
    const admin = createAdminClient();
    for (let page = 1; page <= 10; page += 1) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
      if (error || !data) break;
      for (const u of data.users) emails.set(u.id, { email: u.email ?? null, last: u.last_sign_in_at ?? null });
      if (data.users.length < 200) break;
    }
  } catch {
    console.error('[admin] could not read staff emails');
  }
  return rows.map((r) => ({ ...r, email: emails.get(r.id)?.email ?? null, last_sign_in_at: emails.get(r.id)?.last ?? null }));
}
