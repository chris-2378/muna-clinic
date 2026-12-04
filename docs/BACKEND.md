# Backend contract and operations (Chris)

## Data layer for screens (Nemia's signatures, real back-end)

Screens import only these files; each re-checks the session user and role,
re-validates input, then calls a database function **as the user** (RLS and
role checks again in the database, which also writes the audit rows).

| Function (`src/features/patients/data.ts`) | Roles | Audit | DB function |
|---|---|---|---|
| `searchPatients(query)` | admin, receptionist, nurse, doctor (screen); DB allows all 7 (Q23) | none (Q16) | `search_patients` (max 25 shown) |
| `getPatient(id)` | all 7 | `view` | `get_patient` |
| `createPatient(input, { confirmedNew })` | receptionist, admin | `create` | `create_patient`: duplicates returned unless confirmed; the DB re-checks the confirmed set under a lock |
| `updatePatient(id, input, { confirmedNew })` | receptionist, admin | `update` (field names) | `update_patient`: **no duplicate re-check on edit (Q25)**, `confirmedNew` ignored |
| `logPatientAccess(id, "print")` | receptionist, admin (Q18) | `print` | `server_record_patient_print` (server-only, secret key). `view/create/update` are already written by the DB, so not written twice |
| `getPatientStats()` | admin, receptionist, nurse, doctor | none | `patient_stats` |
| `listRecentPatients(limit)` | receptionist, admin | none | `list_recent_patients` (1-10) |

Errors map to `validation | forbidden | not_found | unknown`; database text is never shown.

Auth (`src/features/auth/session.ts`, actions in `actions.ts`):
`getCurrentUser`, `requireUser`, `requireAccess(pathname)` (wrong role: an
`access_denied` row with the route **pattern**, e.g. `/patients/[id]/edit`, then
`/forbidden`), `signInWithPassword` (deactivated → `account_deactivated`
after a correct password; starts the 30-min server timer; sets the language
from the profile), `endSession`, `saveLanguage` (`set_my_language`, audited).
The development mock sign-in was removed when the real back-end was merged.

Profile (`src/features/profile/data.ts`): name, email, role, language, and
(migration 6) phone, title, registration number (clinical roles only),
emergency contact and a small photo, read from the user's own row (RLS) and
saved with `update_my_profile` / `set_my_photo` (audited with field names
only). Password change: `changePasswordAction` (current password required).
Google sign-in: `signInWithGoogle` → Google → `/auth/callback`
(`finishGoogleSignIn`): only accounts the Admin created get in.

## Clinical MVP data layers (migration 7, `feat/mvp-complete`)

Reads are `server-only` modules; writes are Server Actions that re-validate,
then call the database function **as the user**. The database checks the role
again (SRS 9.3), applies the workflow rules, and writes the audit rows.

