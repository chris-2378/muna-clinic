/**
 * Public (browser-safe) environment variables.
 *
 * Only NEXT_PUBLIC_* values may live here: Next.js inlines them into the
 * browser bundle at build time, so they must never contain secrets.
 * Server-only secrets live in `env.server.ts`, which cannot be imported
 * from client code.
 *
 * Each variable is referenced literally (process.env.NEXT_PUBLIC_X) because
 * Next.js only inlines literal references.
 */

export type PublicEnv = {
  supabaseUrl: string;
  supabasePublishableKey: string;
};

/**
 * Returns the Supabase connection settings, or null when they are not set
 * (e.g. a fresh clone before `.env.local` is created). Callers must treat
 * null as "not authenticated" so the app fails closed.
 */
export function getPublicEnv(): PublicEnv | null {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabasePublishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabasePublishableKey) {
    return null;
  }
  return { supabaseUrl, supabasePublishableKey };
}

/** Like getPublicEnv, but throws a clear error when configuration is missing. */
export function requirePublicEnv(): PublicEnv {
  const env = getPublicEnv();
  if (!env) {
    throw new Error(
      "Supabase is not configured: set NEXT_PUBLIC_SUPABASE_URL and " +
        "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local (see .env.example).",
    );
  }
  return env;
}
