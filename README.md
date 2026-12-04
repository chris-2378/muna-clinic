# muna-clinic

MUNA Patient Management System is a digital healthcare solution designed to streamline patient registration, medical record management, patient queue management, and overall hospital operations. It aims to improve efficiency, accuracy, and the quality of patient care.

---

## Muna: Clinic patient management system

Bilingual (EN/FR) patient management system for Santé Plus Polyclinic,
Bamenda. Requirements: [`docs/SRS.md`](docs/SRS.md) (the single source of
truth). Open clarifications: [`docs/OPEN-QUESTIONS.md`](docs/OPEN-QUESTIONS.md).

**Stack:** Next.js 16 (App Router, Cache Components) · TypeScript (strict) ·
Tailwind CSS 4 · Supabase (Postgres, Auth, RLS) · Vercel.

> Next.js 16 renamed middleware to **proxy** (`src/proxy.ts`). This version
> has breaking changes from older tutorials: check
> `node_modules/next/dist/docs/` before copying patterns from the web.

## Prerequisites

- Node.js 20.9+ (developed on Node 22) and npm
- Git
- A Supabase cloud project (no Docker or local Supabase is used). The Supabase
  CLI is a dev dependency and is run through the npm scripts below.

## Setup

```bash
git clone <repo-url> muna-clinic
cd muna-clinic
npm install
cp .env.example .env.local      # Windows PowerShell: Copy-Item .env.example .env.local
```

1. In `.env.local`, set `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Supabase Dashboard → Project
   Settings → API Keys), and `MUNA_SESSION_SECRET` (any 32+ random characters,
   see `.env.example`).
2. Add the secrets with hidden input (never paste them in chat or commit them):
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/set-env-db.ps1
   ```
   It asks for the database connection string (Dashboard → Connect →
   **Session pooler**; the Direct connection is IPv6-only) and the secret key
   (`sb_secret_...`).
3. Apply the migrations (once per project, with approval), seed, run:
   ```bash
   npm run db -- pending          # what would be applied (no changes)
   npm run db -- push --apply     # apply supabase/migrations
   npm run seed                   # 7 fake staff accounts + 10 fake patients
   npm run dev                    # http://localhost:3000
   ```

Without Supabase settings the app still starts, but every page except
`/login` redirects to `/login`. Missing configuration fails closed.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate route types, then `tsc --noEmit` |
| `npm run check` | lint + typecheck + build: run before opening a pull request |
| `npm run sql -- "select ..."` | Run SQL (read-only unless `--write`; `-f file.sql` for a file) |
| `npm run db -- pending` / `push --apply` | Show / apply pending migrations |
| `npm run db -- types` | Regenerate `src/lib/supabase/database.types.ts` after a migration |
| `npm run db -- advisors` | Supabase security and performance advisor |
| `npm run seed` | Fake staff accounts and patients (passwords → git-ignored `.seed-credentials.local.json`) |
| `npm run super-admin -- <email> "<Name>"` | Create THE super admin (once per project; temporary password → `.seed-credentials.local.json`) |
| `npm run test:mvp` | End-to-end test of the whole outpatient journey, as each fake role, plus role/RLS negatives |
| `node scripts/page-smoke.mjs` | Renders every screen as each fake role against a running app (`npm run build && npm start`) |

## Environment variables

| Variable | Where it is used | Secret? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Browser and server | No |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser and server (publishable or legacy anon key; RLS applies) | No |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server only**: print and access-denied audit events, account seeding | **Yes** |
| `MUNA_SESSION_SECRET` | **Server only**: signs the 30-minute inactivity cookie (FR-9.6) | **Yes** |
| `SUPABASE_DB_URL` | **Developer tools only** (`npm run sql`, `npm run db`); never set it in Vercel | **Yes** |

The service-role key bypasses RLS. It is read only in `src/lib/env.server.ts`,
which imports `server-only`, so the build fails if browser code imports it.
Never give it a `NEXT_PUBLIC_` prefix.

## Project structure

