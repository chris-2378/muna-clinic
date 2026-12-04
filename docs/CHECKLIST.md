# Muna Clinic · Back-end and foundation checklist (Chris)

Living record of progress. Source: Agent.md "Checklist 1" and the approved SRS
/ architecture decisions (rev 5.1).

**Current phase (owner decision, 2026-12-04): implementation first; ALL testing
is postponed until the 11 items are implemented.** Nothing below is marked
tested or validated.

Status: `[impl]` code written, lint/typecheck/build pass; not yet run against a
database · `[applied]` applied to the project in `.env.local` (`wotcjyndebzcbvirjekm`, owner-approved 2026-12-04) · `[ ]` not started ·
`[owner]` needs an action only the project owner can take.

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
| Q10-Q13 visit/queue status, priority, numbering overflow | Columns omitted; no visit/queue write functions (F2) | Eugene |
| Q20-b +237 | Phone duplicates match exact digits only | Clinic |
| Q30 consultation originals vs Admin | F3, not started | Eugene |
| FR-9.7 deactivate / change role (H1), `/admin/users` | Not built | Chris (after the checklist) |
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
