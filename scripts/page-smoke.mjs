#!/usr/bin/env node
// Page smoke test: renders every screen AS EACH FAKE ROLE against a running
// app (npm run build && npm run start, then: node scripts/page-smoke.mjs).
// Sign-in uses the same Supabase SSR cookies as the app; the inactivity
// cookie is signed like src/lib/auth/activity.ts. Never prints secrets.
//
//   BASE_URL defaults to http://localhost:3000

import crypto from "node:crypto";
import fs from "node:fs";
import { createServerClient } from "@supabase/ssr";
import { loadAppEnv, readEnvFile, scrubber } from "./lib/test-env.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const env = loadAppEnv();
const secret = readEnvFile(".env.local").MUNA_SESSION_SECRET;
const scrub = scrubber(env.publishableKey, env.secretKey);
const creds = JSON.parse(fs.readFileSync(".seed-credentials.local.json", "utf8"));

let passed = 0;
let failed = 0;
const check = (name, ok, extra = "") => {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && extra ? ` (${scrub(String(extra)).slice(0, 200)})` : ""}`);
};

function activity(userId) {
  const payload = `${userId}.${Date.now()}`;
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

async function cookieFor(email) {
  const jar = new Map();
  const client = createServerClient(env.url, env.publishableKey, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  const { data, error } = await client.auth.signInWithPassword({ email, password: creds[email].password });
  if (error) throw new Error(`sign-in failed: ${scrub(error.message)}`);
  jar.set("muna_activity", activity(data.user.id));
  jar.set("NEXT_LOCALE", "en");
  return { cookie: [...jar].map(([n, v]) => `${n}=${v}`).join("; "), userId: data.user.id, client };
}

// With Cache Components the shell is sent (200) before the page's access
// check runs, so a refusal arrives in the stream as a redirect digest that the
// browser follows. The translations bundle is also inlined in <script> tags, so
// text is matched only in the rendered HTML (scripts removed).
const SCRIPT_TAG = new RegExp("<script\\b[\\s\\S]*?</script>", "gi");
const CONTROL_TAG = new RegExp("<(a|button)\\b[^>]*>([\\s\\S]*?)</\\1>", "gi");

async function get(path, cookie) {
  const res = await fetch(BASE + path, { headers: cookie ? { cookie } : {}, redirect: "manual" });
  const raw = res.status === 200 ? await res.text() : "";
  const streamedRedirect = raw.match(/NEXT_REDIRECT;(?:replace|push);([^;]+);/)?.[1] ?? "";
  const errorDigest = [...raw.matchAll(/\\"digest\\":\\"([^\\"]+)\\"/g)].map((m) => m[1]).find((d) => !d.startsWith("NEXT_"));
  return {
    status: res.status,
    location: res.headers.get("location") ?? streamedRedirect,
    redirected: (res.status >= 300 && res.status < 400) || Boolean(streamedRedirect),
    errorDigest,
    body: raw.replace(SCRIPT_TAG, ""),
  };
}

const textOf = (html) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
async function expectPage(who, cookie, path, marker) {
  const r = await get(path, cookie);
  const text = textOf(r.body);
  const hasMarker = !marker || text.includes(marker);
  const ok = r.status === 200 && !r.redirected && !r.errorDigest && hasMarker;
  check(`${who} opens ${path}`, ok, `status ${r.status} ${r.location}${r.errorDigest ? ` error digest ${r.errorDigest}` : ""}${hasMarker ? "" : ` missing "${marker}"`}`);
}
async function expectForbidden(who, cookie, path) {
  const r = await get(path, cookie);
  check(`${who} is refused ${path}`, r.redirected && r.location.includes("/forbidden"), `status ${r.status} ${r.location}`);
}

/* Public */
check("landing page is public", (await get("/")).status === 200);
check("login page is public", (await get("/login")).status === 200);
const loginHtml = (await get("/login")).body;
check("login shows Google sign-in", textOf(loginHtml).includes("Sign in with Google"));
// No link or button offers a sign-up (invite-only, FR-9.1).
const controls = [...loginHtml.matchAll(CONTROL_TAG)].map((m) => textOf(m[0]).trim());
check("login has no sign-up", controls.length > 0 && !controls.some((c) => /sign ?up|create an account|register/i.test(c)), controls.join(" | "));
for (const p of ["/dashboard", "/queue", "/lab", "/pharmacy", "/admin/users", "/files/lab/00000000-0000-4000-8000-000000000000"]) {
  const r = await get(p);
  check(`signed-out ${p} goes to login`, r.redirected && r.location.includes("/login"), `status ${r.status}`);
}
const cb = await get("/auth/callback");
check("Google callback without a code goes back to login", cb.location.includes("/login?reason=googleFailed"));

/* Find ids to open (as the roles allowed to read them). */
const doc = await cookieFor("doctor@muna.test");
const rec = await cookieFor("reception@muna.test");
const nurse = await cookieFor("nurse@muna.test");
const lab = await cookieFor("lab@muna.test");
const ph = await cookieFor("pharmacy@muna.test");
const adm = await cookieFor("admin@muna.test");
const cash = await cookieFor("cashier@muna.test");

const patients = (await rec.client.rpc("list_recent_patients", { p_limit: 10 })).data ?? [];
const patient = patients[0];
let visits = [];
for (const p of patients) {
  visits = (await doc.client.rpc("list_patient_visits", { p_patient_id: p.id })).data ?? [];
  if (visits.some((v) => v.status === "done")) break;
}
const doneVisit = visits.find((v) => v.status === "done");
const drug = ((await ph.client.rpc("drug_list", { p_query: "Paracetamol" })).data ?? [])[0];
const session = ((await rec.client.rpc("downtime_list")).data ?? [])[0];

/* Receptionist */
for (const [p, m] of [["/dashboard", "Today"], ["/queue", "Add a patient to the queue"], ["/queue?q=Ng", "Add to queue"], ["/patients", null], ["/patients/new", null], [`/patients/${patient.id}`, "Visit history"], ["/downtime", "Paper catch-up"], ["/downtime/form", "paper form"], ["/profile", "Change password"]]) {
  await expectPage("receptionist", rec.cookie, p, m);
}
if (session) await expectPage("receptionist", rec.cookie, `/downtime/${session.id}`, "forms entered");
for (const p of ["/lab", "/pharmacy", "/admin/users", `/visits/${doneVisit?.id}/consultation`]) await expectForbidden("receptionist", rec.cookie, p);

/* Nurse */
await expectPage("nurse", nurse.cookie, "/queue", "Today's queue");
if (doneVisit) await expectPage("nurse", nurse.cookie, `/visits/${doneVisit.id}/vitals`, "Save vitals");
for (const p of ["/downtime", "/pharmacy/drugs", "/lab"]) await expectForbidden("nurse", nurse.cookie, p);

/* Doctor */
await expectPage("doctor", doc.cookie, "/queue", "Call next patient");
await expectPage("doctor", doc.cookie, "/dashboard", "Ready for the doctor");
if (doneVisit) await expectPage("doctor", doc.cookie, `/visits/${doneVisit.id}/consultation`, "Patient history");
await expectPage("doctor", doc.cookie, `/patients/${patient.id}`, "Visit history");
await expectPage("doctor", doc.cookie, "/downtime", "Paper catch-up");
for (const p of ["/pharmacy", "/lab", "/admin/audit"]) await expectForbidden("doctor", doc.cookie, p);

/* Lab */
await expectPage("lab technician", lab.cookie, "/lab", "Lab worklist");
await expectPage("lab technician", lab.cookie, `/patients/${patient.id}`, null);
for (const p of ["/queue", "/pharmacy", "/patients"]) await expectForbidden("lab technician", lab.cookie, p);

/* Pharmacist */
await expectPage("pharmacist", ph.cookie, "/pharmacy", "Prescriptions to dispense");
await expectPage("pharmacist", ph.cookie, "/pharmacy/drugs", "Drug library");
await expectPage("pharmacist", ph.cookie, `/pharmacy/drugs/${drug.id}`, "Receive stock");
await expectPage("pharmacist", ph.cookie, "/pharmacy/alerts", "Stock alerts");
for (const p of ["/queue", "/lab", "/admin/users"]) await expectForbidden("pharmacist", ph.cookie, p);

/* Admin */
await expectPage("admin", adm.cookie, "/admin/users", "Create an account");
await expectPage("admin", adm.cookie, "/admin/audit", null);
await expectPage("admin", adm.cookie, "/pharmacy/drugs", "Drug library");
await expectPage("admin", adm.cookie, "/pharmacy/alerts", "Stock alerts");
await expectPage("admin", adm.cookie, "/downtime", "Paper catch-up");
check("staff list shows the super admin badge", textOf((await get("/admin/users", adm.cookie)).body).includes("Super admin"));
for (const p of ["/queue", "/pharmacy", "/lab"]) await expectForbidden("admin", adm.cookie, p);

/* Cashier */
await expectPage("cashier", cash.cookie, "/dashboard", null);
for (const p of ["/queue", "/patients", "/pharmacy/drugs", "/downtime"]) await expectForbidden("cashier", cash.cookie, p);

/* French */
const fr = textOf((await get("/queue", nurse.cookie.replace("NEXT_LOCALE=en", "NEXT_LOCALE=fr"))).body);
check("queue renders in French", fr.includes("File d'attente du jour"));

/* Lab file link: role check */
const anyResult = "00000000-0000-4000-8000-000000000000";
const rf = await get(`/files/lab/${anyResult}`, ph.cookie);
check("pharmacist cannot open lab files", rf.redirected && rf.location.includes("/forbidden"), `status ${rf.status}`);
const lf = await get(`/files/lab/${anyResult}`, lab.cookie);
check("unknown lab file is 404 for the lab", lf.status === 404, `status ${lf.status}`);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
