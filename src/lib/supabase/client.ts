import { createBrowserClient } from "@supabase/ssr";
import { requirePublicEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Supabase client for Client Components.
 *
 * Uses only the publishable key; every query is subject to RLS as the
 * signed-in user. Writes should go through Server Actions (SRS §4), so use
 * this mainly for reads that need the browser (e.g. Realtime for the queue).

 */
export function createClient() {
  const { supabaseUrl, supabasePublishableKey } = requirePublicEnv();
  return createBrowserClient<Database>(supabaseUrl, supabasePublishableKey);
}
