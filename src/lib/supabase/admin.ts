import "server-only";

import { createClient } from "@supabase/supabase-js";
import { requirePublicEnv } from "@/lib/env";
import { requireServiceRoleKey } from "@/lib/env.server";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Service-role Supabase client. BYPASSES RLS.
 *
 * Server-only (enforced by `server-only`). Use it only for tasks the SRS
 * reserves for the Admin and that Supabase cannot do with a user session,
 * such as creating or deactivating staff accounts (FR-9.1, FR-9.7), and only
 * after the calling Server Action has verified the caller is an active Admin.
 *
 * Never use it for ordinary patient reads/writes: those must run as the user
 * so that RLS and audit logging apply.
 */
export function createAdminClient() {
  const { supabaseUrl } = requirePublicEnv();
  return createClient<Database>(supabaseUrl, requireServiceRoleKey(), {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
