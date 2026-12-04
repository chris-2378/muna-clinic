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
- For a local database (optional): Docker Desktop. The Supabase CLI is
  installed as a dev dependency; run it with `npx supabase`.

## Setup

```bash
git clone <repo-url> muna-clinic
cd muna-clinic
npm install
cp .env.example .env.local      # Windows PowerShell: Copy-Item .env.example .env.local
```

Fill in `.env.local` with **one** of the following:

- **Shared cloud project:** values from Supabase Dashboard → Project
  Settings → API. Ask Chris or Eugene for access; never paste keys in chat or
  commit them.
- **Local Supabase (Docker):** run `npx supabase start`, then copy the API URL,
  publishable key and secret key printed by `npx supabase status`.

Then start the app:

```bash
npm run dev                      # http://localhost:3000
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

## Environment variables

| Variable | Where it is used | Secret? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Browser and server | No |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser and server (publishable or legacy anon key; RLS applies) | No |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server only**: admin tasks such as creating staff accounts | **Yes** |

The service-role key bypasses RLS. It is read only in `src/lib/env.server.ts`,
which imports `server-only`, so the build fails if browser code imports it.
Never give it a `NEXT_PUBLIC_` prefix.

## Project structure

```
docs/                     SRS (unmodified) and open questions
supabase/
  config.jsonc            Local Supabase config (public sign-up disabled, FR-9.1)
  migrations/             SQL migrations: every schema change goes here
src/
  proxy.ts                Route guard: refreshes the session, sends signed-out users to /login
  app/
    layout.tsx            Root layout
    login/                /login (public)
    (app)/                Signed-in area; layout re-checks the session server-side
      dashboard/          /dashboard
  lib/
    env.ts                Public env vars (browser-safe)
    env.server.ts         Server-only secrets
    time.ts               Clinic timezone and date formats: the only place for "today"
    supabase/
      client.ts           Browser client (RLS as the user)
      server.ts           Server client for Server Components/Actions (RLS as the user)
      admin.ts            Service-role client: server-only, Admin tasks only
      proxy.ts            Session refresh + redirect logic used by src/proxy.ts
    auth/
      roles.ts            The 7 roles (SRS §9.2)
      routes.ts           Public routes, and which roles may open each screen (SRS §10)
      session.ts          getSessionUser / requireSessionUser
    actions/
      result.ts           Shared Server Action result type (proposed contract)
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
3. Add the three environment variables above in Vercel → Project → Settings
   → Environment Variables. Mark `SUPABASE_SERVICE_ROLE_KEY` as **Sensitive**.
4. In Supabase → Authentication → URL Configuration, add the Vercel
   production URL as Site URL and the preview URL pattern as a redirect URL.
5. In Supabase → Authentication → Sign In / Providers, **disable sign-ups**
   (FR-9.1). `supabase/config.jsonc` only affects the local stack.

## Test accounts

Seven seed accounts, one per role (SRS §12): `admin@muna.test`,
`reception@muna.test`, `nurse@muna.test`, `doctor@muna.test`,
`lab@muna.test`, `pharmacy@muna.test`, `cashier@muna.test`. Passwords are
shared privately and are **never** committed. The seeding procedure will be
documented here once the database schema is merged.
