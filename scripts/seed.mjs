#!/usr/bin/env node
// Seeds the project in .env.local with FAKE data: 7 fake staff accounts (one per role) and
// 10 fake patients (invented names, phones and addresses).
//
//   npm run seed
//
// * Accounts are created through the Auth admin API with app_metadata
//   { role, full_name, created_by }; the database trigger creates each profile
//   and its audit row. The Admin is the one-time bootstrap account if none
//   exists yet.
// * Passwords are random and written ONLY to .seed-credentials.local.json
//   (git-ignored) for private sharing. They are never printed.
// * Patients are registered through create_patient signed in as the test
//   Receptionist (Q29), so Muna IDs, duplicate checks and audit rows are real.
// * Idempotent: existing accounts (by email) and patients (by phone) are skipped.
// * All names, phones and addresses are invented.

import fs from "node:fs";
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { loadAppEnv, scrubber } from "./lib/test-env.mjs";

const env = loadAppEnv();
console.log(`Seeding project ${env.ref} with FAKE data only.`);
const scrub = scrubber(env.publishableKey, env.secretKey);
const CREDS = ".seed-credentials.local.json";
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(env.url, env.secretKey, opts);

const STAFF = [
  { role: "admin", email: "admin@muna.test", full_name: "Test Admin" },
  { role: "receptionist", email: "reception@muna.test", full_name: "Test Receptionist" },
  { role: "nurse", email: "nurse@muna.test", full_name: "Test Nurse" },
  { role: "doctor", email: "doctor@muna.test", full_name: "Test Doctor" },
  { role: "lab_tech", email: "lab@muna.test", full_name: "Test Lab Technician" },
  { role: "pharmacist", email: "pharmacy@muna.test", full_name: "Test Pharmacist" },
  { role: "cashier", email: "cashier@muna.test", full_name: "Test Cashier" },
];

// Invented people. Accents included on purpose (FR-1.4 search: "Ngwa" finds "Ngwà").
const PATIENTS = [
  { full_name: "Ngwà Mirabel", sex: "female", date_of_birth: "1992-03-14", phone: "+237 600 000 101", address: "Test Quarter A", next_of_kin_name: "Ngwà Paul", next_of_kin_phone: "+237 600 000 201" },
  { full_name: "Tabi Emmanuel", sex: "male", date_of_birth: "1985-11-02", phone: "+237 600 000 102", address: "Test Quarter B" },
  { full_name: "Élodie Fomba", sex: "female", date_of_birth: "2001-07-21", phone: "+237 600 000 103", address: "Test Quarter C" },
  { full_name: "Che Bernard", sex: "male", date_of_birth: "1958-01-30", phone: "+237 600 000 104", address: "Test Quarter A", next_of_kin_name: "Che Grace", next_of_kin_phone: "+237 600 000 204" },
  { full_name: "Akwa Precious", sex: "female", date_of_birth: "2022-05-09", phone: "+237 600 000 105", address: "Test Quarter D", next_of_kin_name: "Akwa Joyce", next_of_kin_phone: "+237 600 000 205" },
  { full_name: "Fon Ndikum", sex: "male", date_of_birth: "1974-09-18", phone: "+237 600 000 106", address: "Test Quarter B" },
  { full_name: "Bih Comfort", sex: "female", date_of_birth: "1996-12-25", phone: "+237 600 000 107", address: "Test Quarter E" },
  { full_name: "Nkemngu Désiré", sex: "male", date_of_birth: "1989-04-04", phone: "+237 600 000 108", address: "Test Quarter C" },
  { full_name: "Mbah Béatrice", sex: "female", date_of_birth: "1949-08-15", phone: "+237 600 000 109", address: "Test Quarter A" },
  { full_name: "Ayuk Junior", sex: "male", date_of_birth: "2019-02-11", phone: "+237 600 000 110", address: "Test Quarter D", next_of_kin_name: "Ayuk Rose", next_of_kin_phone: "+237 600 000 210" },
];

const creds = fs.existsSync(CREDS) ? JSON.parse(fs.readFileSync(CREDS, "utf8")) : {};
const saveCreds = () => fs.writeFileSync(CREDS, JSON.stringify(creds, null, 2) + "\n", { mode: 0o600 });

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

// ---------------------------------------------------------------- accounts
const users = await allUsers();
const byEmail = new Map(users.map((u) => [u.email, u]));
let adminId = byEmail.get("admin@muna.test")?.id;

for (const s of STAFF) {
  if (byEmail.has(s.email)) {
    console.log(`skip   ${s.role.padEnd(12)} ${s.email} (exists${creds[s.email] ? "" : ", password not in credentials file"})`);
    continue;
  }
  if (s.role !== "admin" && !adminId) throw new Error("No test admin; cannot create other accounts.");
  const password = crypto.randomBytes(18).toString("base64url");
  const app_metadata = { role: s.role, full_name: s.full_name, ...(s.role === "admin" ? {} : { created_by: adminId }) };
  const { data, error } = await admin.auth.admin.createUser({ email: s.email, password, email_confirm: true, app_metadata });
  if (error) {
    console.error(`FAILED ${s.role.padEnd(12)} ${s.email}: ${scrub(error.message)}`);
    if (s.role === "admin") {
      console.error("An admin may already exist (bootstrap is one-time). Create admin@muna.test from that admin, then re-run.");
      process.exit(1);
    }
    continue;
  }
  creds[s.email] = { role: s.role, password };
  saveCreds();
  if (s.role === "admin") adminId = data.user.id;
  console.log(`created ${s.role.padEnd(11)} ${s.email}`);
}

// ---------------------------------------------------------------- patients
const rec = creds["reception@muna.test"];
if (!rec) {
  console.error("Receptionist password not in the credentials file; cannot seed patients.");
  process.exit(1);
}
const reception = createClient(env.url, env.publishableKey, opts);
{
  const { error } = await reception.auth.signInWithPassword({ email: "reception@muna.test", password: rec.password });
  if (error) { console.error("Receptionist sign-in failed:", scrub(error.message)); process.exit(1); }
}

let created = 0;
for (const p of PATIENTS) {
  const digits = p.phone.replace(/\D/g, "");
  const { data: found, error: searchError } = await reception.rpc("search_patients", { p_query: digits });
  if (searchError) { console.error("search failed:", searchError.code, scrub(searchError.message)); process.exit(1); }
  if ((found ?? []).some((f) => f.phone.replace(/\D/g, "") === digits)) {
    console.log(`skip    patient ${p.full_name} (exists)`);
    continue;
  }
  const { data, error } = await reception.rpc("create_patient", {
    p_full_name: p.full_name, p_sex: p.sex, p_date_of_birth: p.date_of_birth, p_dob_is_estimated: false, p_phone: p.phone,
    p_address: p.address, p_next_of_kin_name: p.next_of_kin_name ?? null, p_next_of_kin_phone: p.next_of_kin_phone ?? null,
  });
  if (error) { console.error(`FAILED  patient ${p.full_name}: ${error.code} ${scrub(error.message)}`); continue; }
  if (data.status !== "created") { console.log(`skip    patient ${p.full_name} (possible duplicate)`); continue; }
  created++;
  console.log(`created patient ${data.muna_id} ${p.full_name}`);
}
await reception.auth.signOut();

console.log(`\nDone. ${created} patient(s) created. Passwords: ${CREDS} (git-ignored; share privately).`);
