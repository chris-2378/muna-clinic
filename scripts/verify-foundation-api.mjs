#!/usr/bin/env node
// Muna Clinic · migration 1 API security checks (TEST PROJECT ONLY).
//
// Exercises the real Supabase API (Auth + PostgREST) the way a browser or a
// server would, after migration 1 has been applied to a separate test project.
//
//   node scripts/verify-foundation-api.mjs
//
// Reads .env.test.local (git-ignored):
//   MUNA_TEST_SUPABASE_URL, MUNA_TEST_PUBLISHABLE_KEY, MUNA_TEST_SECRET_KEY
// Refuses to run if the URL equals the main project's NEXT_PUBLIC_SUPABASE_URL
// in .env.local. Never prints keys, tokens or passwords.
//
// Side effects on the TEST project (by design, accounts cannot be deleted):
// creates fake @muna.test staff accounts with random passwords that are
// discarded; the first run on an empty project performs the one-time bootstrap.

import fs from "node:fs";
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";

function readEnvFile(path) {
  if (!fs.existsSync(path)) return {};
  const out = {};
  for (const line of fs.readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

const test = readEnvFile(".env.test.local");
const main = readEnvFile(".env.local");
const URL_ = test.MUNA_TEST_SUPABASE_URL;
const PUB = test.MUNA_TEST_PUBLISHABLE_KEY;
const SECRET = test.MUNA_TEST_SECRET_KEY;

if (!URL_ || !PUB || !SECRET) {
  console.error("Missing MUNA_TEST_SUPABASE_URL / MUNA_TEST_PUBLISHABLE_KEY / MUNA_TEST_SECRET_KEY in .env.test.local");
  process.exit(2);
}
const norm = (u) => (u || "").trim().replace(/\/+$/, "").toLowerCase();
if (norm(URL_) === norm(main.NEXT_PUBLIC_SUPABASE_URL)) {
  console.error("REFUSING: the test URL is the main Muna Clinic project. Use a separate test project.");
  process.exit(2);
}

const secrets = [PUB, SECRET];
const scrub = (s) => {
  let t = String(s ?? "");
  for (const v of secrets) if (v) t = t.split(v).join("<key>");
  return t.replace(/eyJ[\w-]+\.[\w-]+\.[\w-]*/g, "<jwt>");
};

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const anon = createClient(URL_, PUB, opts);
const service = createClient(URL_, SECRET, opts);
const run = crypto.randomBytes(3).toString("hex");
const startedAt = new Date(Date.now() - 60_000).toISOString();
const results = [];
const rec = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + scrub(detail) : ""}`);
};
const pw = () => crypto.randomBytes(24).toString("base64url");
const errText = (e) => (e ? `${e.code ?? e.status ?? ""}:${e.message ?? ""}` : "no error");
const denied = (e) => !!e && (e.code === "42501" || /permission denied/i.test(e.message ?? ""));

async function findUserByEmail(email) {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await service.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email === email);
    if (hit) return hit;
    if (data.users.length < 200) return null;
  }
  return null;
}
async function listAllUsers() {
  const all = [];
  for (let page = 1; page < 50; page++) {
    const { data, error } = await service.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    all.push(...data.users);
    if (data.users.length < 200) break;
  }
  return all;
}
async function createStaff(label, appMeta, userMeta = {}) {
  const email = `api-${label}-${run}@muna.test`;
  const password = pw();
  const { data, error } = await service.auth.admin.createUser({
    email, password, email_confirm: true, app_metadata: appMeta, user_metadata: userMeta,
  });
  return { email, password, user: data?.user ?? null, error };
}
async function signIn(email, password) {
  const c = createClient(URL_, PUB, opts);
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`sign-in failed for ${email}: ${error.message}`);
  return c;
}

// ---------------------------------------------------------------- A. anon / service
{
  const p = await anon.from("profiles").select("id");
  const a = await anon.from("audit_logs").select("id");
  const f = await anon.rpc("set_my_language", { p_language: "fr" });
  rec("A1 anon key: profiles, audit_logs and set_my_language are denied",
    denied(p.error) && denied(a.error) && !!f.error, [errText(p.error), errText(a.error), errText(f.error)].join(" | "));

  const sp = await service.from("profiles").select("id");
  const sa = await service.from("audit_logs").select("id");
  const sf = await service.rpc("admin_list_audit_logs", {});
  rec("A2 secret key: profiles, audit_logs and admin_list_audit_logs are denied (no RLS bypass path)",
    denied(sp.error) && denied(sa.error) && denied(sf.error), [errText(sp.error), errText(sa.error), errText(sf.error)].join(" | "));
}

// ---------------------------------------------------------------- B. bootstrap
let bootstrapAdmin = (await listAllUsers()).find((u) => u.app_metadata?.role === "admin" && !u.app_metadata?.created_by);
if (!bootstrapAdmin) {
  const b = await createStaff("bootstrap-admin", { role: "admin", full_name: "Test Bootstrap Admin" });
  rec("B1 first-Admin bootstrap succeeds on an empty project", !b.error && !!b.user, errText(b.error));
  bootstrapAdmin = b.user;
} else {
  rec("B1 bootstrap admin already exists (earlier run)", true);
}
if (!bootstrapAdmin) { console.error("Cannot continue without an admin."); process.exit(1); }
{
  const b2 = await createStaff("second-bootstrap", { role: "admin", full_name: "Second Bootstrap" });
  const exists = await findUserByEmail(b2.email);
  rec("B2 a second bootstrap is refused and leaves no account", !!b2.error && !exists, errText(b2.error));
}

// ---------------------------------------------------------------- C. provisioning
const admin = await createStaff("admin", { role: "admin", full_name: "Test Admin " + run, created_by: bootstrapAdmin.id });
rec("C1 admin-created account (created_by = active admin) succeeds", !admin.error && !!admin.user, errText(admin.error));
if (admin.error) { console.error("Cannot continue."); process.exit(1); }

const recep = await createStaff("reception",
  { role: "receptionist", full_name: "Test Reception " + run, created_by: admin.user.id },
  { role: "admin" });
rec("C2 receptionist account succeeds", !recep.error && !!recep.user, errText(recep.error));

const norole = await createStaff("norole", { full_name: "No Role" });
rec("C3 account without app_metadata.role is created (no profile, no access)", !norole.error, errText(norole.error));

for (const [label, meta, name] of [
  ["badrole", { role: "superuser", full_name: "X", created_by: admin.user.id }, "C4 invalid role is refused, no account left"],
  ["nonadmin", { role: "nurse", full_name: "X", created_by: recep.user?.id }, "C5 non-admin creator is refused, no account left"],
  ["noname", { role: "nurse", full_name: "  ", created_by: admin.user.id }, "C6 blank full_name is refused, no account left"],
]) {
  const r = await createStaff(label, meta);
  const left = await findUserByEmail(r.email);
  rec(name, !!r.error && !left, errText(r.error));
}

// ---------------------------------------------------------------- D. signed-in behaviour
const rc = await signIn(recep.email, recep.password);
{
  const own = await rc.from("profiles").select("id, role, language");
  rec("D1 receptionist sees exactly own profile; role from app_metadata (user_metadata ignored)",
    !own.error && own.data.length === 1 && own.data[0].id === recep.user.id && own.data[0].role === "receptionist",
    errText(own.error) + ` rows=${own.data?.length} role=${own.data?.[0]?.role}`);

  const upd = await rc.from("profiles").update({ role: "admin" }).eq("id", recep.user.id).select();
  rec("D2 receptionist cannot change own role", denied(upd.error), errText(upd.error));

  const ins = await rc.from("audit_logs").insert({ user_id: recep.user.id, action: "view", entity: "patient" });
  rec("D3 receptionist cannot insert into audit_logs", denied(ins.error), errText(ins.error));

  const sel = await rc.from("audit_logs").select("id");
  rec("D4 receptionist cannot read audit_logs", denied(sel.error), errText(sel.error));

  const lst = await rc.rpc("admin_list_audit_logs", {});
  rec("D5 receptionist: admin_list_audit_logs -> FORBIDDEN", lst.error?.message === "FORBIDDEN", errText(lst.error));

  const l1 = await rc.rpc("set_my_language", { p_language: "fr" });
  const l2 = await rc.rpc("set_my_language", { p_language: "fr" });
  const l3 = await rc.rpc("set_my_language", { p_language: "de" });
  rec("D6 set_my_language works, rejects unsupported values",
    !l1.error && !l2.error && l3.error?.message === "VALIDATION", [errText(l1.error), errText(l2.error), errText(l3.error)].join(" | "));
}
{
  const nc = await signIn(norole.email, norole.password);
  const own = await nc.from("profiles").select("id");
  const lang = await nc.rpc("set_my_language", { p_language: "fr" });
  rec("D7 user without a profile: no profile row, functions -> UNAUTHENTICATED",
    !own.error && own.data.length === 0 && lang.error?.message === "UNAUTHENTICATED", errText(lang.error));
}

// ---------------------------------------------------------------- E. admin view of the log
{
  const ac = await signIn(admin.email, admin.password);
  const own = await ac.from("profiles").select("id");
  rec("E1 admin also sees only own profile (Q19)", !own.error && own.data.length === 1, errText(own.error));

  const { data, error } = await ac.rpc("admin_list_audit_logs", { p_from: startedAt, p_limit: 500 });
  const forRecep = (data ?? []).filter((r) => r.entity === "profile" && r.entity_id === recep.user.id);
  const creates = forRecep.filter((r) => r.action === "create");
  const updates = forRecep.filter((r) => r.action === "update");
  rec("E2 exactly one 'create' audit row for the receptionist, actor = creating admin, with staff name",
    !error && creates.length === 1 && creates[0].user_id === admin.user.id && !!creates[0].user_full_name,
    errText(error) + ` creates=${creates.length}`);
  rec("E3 exactly one 'update' audit row for the language change (repeat call added none)",
    updates.length === 1 && JSON.stringify(updates[0].details?.changed_fields) === '["language"]', `updates=${updates.length}`);
  const failedLeft = (data ?? []).filter((r) => r.entity === "profile" && r.user_id === null && r.details?.bootstrap !== true);
  rec("E4 no actor-less audit rows other than the bootstrap row", failedLeft.length === 0, `found=${failedLeft.length}`);
}

// ---------------------------------------------------------------- F. token tampering
{
  const { data: s } = await rc.auth.getSession();
  const tok = s.session?.access_token ?? "";
  const [h, p, sig] = tok.split(".");
  const payload = JSON.parse(Buffer.from(p, "base64url").toString());
  const tampered = `${h}.${Buffer.from(JSON.stringify({ ...payload, role: "muna_definer" })).toString("base64url")}.${sig}`;
  const r1 = await fetch(`${URL_}/rest/v1/rpc/admin_list_audit_logs`, {
    method: "POST", headers: { apikey: PUB, Authorization: `Bearer ${tampered}`, "Content-Type": "application/json" }, body: "{}",
  });
  const fh = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const fp = Buffer.from(JSON.stringify({ role: "service_role", exp: Math.floor(Date.now() / 1000) + 600 })).toString("base64url");
  const fs_ = crypto.createHmac("sha256", crypto.randomBytes(32)).update(`${fh}.${fp}`).digest("base64url");
  const r2 = await fetch(`${URL_}/rest/v1/profiles?select=id`, {
    headers: { apikey: PUB, Authorization: `Bearer ${fh}.${fp}.${fs_}` },
  });
  rec("F1 tampered token (role=muna_definer) and forged service_role token are rejected",
    r1.status === 401 && r2.status === 401, `tampered=${r1.status} forged=${r2.status}`);
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n== ${results.length - failed} pass / ${failed} fail ==`);
process.exit(failed ? 1 : 0);
