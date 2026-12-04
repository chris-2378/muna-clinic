#!/usr/bin/env node
// End-to-end MVP test against the project in .env.local, with the FAKE seeded
// accounts and patients only (npm run seed first). Each step runs AS THE ROLE
// (publishable key + that user's session), exactly like the app:
//
//   reception adds to queue -> nurse vitals -> doctor calls next, writes the
//   note, requests lab, prescribes -> lab sample/result/correction -> doctor
//   notified + reviews -> pharmacy receives stock, dispenses (FEFO) -> alerts
//   -> paper catch-up -> admin staff rules -> RLS/role negatives -> audit rows.
//
//   npm run test:mvp
//
// Never prints keys or passwords. Leaves fake test rows behind (visits,
// stock), like real use; every visit it opens is closed again.

import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { loadAppEnv, scrubber } from "./lib/test-env.mjs";

const env = loadAppEnv();
const scrub = scrubber(env.publishableKey, env.secretKey);
const creds = JSON.parse(fs.readFileSync(".seed-credentials.local.json", "utf8"));
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

let passed = 0;
let failed = 0;
function check(name, ok, extra = "") {
  if (ok) {
    passed++;
    console.log(`PASS  ${name}`);
  } else {
    failed++;
    console.log(`FAIL  ${name}${extra ? ` (${scrub(String(extra))})` : ""}`);
  }
}
const code = (r) => r.error?.code ?? null;
const detail = (r) => r.error?.details ?? null;

async function as(email) {
  const c = createClient(env.url, env.publishableKey, opts);
  const { error } = await c.auth.signInWithPassword({ email, password: creds[email].password });
  if (error) throw new Error(`sign-in failed for ${email}: ${scrub(error.message)}`);
  return c;
}

const rec = await as("reception@muna.test");
const nurse = await as("nurse@muna.test");
const doc = await as("doctor@muna.test");
const lab = await as("lab@muna.test");
const ph = await as("pharmacy@muna.test");
const adm = await as("admin@muna.test");
const cash = await as("cashier@muna.test");

/* ---------- F2 queue ---------- */
const OPEN = ["waiting", "vitals_done", "in_consultation", "waiting_for_lab"];
const queue0 = await rec.rpc("list_queue");
check("receptionist reads the queue", !queue0.error, queue0.error?.message);
const busy = new Set((queue0.data ?? []).filter((r) => OPEN.includes(r.status)).map((r) => r.patient_id));
const pool = (await rec.rpc("list_recent_patients", { p_limit: 10 })).data ?? [];
const free = pool.filter((p) => !busy.has(p.id));
if (free.length < 3) {
  console.log("Not enough free seeded patients (need 3 not in today's queue). Run npm run seed.");
  process.exit(1);
}
const [pA, pB, pC] = free;

const addA = await rec.rpc("queue_add", { p_patient_id: pA.id, p_priority: "none" });
check("receptionist adds patient A (normal)", addA.data?.status === "added", addA.error?.message);
const addB = await rec.rpc("queue_add", { p_patient_id: pB.id, p_priority: "emergency" });
check("receptionist adds patient B (emergency)", addB.data?.status === "added", addB.error?.message);
const again = await rec.rpc("queue_add", { p_patient_id: pA.id, p_priority: "none" });
check("adding A again says 'already' with the same number", again.data?.status === "already" && again.data?.label === addA.data?.label);
check("nurse cannot add to the queue (42501)", code(await nurse.rpc("queue_add", { p_patient_id: pC.id })) === "42501");
check("bad priority is refused (22023)", code(await rec.rpc("queue_add", { p_patient_id: pC.id, p_priority: "vip" })) === "22023");
const visitA = addA.data?.visit_id;
const visitB = addB.data?.visit_id;

const q1 = (await nurse.rpc("list_queue")).data ?? [];
const idxA = q1.findIndex((r) => r.visit_id === visitA);
const idxB = q1.findIndex((r) => r.visit_id === visitB);
check("emergency is listed before normal (FR-2.2)", idxB >= 0 && idxA >= 0 && idxB < idxA);
check("nurse marks priority", !(await nurse.rpc("queue_set_priority", { p_visit_id: visitA, p_priority: "elderly" })).error);

