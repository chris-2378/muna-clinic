#!/usr/bin/env node
// One-time creation of the FIRST Admin account (FR-9.1: no public sign-up).
//
//   node --env-file=.env.local scripts/bootstrap-admin.mjs
//
// * Run by the project owner on their own machine. Never imported by the app,
//   never deployed, no web endpoint.
// * Uses NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the env file.
// * The database enforces "one time only": private.handle_new_user() allows an
//   account without created_by only while no admin profile exists, and a unique
//   index allows a single bootstrap audit row (user_id NULL, details.bootstrap).
// * The password is typed hidden and never printed. Share it privately.
// * Record who ran it and when in the project's setup notes: the database
//   cannot know who the operator was.

import readline from "node:readline";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (run with --env-file=.env.local).");
  process.exit(2);
}

function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      rl._writeToOutput = (s) => {
        if (s.includes(question)) rl.output.write(question);
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer.trim());
    });
  });
}

const email = (await ask("Admin email: ")).toLowerCase();
const fullName = await ask("Admin full name: ");
const password = await ask("Password (hidden, min 12 chars): ", { hidden: true });
const confirm = await ask("Repeat password (hidden): ", { hidden: true });

if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { console.error("Invalid email."); process.exit(1); }
if (!fullName) { console.error("Full name is required."); process.exit(1); }
if (password.length < 12) { console.error("Password must be at least 12 characters."); process.exit(1); }
if (password !== confirm) { console.error("Passwords do not match."); process.exit(1); }

const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { data, error } = await supabase.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  app_metadata: { role: "admin", full_name: fullName },
});

if (error) {
  console.error("Bootstrap refused:", error.message);
  console.error("If an Admin already exists, create further accounts from the Admin screen instead.");
  process.exit(1);
}
console.log(`Admin created. User id: ${data.user.id}`);
