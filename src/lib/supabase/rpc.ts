import 'server-only';

import { createClient } from '@/lib/supabase/server';
import type { Database } from '@/lib/supabase/database.types';

export type DbFunction = keyof Database['public']['Functions'];
export type DbError = { code?: string; details?: string | null; message?: string };

type RpcCaller = {
  rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: DbError | null }>;
};

/**
 * Calls a database function AS THE SIGNED-IN USER (publishable key + session
 * cookie). The function checks the role, applies RLS and writes the audit
 * rows. Arguments may be null (the generated types do not say so).
 */
export async function rpc<T = unknown>(
  fn: DbFunction,
  args?: Record<string, unknown>,
): Promise<{ data: T | null; error: DbError | null }> {
  const supabase = (await createClient()) as unknown as RpcCaller;
  const { data, error } = await supabase.rpc(fn, args);
  if (error) return { data: null, error };
  return { data: data as T, error: null };
}

/** For reads: rows, or an empty list on error (logged without details). */
export async function rpcRows<T>(fn: DbFunction, args?: Record<string, unknown>): Promise<T[]> {
  const { data, error } = await rpc<T[]>(fn, args);
  if (error) {
    if (error.code !== '42501' && error.code !== '28000') console.error(`[db] ${fn} failed:`, error.code ?? 'none');
    return [];
  }
  return data ?? [];
}