/* ---------- F3 vitals ---------- */
const ctxA = await nurse.rpc("visit_context", { p_visit_id: visitA });
check("nurse opens the visit", ctxA.data?.patient?.id === pA.id, ctxA.error?.message);
const vit = (v, o = {}) => ({ p_visit_id: v, p_temp_c: 37.2, p_bp_sys: 120, p_bp_dia: 80, p_pulse: 78, p_resp_rate: 16, p_weight_kg: 64.5, p_spo2: 98, ...o });
const badVit = await nurse.rpc("record_vitals", vit(visitA, { p_temp_c: 52 }));
check("impossible temperature is refused", code(badVit) === "22023" && detail(badVit) === "vitals_range");
check("doctor cannot record vitals (42501)", code(await doc.rpc("record_vitals", vit(visitA))) === "42501");
check("nurse records vitals A", !(await nurse.rpc("record_vitals", vit(visitA))).error);
check("nurse records vitals B", !(await nurse.rpc("record_vitals", vit(visitB, { p_pulse: 120 }))).error);
const q2 = (await doc.rpc("list_queue")).data ?? [];
check("visit A is 'vitals_done' with vitals", q2.find((r) => r.visit_id === visitA)?.status === "vitals_done" && q2.find((r) => r.visit_id === visitA)?.has_vitals === true);

/* ---------- F2 call next / F3 consultation ---------- */
check("nurse cannot call next (42501)", code(await nurse.rpc("queue_call_next")) === "42501");
// Older test visits may also be waiting: call until we get ours (closing others as done is the doctor's job; we only take ours).
const called = [];
for (let i = 0; i < 20; i++) {
  const r = await doc.rpc("queue_call_next");
  if (r.error || !r.data) break;
  called.push(r.data);
  if (called.includes(visitA) && called.includes(visitB)) break;
}
check("doctor calls B (emergency) before A", called.indexOf(visitB) >= 0 && called.indexOf(visitB) < called.indexOf(visitA));
check("nurse cannot read the consultation (42501)", code(await nurse.rpc("consultation_get", { p_visit_id: visitA })) === "42501");
const save1 = await doc.rpc("consultation_save", {
  p_visit_id: visitA,
  p_symptoms: "Fever for 3 days (fake test data)",
  p_notes: "Test note",
  p_diagnoses: [{ code: "B50.9", text: null }, { code: null, text: "Suspected test condition" }],
  p_finalize: false,
});
check("doctor saves a draft with 2 diagnoses", save1.data?.status === "saved", save1.error?.message);
const badDx = await doc.rpc("consultation_save", { p_visit_id: visitA, p_symptoms: "", p_notes: "", p_diagnoses: [{ code: "ZZZ" }] });
check("unknown ICD-10 code is refused", code(badDx) === "22023" && detail(badDx) === "diagnoses");
const summary = await doc.rpc("patient_clinical_summary", { p_patient_id: pA.id });
check("doctor reads the patient history", Array.isArray(summary.data?.visits), summary.error?.message);
check("lab cannot read the history (42501)", code(await lab.rpc("patient_clinical_summary", { p_patient_id: pA.id })) === "42501");

/* ---------- F4 lab ---------- */
const tests = (await doc.rpc("lab_tests_list")).data ?? [];
const rdt = tests.find((t) => t.code === "MAL_RDT");
const hb = tests.find((t) => t.code === "HB");
const req = await doc.rpc("lab_request_tests", { p_visit_id: visitA, p_test_ids: [rdt.id, hb.id], p_priority: "urgent" });
check("doctor requests 2 urgent tests", req.data === 2, req.error?.message);
check("nurse cannot request tests (42501)", code(await nurse.rpc("lab_request_tests", { p_visit_id: visitA, p_test_ids: [rdt.id] })) === "42501");
const wl = (await lab.rpc("lab_worklist")).data ?? [];
const wRdt = wl.find((r) => r.patient_id === pA.id && r.test_name_en === rdt.name_en && r.status === "requested");
const wHb = wl.find((r) => r.patient_id === pA.id && r.test_name_en === hb.name_en && r.status === "requested");
check("lab worklist shows both requests", Boolean(wRdt && wHb));
check("urgent requests come first", wl.length > 0 && wl[0].priority === "urgent");
check("doctor cannot read the worklist (42501)", code(await doc.rpc("lab_worklist")) === "42501");
check("lab marks sample taken", !(await lab.rpc("lab_mark_sample", { p_request_id: wRdt.request_id })).error);
const badVal = await lab.rpc("lab_enter_result", { p_request_id: wRdt.request_id, p_value: "maybe" });
check("a pos/neg test refuses other values", code(badVal) === "22023" && detail(badVal) === "value");
const res1 = await lab.rpc("lab_enter_result", { p_request_id: wRdt.request_id, p_value: "Positive" });
check("positive malaria RDT is flagged abnormal", res1.data?.is_abnormal === true, res1.error?.message);
const res2 = await lab.rpc("lab_enter_result", { p_request_id: wHb.request_id, p_value: "11,4" });
check("numeric result accepted (comma decimal)", Boolean(res2.data?.result_id), res2.error?.message);
check("a result cannot be entered twice", code(await lab.rpc("lab_enter_result", { p_request_id: wHb.request_id, p_value: "12" })) === "22023");
check("correction needs a reason", detail(await lab.rpc("lab_correct_result", { p_request_id: wHb.request_id, p_value: "12.1", p_reason: " " })) === "reason");
const corr = await lab.rpc("lab_correct_result", { p_request_id: wHb.request_id, p_value: "12.1", p_reason: "Typing error (test)" });
check("lab corrects a result (old value kept)", Boolean(corr.data?.result_id), corr.error?.message);
const notes = (await doc.rpc("my_notifications")).data ?? [];
check("doctor is notified (abnormal + corrected)", notes.some((n) => n.kind === "lab_abnormal" && n.patient_id === pA.id) && notes.some((n) => n.kind === "lab_corrected" && n.patient_id === pA.id));
check("doctor marks the result reviewed", !(await doc.rpc("lab_mark_reviewed", { p_request_id: wRdt.request_id })).error);
const sum2 = (await doc.rpc("patient_clinical_summary", { p_patient_id: pA.id })).data;
const hbNow = sum2?.labs?.find((l) => l.id === wHb.request_id);
check("history shows the corrected value only", hbNow?.value === "12.1");

