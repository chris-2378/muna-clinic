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

Profile (`src/features/profile/data.ts`): name, email, role, language are real.
Photo, phone, title, registration number, emergency contact are **not stored
yet** (need columns, a private `avatars` bucket and audited functions): shown
empty, saving returns an error.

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
