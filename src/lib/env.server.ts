import "server-only";

/**
 * Server-only secrets. The `server-only` import makes the build fail if any
 * client component imports this module, so the service-role key can never
 * reach the browser bundle (SRS §4 engineering rules, NFR-2).
 */
export function requireServiceRoleKey(): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is not set. It is only needed for " +
        "server-side admin tasks (e.g. creating staff accounts).",
    );
  }
  return key;
}