/* ---------- F5 pharmacy ---------- */
const drugs = (await ph.rpc("drug_list", { p_query: "Paracetamol" })).data ?? [];
const para = drugs.find((d) => d.form === "tablet");
const docDrugs = (await doc.rpc("drug_list", { p_query: "Paracetamol" })).data ?? [];
check("doctor sees drugs but not stock", docDrugs.length > 0 && docDrugs.every((d) => d.stock_units === null));
check("nurse cannot read drugs (42501)", code(await nurse.rpc("drug_list", {})) === "42501");
const stamp = Date.now().toString(36).toUpperCase();
const soon = new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10);
const later = new Date(Date.now() + 400 * 86400000).toISOString().slice(0, 10);
const r1 = await ph.rpc("stock_receive", { p_drug_id: para.id, p_batch_no: `T-LATE-${stamp}`, p_expiry_date: later, p_boxes: 1 });
const r2 = await ph.rpc("stock_receive", { p_drug_id: para.id, p_batch_no: `T-SOON-${stamp}`, p_expiry_date: soon, p_boxes: 1 });
check("pharmacist receives 2 batches (boxes -> 100 units each)", r1.data?.units === 100 && r2.data?.units === 100, r1.error?.message ?? r2.error?.message);
check("expired stock cannot be received", detail(await ph.rpc("stock_receive", { p_drug_id: para.id, p_batch_no: `T-OLD-${stamp}`, p_expiry_date: "2020-01-01", p_boxes: 1 })) === "expiry_date");
check("nurse cannot receive stock (42501)", code(await nurse.rpc("stock_receive", { p_drug_id: para.id, p_batch_no: "X", p_expiry_date: later, p_boxes: 1 })) === "42501");

const rx = await doc.rpc("prescribe", {
  p_visit_id: visitA,
  p_items: [{ drug_id: para.id, dose: "1 tab", frequency: "3x/day", duration_days: 5, quantity_units: 15 }],
});
check("doctor prescribes", typeof rx.data === "string", rx.error?.message);
check("pharmacist cannot prescribe (42501)", code(await ph.rpc("prescribe", { p_visit_id: visitA, p_items: [] })) === "42501");
const pq = (await ph.rpc("pharmacy_queue")).data ?? [];
const item = pq.find((r) => r.prescription_id === rx.data);
check("prescription reaches the pharmacy queue", Boolean(item));
check("doctor cannot open the pharmacy queue (42501)", code(await doc.rpc("pharmacy_queue")) === "42501");
check("cannot dispense more than prescribed", detail(await ph.rpc("dispense", { p_item_id: item.item_id, p_qty_units: 16 })) === "quantity");
const before = (await ph.rpc("drug_batches_list", { p_drug_id: para.id })).data ?? [];
const d1 = await ph.rpc("dispense", { p_item_id: item.item_id, p_qty_units: 15 });
check("pharmacist dispenses 15", d1.data?.status === "dispensed" && d1.data?.dispensed === 15, d1.error?.message);
const after = (await ph.rpc("drug_batches_list", { p_drug_id: para.id })).data ?? [];
const takenFrom = before
  .map((b) => ({ b, a: after.find((x) => x.id === b.id) }))
  .filter(({ b, a }) => a && a.qty_units < b.qty_units)
  .map(({ b }) => b);
