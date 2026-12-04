# Muna Clinic · Back-end and foundation checklist (Chris)

Living record of progress. Source: Agent.md "Checklist 1" and the approved SRS
/ architecture decisions (rev 5.1).

**Current phase (2026-12-04, owner request): MVP complete on
`feat/mvp-complete`, tested end to end on the dev project with fake data
(see "MVP v1.0" and the evidence log).**

Status: `[impl]` code written, lint/typecheck/build pass; not yet run against a
database · `[applied]` applied to the project in `.env.local` (`wotcjyndebzcbvirjekm`, owner-approved 2026-12-04) · `[ ]` not started ·
`[owner]` needs an action only the project owner can take.

## MVP v1.0 (`feat/mvp-complete`)

| Area | Status | Where |
|---|---|---|
| F1 patients (register, search, card, edit, history) | `[applied]` tested | migrations 2, 5; patient record now shows real visit history and "Add to queue" |
| F2 queue with priority, call next, no-show/cancel, auto-refresh | `[applied]` tested | migration 7; `/queue` |
| F3 vitals, consultation (draft autosave, final, versions), ICD-10, history | `[applied]` tested | migration 7; `/visits/[id]/vitals`, `/visits/[id]/consultation` |
| F4 lab requests, worklist, results (+files), abnormal flag, corrections, notifications | `[applied]` tested | migration 7; `/lab`, `/files/lab/[id]` |
| F5 drug library, receive stock, FEFO dispensing, partial, alerts (+daily check) | `[applied]` tested | migration 7; `/pharmacy*` |
| PB paper catch-up (outage, backlog, paper visits, close, printable A5 form) | `[applied]` tested | migration 7; `/downtime*` |
| F9 staff accounts (create by email, edit, deactivate, reset password), super admin | `[applied]` tested | migrations 6, 8; `/admin/users`; `npm run super-admin` |
| Google sign-in (invited accounts only) | `[impl]` | `/auth/callback`; needs `[owner]` Google OAuth client in Supabase (README → Deployment step 6) |
| Profile details, photo, change password | `[applied]` tested | migration 6; `/profile` |
| Landing page: shorter, characters and icons | `[impl]` | `src/features/landing/compact.tsx` |
| Mock data removed | done | `mock-data.ts` deleted; the dev-only styleguide uses 2 labelled placeholder rows |
| Billing (F6) | `[ ]` stretch goal | not in the MVP |
| Email alert digest (FR-5.18) | `[ ]` | needs an email provider key (owner) |

Seed data from SRS appendices A (30 drugs), B (15 lab tests; ranges marked
"set by lab" left empty, so no abnormal flag until the head of lab sets them)
and C (20 ICD-10 codes): **test data to be reviewed by the pharmacist and head
of lab before real use.**

## Agent.md Checklist 1

| # | Item | Status | Implementation |
|---|---|---|---|
| 1 | GitHub repo, invite Nemia, Hansen, Kate, Eugene | `[owner]` | Repo exists, `main` pushed (50feb1c). `gh` CLI not installed here: confirm the 4 invitations in GitHub → Settings → Collaborators. |
| 2 | Next.js + TS + Tailwind, Supabase client, `.env.example`, README | `[impl]` | README setup refreshed for the cloud workflow (env setup script, `npm run sql/db/seed`, 5 env vars, project structure, Vercel); `.env.example` lists all variables; `qrcode` added. Committed in cf2a910. |
| 3 | Migration: profiles, patients, visits, queue_entries, audit_logs, all RLS | `[applied]` | Migrations 1-4 applied (`npm run db -- push --apply`); history: 20261204101330, 20261204120000, 20261204130000, 20261204140000. 6 tables, RLS on all; 30 functions owned by `muna_definer`. Files: `supabase/migrations/*.sql`. |
| 4 | Muna ID SP-YYYY-NNNNN, sequential, never reused | `[applied]` | `private.muna_id_counters` + `private.next_muna_id()` (migration 2). Seed issued SP-2026-00001 to SP-2026-00010 in order; counter 2026:10. |
| 5 | Email login + route guard to `/login` | `[impl]` | Real sign-in in Nemia's `src/features/auth/session.ts` (deactivated refused, 30-min server timer, language from profile); proxy guard `src/lib/supabase/proxy.ts`; page guard `requireAccess` -> `/forbidden` + `access_denied` row. Smoke: test receptionist signs in via API; built app redirects signed-out users to `/login`. |
| 6 | RLS for patients and visits per SRS 9.3 | `[applied]` | Migrations 2-3 (Option A + RLS on `muna_definer`). Not tested yet. |
| 7 | Audit: view, create, update, print (FR-9.4) | `[applied]` | Triggers (create/update), `get_patient` (view), `server_record_patient_print` (print), `server_record_access_denied`. Print/access_denied also need `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`. Admin log: `src/lib/actions/audit.ts`, `src/app/(app)/admin/audit/page.tsx`. |
| 8 | Server Actions searchPatients, createPatient, getPatient, updatePatient | `[impl]` | Nemia's `src/features/patients/data.ts` (same signatures she built the screens on) now calls `search_patients`, `get_patient`, `create_patient` (duplicate check, confirm), `update_patient`, print via the server-only pathway. Lint, typecheck, build pass. |
| 9 | 7 test accounts + ~10 fake patients | `[applied]` | `npm run seed` (`scripts/seed.mjs`) created 7 accounts (one per role, via the provisioning trigger; first Admin = one-time bootstrap) and 10 fake patients via `create_patient` as the Receptionist. Passwords only in git-ignored `.seed-credentials.local.json`. |
| 10 | Generated TS types | `[impl]` | Generated `src/lib/supabase/database.types.ts` (`npm run db -- types`); `Database` passed to server, browser and admin clients; compile-time check `ROLES` = `user_role` enum (`src/lib/auth/roles.ts`). Committed in cf2a910 on `feat/f9-db-schema` (pushed); merges to `main` through the PR. |
| 11 | Vercel, production from `main` | `[owner]` | Steps in `docs/BACKEND.md`; needs the owner's Vercel login. No production deploy without approval. |