```
docs/                     SRS (unmodified), open questions, CHECKLIST.md, BACKEND.md (API contract)
messages/                 en.json, fr.json (UI text, L-2)
scripts/                  sql, db, seed, env setup (hidden input), bootstrap-admin
supabase/
  config.jsonc            Supabase config (public sign-up disabled, FR-9.1)
  migrations/             SQL migrations: every schema change goes here
  tests/                  Security checks (postponed testing phase)
src/
  proxy.ts                Route guard: session refresh, 30-min timeout, signed-out users to /login
  app/
    login/                /login (public)
    (app)/                Signed-in area: role menu, language switch, logout
      dashboard/ patients/ patients/new/ patients/[id]/ patients/[id]/edit/
      profile/ admin/audit/ forbidden/
    page.tsx              Public landing page (/)
  components/             UI kit, app shell, illustrations, motion (Nemia)
  features/               auth, patients, profile, dashboard, landing: screens + data layer (data.ts)
  i18n/                   next-intl config and language cookie
  lib/
    env.ts / env.server.ts  Public env vars / server-only secrets
    time.ts               Clinic timezone and date formats
    supabase/             client, server, admin (server-only) clients; proxy logic; database.types.ts (generated)
    auth/                 roles, routes (SRS §10), session, activity (FR-9.6)
    audit/                server-only audit events (print, access_denied)
    actions/              audit log action, result type, DB error mapping
```

New features go in their own folder (NFR-8): `src/app/(app)/<feature>/` for
screens and `src/features/<feature>/` for Server Actions and logic.

## Security rules (SRS §4, FR-9.3, NFR-2)

- Every write goes through a Server Action that checks the user's role,
  writes the change and writes an `audit_logs` row.
- Permissions are enforced in the database with RLS, not only by hiding menu
  items. The proxy redirect is only a first, coarse check.
- No secrets, passwords or real patient data in the repository: fake
  seed data only.

## Git workflow

- `main` is always deployable; production deploys from `main`.
- Never push to `main` directly. One branch per task, e.g. `feat/f9-auth`,
  `feat/f1-registration`, `fix/queue-number-reset`.
- Every merge is a pull request reviewed by the other developer.
- Run `npm run check` before opening a pull request.

## Deployment (Vercel)

1. Import the GitHub repo in Vercel (framework preset: Next.js).
2. Set the production branch to `main`. Every other branch gets a preview
   deployment.
3. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY` and `MUNA_SESSION_SECRET` in Vercel → Project →
   Settings → Environment Variables. Mark the last two as **Sensitive**, and use
   a different `MUNA_SESSION_SECRET` than local. Do **not** add `SUPABASE_DB_URL`.
4. In Supabase → Authentication → URL Configuration, add the Vercel
   production URL as Site URL and the preview URL pattern as a redirect URL.
5. In Supabase → Authentication → Sign In / Providers, **disable sign-ups**
   (FR-9.1). `supabase/config.jsonc` only affects the local stack.
6. **Google sign-in** (optional, recommended):
   - Google Cloud Console → APIs & Services → Credentials → Create OAuth client
     ID (Web application). Authorised redirect URI:
     `https://<project-ref>.supabase.co/auth/v1/callback`.
   - Supabase → Authentication → Sign In / Providers → Google: enable, paste
     the client ID and secret.
   - Supabase → Authentication → URL Configuration → Redirect URLs: add
     `https://<your-vercel-domain>/auth/callback` (and
     `http://localhost:3000/auth/callback` for local testing).
   Only people the Admin has created can get in: Google links to the existing
   account with the same email. Anyone else is turned away (and the stray
   account removed).

## Accounts: how staff get access (FR-9.1)

There is **no public sign-up**. The Admin opens **Staff accounts**
(`/admin/users`), enters the person's name, email and role, and gets a
message with the sign-in link, email and a temporary password to send
privately (shown once, never stored). The person signs in with that password
or with **Sign in with Google** (same email), then changes the password on
their profile. Admins can rename, change roles, deactivate (FR-9.7) and reset
passwords. The **super admin** (one per project, created with
`npm run super-admin`) can never be demoted or deactivated, and only they can
change their own name or password.

## Test accounts

Seven seed accounts, one per role (SRS §12): `admin@muna.test`,
`reception@muna.test`, `nurse@muna.test`, `doctor@muna.test`,
`lab@muna.test`, `pharmacy@muna.test`, `cashier@muna.test`. Passwords are
shared privately and are **never** committed. Create them with `npm run seed`
(fake data only): the passwords are random and written only to the
git-ignored `.seed-credentials.local.json`. The first Admin on a brand-new
project can also be created by hand with `scripts/bootstrap-admin.mjs`.