const earliest = before.filter((b) => !b.is_expired && b.qty_units > 0).sort((x, y) => x.expiry_date.localeCompare(y.expiry_date))[0];
check("FEFO: taken from the earliest-expiring batch", takenFrom.length >= 1 && takenFrom[0].id === earliest?.id);
check("prescription is now dispensed", !((await ph.rpc("pharmacy_queue")).data ?? []).some((r) => r.prescription_id === rx.data));
check("a dispensed prescription cannot be cancelled", code(await doc.rpc("prescription_cancel", { p_prescription_id: rx.data })) === "22023");

/* ---------- Alerts ---------- */
check("pharmacist runs the alert check", !(await ph.rpc("pharmacy_refresh_alerts")).error);
const alerts = (await ph.rpc("alerts_list", {})).data ?? [];
const expiring = alerts.find((a) => a.batch_no === `T-SOON-${stamp}` && a.type === "expiring");
check("expiring batch (40 days) has a 'warning' alert", expiring?.severity === "warning");
check("acknowledging needs a note", detail(await ph.rpc("alert_acknowledge", { p_alert_id: expiring.id, p_note: "" })) === "note");
check("pharmacist acknowledges with a note", !(await ph.rpc("alert_acknowledge", { p_alert_id: expiring.id, p_note: "Test: will use first" })).error);
check("admin reads alerts", !(await adm.rpc("alerts_list", {})).error);
check("nurse cannot read alerts (42501)", code(await nurse.rpc("alerts_list", {})) === "42501");

/* ---------- Finish the consultation ---------- */
const fin = await doc.rpc("consultation_save", {
  p_visit_id: visitA,
  p_symptoms: "Fever for 3 days (fake test data)",
  p_notes: "Test note",
  p_diagnoses: [{ code: "B50.9" }],
  p_finalize: true,
  p_outcome: "done",
});
check("doctor finishes the consultation (visit done)", fin.data?.status === "saved", fin.error?.message);
const amend = await doc.rpc("consultation_save", { p_visit_id: visitA, p_symptoms: "Amended (test)", p_notes: "Test note", p_diagnoses: [{ code: "B50.9" }] });
const got = (await doc.rpc("consultation_get", { p_visit_id: visitA })).data;
check("amending a final note keeps the old version", !amend.error && got?.versions >= 1 && got?.consultation?.status === "final");
check("visit B: no-show not allowed once with the doctor", code(await rec.rpc("visit_set_status", { p_visit_id: visitB, p_status: "no_show" })) === "22023");
check("doctor closes visit B", !(await doc.rpc("visit_set_status", { p_visit_id: visitB, p_status: "done" })).error);
for (const v of called.filter((x) => x !== visitA && x !== visitB)) await doc.rpc("visit_set_status", { p_visit_id: v, p_status: "done" });
const addC = await rec.rpc("queue_add", { p_patient_id: pC.id, p_priority: "child_under_5" });
check("receptionist marks a waiting patient as no-show", !(await rec.rpc("visit_set_status", { p_visit_id: addC.data?.visit_id, p_status: "no_show" })).error);

/* ---------- PB paper catch-up ---------- */
const start = new Date(Date.now() - 3 * 3600000).toISOString();
const end = new Date(Date.now() - 2 * 3600000).toISOString();
const inside = new Date(Date.now() - 2.5 * 3600000).toISOString();
const sess = await rec.rpc("downtime_create", { p_started_at: start, p_ended_at: end, p_forms_used: 1 });
check("receptionist logs an outage", typeof sess.data === "string", sess.error?.message);
check("nurse cannot log an outage (42501)", code(await nurse.rpc("downtime_create", { p_started_at: start, p_ended_at: end, p_forms_used: 1 })) === "42501");
check("closing with forms left is refused", detail(await rec.rpc("downtime_close", { p_session_id: sess.data })) === "backlog");
check("a time outside the outage is refused (W27)", detail(await rec.rpc("downtime_enter_visit", { p_session_id: sess.data, p_patient_id: pB.id, p_occurred_at: new Date().toISOString() })) === "occurred_at");
const pv = await rec.rpc("downtime_enter_visit", { p_session_id: sess.data, p_patient_id: pB.id, p_occurred_at: inside });
check("receptionist enters the paper form", pv.data?.status === "created", pv.error?.message);
const dup = await rec.rpc("downtime_enter_visit", { p_session_id: sess.data, p_patient_id: pB.id, p_occurred_at: inside });
check("the same form again is flagged as a duplicate (W26)", dup.data?.status === "duplicate");
const paperNote = await doc.rpc("consultation_save", { p_visit_id: pv.data.visit_id, p_symptoms: "From paper (test)", p_notes: "", p_diagnoses: [], p_finalize: true, p_outcome: "done" });
check("doctor adds the clinical part of the paper visit", !paperNote.error, paperNote.error?.message);
const backlog = ((await rec.rpc("downtime_list")).data ?? []).find((s) => s.id === sess.data);
check("backlog is 0", backlog?.backlog === 0);
check("receptionist closes the outage", !(await rec.rpc("downtime_close", { p_session_id: sess.data })).error);

