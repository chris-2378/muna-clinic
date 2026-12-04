#!/usr/bin/env node
// Creates THE super admin (one per project): an Admin whose role and active
// status can never be changed by anyone, with every admin feature.
//
//   npm run super-admin -- <email> "<Full name>"
//
// * The email is given on the command line, never written in the repository.
// * The account is created through the Auth admin API; the database trigger
//   (private.handle_new_user) creates the profile, refuses a second super
//   admin and writes the audit row. created_by is an existing active Admin
//   (or none, if this is the very first account).
// * A random temporary password is written ONLY to .seed-credentials.local.json
//   (git-ignored). It is never printed. The owner can also sign in with Google
//   using the same email once Google sign-in is configured.
// * Idempotent: if the email already exists, nothing is changed.

import fs from "node:fs";
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { loadAppEnv, scrubber } from "./lib/test-env.mjs";

const [, , rawEmail, ...nameParts] = process.argv;
const email = (rawEmail ?? "").trim().toLowerCase();
const fullName = nameParts.join(" ").trim() || "Super Admin";
if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
  console.error('Usage: npm run super-admin -- <email> "<Full name>"');
  process.exit(1);
}

const env = loadAppEnv();
const scrub = scrubber(env.publishableKey, env.secretKey);
const CREDS = ".seed-credentials.local.json";
const admin = createClient(env.url, env.secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

async function allUsers() {
  const out = [];
  for (let page = 1; page < 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(scrub(error.message));
    out.push(...data.users);
    if (data.users.length < 200) break;
  }
  return out;
}

const users = await allUsers();
if (users.some((u) => (u.email ?? "").toLowerCase() === email)) {
  console.log("An account with this email already exists: nothing changed.");
  process.exit(0);
}

// API roles (the secret key included) cannot read the tables: the database
// trigger enforces "one super admin" and "created_by must be an active
// Admin". Here we only pick the oldest account provisioned as an Admin.
const creator = users
  .filter((u) => u.app_metadata?.role === "admin")
  .sort((x, y) => String(x.created_at).localeCompare(String(y.created_at)))[0];

const password = crypto.randomBytes(18).toString("base64url");
const app_metadata = { role: "admin", full_name: fullName, super_admin: true, ...(creator ? { created_by: creator.id } : {}) };
const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, app_metadata });
if (error || !data.user) {
  console.error("Could not create the super admin:", scrub(error?.message ?? "unknown error"));
  process.exit(1);
}

// Check as the new user (RLS: a user reads only their own profile row).
const self = createClient(env.url, env.publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
const { error: signInError } = await self.auth.signInWithPassword({ email, password });
const { data: profile } = signInError
  ? { data: null }
  : await self.from("profiles").select("role, is_super_admin, is_active").eq("id", data.user.id).maybeSingle();
if (!profile?.is_super_admin || profile.role !== "admin" || !profile.is_active) {
  console.error("The account was created but could not be verified as the super admin. Check the migrations.");
  process.exit(1);
}

const creds = fs.existsSync(CREDS) ? JSON.parse(fs.readFileSync(CREDS, "utf8")) : {};
creds["super-admin"] = { email, password, note: "Temporary: change it on the profile page after the first sign-in." };
fs.writeFileSync(CREDS, JSON.stringify(creds, null, 2) + "\n", { mode: 0o600 });
console.log("Super admin created. Temporary password saved to .seed-credentials.local.json (not printed).");