| Module | Screens | Database functions (role) |
|---|---|---|
| `features/clinic/*` | `/queue`, `/visits/[id]/vitals`, `/visits/[id]/consultation`, patient record history, dashboard counts and notifications | `queue_add` (receptionist, admin), `queue_set_priority` (+nurse), `visit_set_status`, `queue_call_next` (doctor, `SKIP LOCKED`), `list_queue`, `list_patient_visits`, `visit_context` (nurse, doctor, admin; audited view), `record_vitals` (nurse), `consultation_get/save` (doctor; author only; versions kept), `icd10_search`, `patient_clinical_summary` (doctor), `lab_request_tests`, `lab_mark_reviewed`, `prescribe`, `prescription_cancel`, `my_notifications`, `dashboard_counts` |
| `features/lab/*` | `/lab`, `/files/lab/[id]` | `lab_worklist`, `lab_mark_sample`, `lab_enter_result`, `lab_correct_result` (old row kept), `lab_cancel` (lab, doctor); files: private bucket `lab-results` (5 MB, JPG/PNG/PDF checked by first bytes), uploaded by the server after the role check; opened through a 60-second signed link after `server_lab_file_path` (audited) |
| `features/pharmacy/*` | `/pharmacy`, `/pharmacy/drugs`, `/pharmacy/drugs/[id]`, `/pharmacy/alerts` | `drug_list` (doctor: no stock), `drug_batches_list`, `drug_save`, `stock_receive` (boxes × pack size), `stock_dispose_expired`, `pharmacy_queue`, `dispense` (FEFO, one transaction, partial), `alerts_list`, `alert_acknowledge` (note required), `pharmacy_refresh_alerts`; daily `private.refresh_all_alerts()` by pg_cron at 06:00 UTC (07:00 clinic time) |
| `features/downtime/*` | `/downtime`, `/downtime/[id]`, `/downtime/form` | `downtime_create`, `downtime_list`, `downtime_enter_visit` (W26 duplicate, W27 time window), `downtime_close` (backlog must be 0) |
| `features/admin/*` | `/admin/users` | `admin_list_staff`, `admin_update_staff` (protects yourself, the super admin and the last admin), `admin_authorize_password_reset` (migration 8, audited); account creation and new passwords use the secret key **after** those checks; the provisioning trigger requires an active Admin as `created_by` |

Live screens (queue, lab, pharmacy) re-render every 15–20 seconds
(`AutoRefresh`) instead of database change feeds: API roles have no table
privileges, so Realtime cannot be used without weakening that rule.

Access log: `/admin/audit` page, `listAuditLogs` in `src/lib/actions/audit.ts` (Admin only).

## Environments

| Where | Supabase project | How |
|---|---|---|
| Local dev against TEST | separate test project | `npm run dev:test` (reads `.env.test.local`, leaves `.env.local` alone) |
| Local dev (default) | main project (`.env.local`) | `npm run dev` — main has no migrations yet: do not use until approved |
| Vercel Preview | TEST project | env vars below, "Preview" scope |
| Vercel Production (`main`) | main project | only after the main-project migration is approved |

Required env vars (never `NEXT_PUBLIC_` for the last two):
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`, `MUNA_SESSION_SECRET` (32+ random chars, different
per environment).

## TEST database commands

```
npm run db:test -- target          # target project ref + pending migrations (no changes)
npm run db:test -- push --apply    # apply migrations to TEST (approval required)
npm run db:test -- types           # regenerate src/lib/supabase/database.types.ts
npm run seed:test                  # 7 role accounts + 10 fake patients (passwords -> .seed-credentials.local.json)
```

## Vercel setup (owner, in the Vercel dashboard)

1. Add New Project → import `chris-2378/muna-clinic` (framework: Next.js, root: repository root).
2. Settings → Git → Production Branch: `main`.
3. Settings → Environment Variables: the four variables above, Preview = TEST
   project values, Production = main project values (only once main is migrated).
4. Do not trigger a production deployment until approved.

## First Admin on a new project

`node --env-file=<env file> scripts/bootstrap-admin.mjs` once (hidden password
prompt). The database allows exactly one bootstrap. Record who ran it and when.
If every Admin is ever deactivated, recovery needs the project owner (open item H2).

## EN/FR, QR scanning and layout

- **Messages:** next-intl, `messages/en.json` / `fr.json`; `npm run check:translations`
  checks parity (part of `npm run check`). Language cookie `NEXT_LOCALE`.
- **QR scanning:** `src/features/patients/QrScanButton.tsx` on `/patients`
  (browser BarcodeDetector, rear camera, accepts only `SP-YYYY-NNNNN`, then runs
  the normal search). Unsupported devices show a message to type the ID.
  Confirm the clinic tablets run Chrome.
- **Idle logout:** client warning at 25 min and logout at 30 (Nemia's
  `IdleTimer`), plus the server-side 30-minute check in the proxy
  (`?reason=idle` on the login page).
- **French wording** is a first draft: review with Eugene/clinic staff.