/* ---------- F9 staff and roles ---------- */
const staff = await adm.rpc("admin_list_staff");
check("admin lists staff", Array.isArray(staff.data) && staff.data.length >= 7, staff.error?.message);
check("receptionist cannot list staff (42501)", code(await rec.rpc("admin_list_staff")) === "42501");
const me = staff.data.find((s) => s.full_name === "Test Admin");
const selfChange = await adm.rpc("admin_update_staff", { p_user_id: me.id, p_full_name: me.full_name, p_role: "doctor", p_is_active: true });
check("admin cannot change own role", code(selfChange) === "42501");
const nurseRow = staff.data.find((s) => s.role === "nurse" && s.full_name === "Test Nurse");
check("admin authorises a password reset for the nurse (audited)", !(await adm.rpc("admin_authorize_password_reset", { p_user_id: nurseRow.id })).error);
check("admin cannot reset own password here", code(await adm.rpc("admin_authorize_password_reset", { p_user_id: me.id })) === "42501");
const sup = staff.data.find((s) => s.is_super_admin);
if (sup) {
  check("super admin cannot be demoted", code(await adm.rpc("admin_update_staff", { p_user_id: sup.id, p_full_name: sup.full_name, p_role: "nurse", p_is_active: true })) === "42501");
  check("super admin password cannot be reset by another admin", code(await adm.rpc("admin_authorize_password_reset", { p_user_id: sup.id })) === "42501");
} else {
  console.log("note  no super admin yet: super-admin checks skipped");
}

/* ---------- Direct table access is closed (RLS + no grants) ---------- */
for (const table of ["visits", "visit_vitals", "consultations", "lab_results", "prescriptions", "drug_batches", "alerts", "audit_logs"]) {
  const r = await doc.from(table).select("*").limit(1);
  check(`no direct read of ${table}`, Boolean(r.error) || (r.data ?? []).length === 0);
}
const anon = createClient(env.url, env.publishableKey, opts);
check("signed-out cannot read the queue", Boolean((await anon.rpc("list_queue")).error));
check("cashier dashboard counts work", !(await cash.rpc("dashboard_counts")).error);
check("cashier cannot open the lab worklist (42501)", code(await cash.rpc("lab_worklist")) === "42501");
check("lab cannot prescribe (42501)", code(await lab.rpc("prescribe", { p_visit_id: visitA, p_items: [] })) === "42501");

/* ---------- Own profile ---------- */
const prof = await nurse.rpc("update_my_profile", {
  p_phone: "+237600000901",
  p_title: "Test nurse",
  p_registration_number: "TEST-001",
  p_emergency_contact_name: "Test Contact",
  p_emergency_contact_phone: "+237600000902",
});
check("nurse saves own profile details", !prof.error, prof.error?.message);
check("invalid phone is refused", code(await nurse.rpc("update_my_profile", { p_phone: "12345", p_title: null, p_registration_number: null, p_emergency_contact_name: null, p_emergency_contact_phone: null })) === "22023");
check("a non-image photo is refused", code(await nurse.rpc("set_my_photo", { p_photo: "javascript:alert(1)" })) === "22023");
const own = await nurse.from("profiles").select("title, registration_number").limit(5);
check("a user reads only their own profile row", (own.data ?? []).length === 1 && own.data[0].title === "Test nurse");
await rec.rpc("update_my_profile", { p_phone: null, p_title: null, p_registration_number: "SHOULD-DROP", p_emergency_contact_name: null, p_emergency_contact_phone: null });
const recOwn = (await rec.from("profiles").select("registration_number").maybeSingle()).data;
check("registration number is kept only for clinical roles", recOwn?.registration_number === null);

/* ---------- Audit ---------- */
const log = (await adm.rpc("admin_list_audit_logs", { p_patient_id: pA.id, p_limit: 200 })).data ?? [];
const entities = new Set(log.map((r) => r.entity));
for (const e of ["visit", "vitals", "consultation", "lab_request", "lab_result", "prescription", "dispensation"]) {
  check(`audit has '${e}' rows for patient A`, entities.has(e));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
