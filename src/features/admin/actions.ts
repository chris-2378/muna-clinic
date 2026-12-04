'use server';

/**
 * F9 STAFF ACCOUNTS (FR-9.1, FR-9.2, FR-9.7). No public sign-up: only an
 * Admin creates accounts.
 *
 *   create:  the server checks the session role is Admin, then creates the
 *            auth user with the secret key. The database trigger
 *            (private.handle_new_user) refuses unless created_by is an
 *            ACTIVE Admin, creates the profile and audits it. The temporary
 *            password is shown once to the Admin and never stored or logged.
 *   edit:    public.admin_update_staff (role-checked, audited, protects the
 *            super admin, yourself and the last active Admin).
 *   reset:   public.admin_authorize_password_reset (role-checked, audited)
 *            must succeed BEFORE the secret key sets the new password.
 */
import { randomInt } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { getCurrentUser } from '@/features/auth/session';
import { formError, fromDb, text, uuid } from '@/lib/actions/form-state';
import type { FormState } from '@/lib/actions/form-state';
import { ROLES } from '@/lib/roles';
import type { Role } from '@/lib/roles';
import { createAdminClient } from '@/lib/supabase/admin';
import { rpc } from '@/lib/supabase/rpc';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const NAME_RE = /^[\p{L}][\p{L}\s'’.-]*$/u;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

/** 14 characters from an unambiguous alphabet: about 80 bits. */
function temporaryPassword(): string {
  let out = '';
  for (let i = 0; i < 14; i += 1) out += ALPHABET[randomInt(ALPHABET.length)];
  return out;
}

async function loginUrl(): Promise<string> {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}/login`;
}

const isRole = (v: string): v is Role => (ROLES as readonly string[]).includes(v);

export async function createStaffAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return formError('unauthenticated');
  if (user.role !== 'admin') return formError('forbidden');

  const fullName = text(fd, 'full_name').replace(/\s+/g, ' ');
  const email = text(fd, 'email').toLowerCase();
  const role = text(fd, 'role');
  if (fullName.length < 2 || fullName.length > 120 || !NAME_RE.test(fullName)) return formError('full_name');
  if (email.length > 254 || !EMAIL_RE.test(email)) return formError('email');
  if (!isRole(role)) return formError('role');

  const password = temporaryPassword();
  const { data, error } = await createAdminClient().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role, full_name: fullName, created_by: user.id },
  });
  if (error || !data.user) {
    const message = (error?.message ?? '').toLowerCase();
    if (error?.status === 422 || message.includes('already')) return formError('emailTaken');
    console.error('[admin] create user failed:', error?.status ?? 'none');
    return formError('unknown');
  }
  revalidatePath('/admin/users');
  return {
    status: 'ok',
    key: 'staff.created',
    values: { name: fullName },
    data: { email, password, login_url: await loginUrl() },
  };
}

export async function updateStaffAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return formError('unauthenticated');
  const id = uuid(fd, 'user_id');
  const fullName = text(fd, 'full_name').replace(/\s+/g, ' ');
  const role = text(fd, 'role');
  const active = fd.get('is_active') === 'on';
  if (!id) return formError('validation');
  if (fullName.length < 2 || fullName.length > 120 || !NAME_RE.test(fullName)) return formError('full_name');
  if (!isRole(role)) return formError('role');
  const { error } = await rpc('admin_update_staff', {
    p_user_id: id,
    p_full_name: fullName,
    p_role: role,
    p_is_active: active,
  });
  if (error) return fromDb(error);
  revalidatePath('/admin/users');
  return { status: 'ok', key: 'staff.updated' };
}

export async function resetPasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return formError('unauthenticated');
  if (user.role !== 'admin') return formError('forbidden');
  const id = uuid(fd, 'user_id');
  if (!id) return formError('validation');

  const { error: denied } = await rpc('admin_authorize_password_reset', { p_user_id: id });
  if (denied) return fromDb(denied);

  const password = temporaryPassword();
  const { error } = await createAdminClient().auth.admin.updateUserById(id, { password });
  if (error) {
    console.error('[admin] password reset failed:', error.status ?? 'none');
    return formError('unknown');
  }
  return {
    status: 'ok',
    key: 'staff.passwordReset',
    data: { password, login_url: await loginUrl() },
  };
}
