#!/usr/bin/env node
// Runs `next dev` against the SEPARATE TEST project, without touching
// .env.local (which points at the main project). Process environment variables
// take precedence over .env files in Next.js, so the TEST values win.
//
//   node scripts/dev-test.mjs

import { spawn } from "node:child_process";
import { loadTestEnv, readEnvFile } from "./lib/test-env.mjs";

const env = loadTestEnv();
const local = readEnvFile(".env.local");
if (!local.MUNA_SESSION_SECRET) {
  console.error("MUNA_SESSION_SECRET missing from .env.local (see .env.example).");
  process.exit(2);
}

console.log(`Starting next dev against TEST project ref ${env.ref}`);
const child = spawn("npx", ["next", "dev"], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: env.url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: env.publishableKey,
    SUPABASE_SERVICE_ROLE_KEY: env.secretKey,
  },
});
child.on("exit", (code) => process.exit(code ?? 0));