## Next steps, in order

1. Review and merge the integration PR (`integrate/f9-with-nemia` -> `main`).
2. Owner: import the repo in Vercel; confirm GitHub collaborators.
3. Then: the postponed testing phase (update the SQL/API checks for migration 5 signatures).

Database tools: `npm run sql -- "select ..."` (read-only unless `--write`),
`npm run db -- pending | push --apply | types | advisors`.

## Frontend integration (with Nemia)

Merged `feat/mobile-dashboards-profile` (contains `feat/nemia-foundation`
and `feat/landing-page`) with `feat/f9-db-schema` on
`integrate/f9-with-nemia`. Nemia's design and screens kept; her data layer
wired to the real back-end; my duplicate screens removed.

| Part | Status | Files |
|---|---|---|
| Design tokens, fonts, components, landing page, role dashboards | `[impl]` (Nemia) | `src/components/*`, `src/features/landing`, `src/app/page.tsx` |
| EN/FR (next-intl), language saved to profile | `[impl]` | `messages/*.json` (520 keys, parity OK), `saveLanguage` |
| QR scanning (FR-1.4) | `[impl]` | `src/features/patients/QrScanButton.tsx` |
| Access log screen (FR-9.5) | `[impl]` | `src/app/(app)/admin/audit/page.tsx`, menu item enabled |
| Profile extras (photo, phone, title, reg. number, emergency contact) | `[ ]` | needs a migration + private storage bucket (not invented) |
| Duplicate re-check on edit | open | Nemia's decision 5 vs Q25: decide which applies |
| French wording review | `[ ]` | Eugene / clinic staff |

## Not implemented on purpose (unresolved, do not invent)

| Question | Effect now | Owner |
|---|---|---|
| Q2 `dob_estimated` | Resolved by front-end decision 2: `patients.dob_is_estimated` (migration 5); DOB = 1 January of the estimated year | Done |
| Q4 sex values | Screens send `male`/`female`; DB column still free text (no constraint until confirmed) | Eugene |
| Q10-Q13 visit/queue status, priority, numbering overflow | Implemented from SRS FR-2.1-2.7 (statuses, 4 priority flags, A-001..A-999 per day, full queue refused) | Eugene to confirm |
| Q20-b +237 | Phone duplicates match exact digits only | Clinic |
| Q30 consultation originals vs Admin | Consultations: Doctor only (SRS 9.3); Admin cannot read them | Eugene to confirm |
| FR-9.7 deactivate / change role (H1), `/admin/users` | Built (migration 6); last active Admin protected | Done |
| H2 no active admin left | Owner procedure only | Chris |

## Postponed testing (after the 11 items)

`supabase/tests/sql/001_foundation_checks.sql` (40), `scripts/verify-foundation-api.mjs`
(20), service-role detection gate G5-G12 (print/access_denied depend on it and
fail closed without it), patient function and page tests, security advisor.

## Evidence log

| Date | What | Result |
|---|---|---|
| 2026-12-04 | Static checks, migrations 1-4 | SQL parser OK; plpgsql bodies 9/10/5/6 parse (negative control rejected) |
| 2026-12-04 | Migrations 1-4 applied to `wotcjyndebzcbvirjekm` (owner-approved) | dry run listed exactly 4; push completed; read-only check: 4 versions recorded, 6 tables RLS on, 30 functions owned by muna_definer |
| 2026-12-04 | Migration 5 + merge | `20261204150000_f9_dob_estimated_dashboard.sql` applied (first attempt rolled back: missing temporary CREATE grant, fixed); 6 functions owned by muna_definer, 0 CREATE grants left; receptionist: search returns dob_is_estimated/address, stats 10/10, recent list ok; nurse: recent list and create refused (42501). Merged Nemia's branches; lint, typecheck, translations (520 keys), build pass; built app: `/` and `/login` 200, protected pages 307 to `/login` |
| 2026-12-04 | Seed | profiles admin..cashier = 1 each; 10 patients; audit rows create/profile=7, create/patient=10, actor-less=1 (bootstrap); smoke: receptionist sign-in ok, own profile only, `search_patients("ngwa")` finds Ngwà Mirabel, direct `patients` read refused (42501) |
| 2026-12-04 | Types generated, clients typed | `npm run lint`, `typecheck`, `build` OK |
| 2026-12-04 | App incl. patient pages, i18n, QR scanner | `npm run lint`, `npm run typecheck`, `npm run build` OK; secret values and server-only RPC names absent from `.next/static` |
