import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { requirePublicEnv } from "@/lib/env";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 *
 * Acts as the signed-in user (publishable key + the user's session cookie),
 * so RLS applies. Create a new client per request; never share one.
 *
 * TODO(feat/f9-db-schema): pass the generated `Database` type.
 */
export async function createClient() {
  const { supabaseUrl, supabasePublishableKey } = requirePublicEnv();
  const cookieStore = await cookies();

  return createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Server Components cannot set cookies. This is safe to ignore
          // because the proxy (src/proxy.ts) refreshes the session cookie
          // on every request.
        }
      },
    },
  });
}
