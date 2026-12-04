#!/usr/bin/env node
// Runs SQL against the database in .env.local (SUPABASE_DB_URL), via the
// Supabase CLI. READ-ONLY by default; pass --write to allow changes.
// Output is scrubbed of the connection string and keys.
//
//   npm run sql -- "select now()"
//   npm run sql -- -f path/to/query.sql
//   npm run sql -- --write "insert ..."          (changes data: be sure)
//
// For schema changes prefer migrations (supabase/migrations) so the change is
// recorded and reviewable.

import fs from "node:fs";
import { spawnSync } from "node:child_process";

const env = {};
for (const l of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
  const m = l.match(/^([A-Za-z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}
const url = env.SUPABASE_DB_URL;
if (!url) {
  console.error("SUPABASE_DB_URL is not set in .env.local (run scripts/set-env-db.ps1).");
  process.exit(2);
}

const args = process.argv.slice(2);
const write = args.includes("--write");
const rest = args.filter((a) => a !== "--write");
let sqlArgs;
if (rest[0] === "-f" && rest[1]) sqlArgs = ["--file", rest[1]];
else if (rest.length) sqlArgs = [rest.join(" ")];
else {
  console.error('Usage: npm run sql -- "select ..."  |  npm run sql -- -f file.sql  [--write]');
  process.exit(2);
}

const secrets = [url, env.SUPABASE_SERVICE_ROLE_KEY, env.MUNA_SESSION_SECRET];
try {
  const p = new URL(url).password;
  secrets.push(p, decodeURIComponent(p));
} catch {}
const scrub = (t) => {
  let s = String(t ?? "");
  for (const v of secrets) if (v && v.length > 3) s = s.split(v).join("<hidden>");
  return s.replace(/postgres(ql)?:\/\/\S+/g, "<db-url>");
};

const r = spawnSync(
  process.execPath,
  ["node_modules/supabase/dist/supabase.js", "db", "query", ...(write ? [] : ["--read-only"]), `--remote=${url}`, ...sqlArgs],
  { encoding: "utf8", env: { ...process.env, SUPABASE_YES: write ? "1" : "" }, maxBuffer: 64 * 1024 * 1024 },
);
process.stdout.write(scrub(r.stdout));
process.stderr.write(scrub(r.stderr));
process.exit(r.status ?? 1);
