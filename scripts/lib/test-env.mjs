// Loads the SEPARATE TEST project settings from .env.test.local and refuses to
// continue if they point at the main project (.env.local). Never prints values.
import fs from "node:fs";

export function readEnvFile(path) {
  if (!fs.existsSync(path)) return {};
  const out = {};
  for (const line of fs.readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

const norm = (u) => (u || "").trim().replace(/\/+$/, "").toLowerCase();

export function loadTestEnv({ requireDbUrl = false } = {}) {
  const test = readEnvFile(".env.test.local");
  const main = readEnvFile(".env.local");
  const env = {
    url: test.MUNA_TEST_SUPABASE_URL,
    publishableKey: test.MUNA_TEST_PUBLISHABLE_KEY,
    secretKey: test.MUNA_TEST_SECRET_KEY,
    dbUrl: test.MUNA_TEST_DB_URL,
  };
  const missing = ["url", "publishableKey", "secretKey", ...(requireDbUrl ? ["dbUrl"] : [])].filter((k) => !env[k]);
  if (missing.length) {
    console.error(`.env.test.local is missing: ${missing.join(", ")}`);
    process.exit(2);
  }
  if (norm(env.url) === norm(main.NEXT_PUBLIC_SUPABASE_URL)) {
    console.error("REFUSING: the test URL is the main Muna Clinic project.");
    process.exit(2);
  }
  const ref = env.url.match(/^https:\/\/([a-z0-9-]+)\.supabase\.co/i)?.[1];
  const mainRef = main.NEXT_PUBLIC_SUPABASE_URL?.match(/^https:\/\/([a-z0-9-]+)\.supabase\.co/i)?.[1];
  if (env.dbUrl && mainRef && env.dbUrl.includes(mainRef)) {
    console.error("REFUSING: the test database URL points at the main project.");
    process.exit(2);
  }
  return { ...env, ref };
}

/** Replaces known secret values in text before it is printed. */
export function scrubber(...secrets) {
  return (text) => {
    let t = String(text ?? "");
    for (const s of secrets) if (s) t = t.split(s).join("<redacted>");
    return t.replace(/eyJ[\w-]+\.[\w-]+\.[\w-]*/g, "<jwt>").replace(/postgres(ql)?:\/\/[^\s]+/g, "<db-url>");
  };
}

/** The project the app uses (.env.local): URL, publishable key, secret key. */
export function loadAppEnv() {
  const e = readEnvFile(".env.local");
  const env = {
    url: e.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey: e.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    secretKey: e.SUPABASE_SERVICE_ROLE_KEY,
  };
  const missing = Object.entries(env).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) {
    console.error(`.env.local is missing: ${missing.join(", ")} (secret key: run scripts/set-env-db.ps1)`);
    process.exit(2);
  }
  return { ...env, ref: env.url.match(/^https:\/\/([a-z0-9-]+)\.supabase\.co/i)?.[1] };
}
