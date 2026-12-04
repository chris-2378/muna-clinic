# Backend contract and operations (Chris)

## Server Actions for screens (Nemia)

All return `ActionResult<T>` (`src/lib/actions/result.ts`): `{ ok: true, data }`
or `{ ok: false, error: { code, fieldErrors? } }`. Translate `code`; never show
`message`. Codes: `UNAUTHENTICATED`, `FORBIDDEN`, `VALIDATION`, `NOT_FOUND`,
`CONFLICT`, `INTERNAL`.

| Action (`src/lib/actions/patients.ts`) | Roles | Audit | Notes |
|---|---|---|---|
| `searchPatients(query)` | all 7 | none (Q16) | name (partial, accent-insensitive), phone (4+ digits), Muna ID; max 50 |
| `getPatient(id)` | all 7 | `view` | `NOT_FOUND` for missing or inaccessible |
| `createPatient(input, confirmMatchIds?)` | receptionist, admin | `create` | returns `{status:"duplicates", matches}` (nothing saved) or `{status:"created", id, munaId}`. To confirm "new patient", call again with **exactly** the returned match ids |
| `updatePatient(id, input)` | receptionist, admin | `update` (field names only) | replaces all editable fields |
| `printPatientCard(id)` | receptionist, admin | `print` | returns `{ id, munaId, fullName }` for the QR card |
| `listPatientVisits(id)` | all 7 | none (Q24) | empty until F2 write functions exist |

`PatientInput`: `fullName`, `sex` (free text until Q4), `dateOfBirth`
(`YYYY-MM-DD`), `phone`, `address`, optional `nextOfKinName`, `nextOfKinPhone`.
`fieldErrors` keys use these names.

Auth (`src/lib/actions/auth.ts`): `signIn` (for `useActionState`; fields
`email`, `password`, `next`), `signOut`. Page guard:
`await requireRouteRole("/patients/new")` from `src/lib/auth/session.ts` logs
the denial and redirects to `/access-denied`.

Profile (`src/lib/actions/profile.ts`): `getMyProfile()`, `setMyLanguage("en"|"fr")`.
Access log (`src/lib/actions/audit.ts`): `listAuditLogs({ userId, patientId, from, to, limit, offset })`, Admin only.
Menu: `menuFor(role)` in `src/lib/auth/nav.ts` (derived from `ROUTE_ROLES`).

### Functional pages to restyle (keep the action calls and the flows)

| Route | File | Notes |
|---|---|---|
| `/login` | `src/app/login/login-form.tsx` | `?reason=timeout` after 30 min idle |
| layout | `src/app/(app)/layout.tsx`, `src/components/language-switch.tsx` | role menu, name, language, logout |
| `/patients` | `patients/page.tsx`, `patient-search.tsx`, `src/components/qr-scanner.tsx` | QR scan runs `searchPatients` |
| `/patients/new` | `patients/new/page.tsx`, `patient-form.tsx` | duplicate list + "Confirm new patient" |
| `/patients/[id]` | `patients/[id]/page.tsx`, `print-card.tsx` | opening = `view` row; Print card = `print` row |
| `/patients/[id]/edit` | `patients/[id]/edit/page.tsx` | Reception, Admin |
| `/admin/audit` | `admin/audit/page.tsx` | Admin; filters via query string |
| `/access-denied` | `access-denied/page.tsx` | W2 |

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

## EN/FR, QR scanning and layout (integration points for Nemia)

- **Messages:** `messages/en.json`, `messages/fr.json` (same keys; next-intl-compatible
  shape and `{placeholder}` syntax). Server: `createTranslator(getMessages(user.language))`
  (`src/lib/i18n/messages.ts`). Client: `useI18n()` inside `I18nProvider`
  (`src/lib/i18n/client.tsx`), already wrapped around every signed-in page and
  the login page. Error codes translate via the `errors.<CODE>` message keys. If Nemia
  moves to next-intl, keep the JSON files and replace these two helpers.
- **Language:** signed in → profile (`setMyLanguage`); login page → `muna_lang`
  cookie (`setLoginLanguage`). Component: `src/components/language-switch.tsx`.
- **QR scanning:** `src/components/qr-scanner.tsx` (browser BarcodeDetector,
  rear camera, accepts only `SP-YYYY-NNNNN`, then runs `searchPatients`; a
  single match opens the record). Unsupported devices show a message to type
  the ID. Nemia: placement/visuals; confirm the clinic tablets run Chrome.
- **Dates:** `formatDateOnly` (DOB, DD/MM/YYYY) and `formatClinicDateTime` in `src/lib/time.ts` (L-4).
- **Responsive:** header and menu wrap, tables scroll horizontally, forms are
  full width on phones. Colours/fonts from the design card are still to be
  put into the Tailwind theme (Nemia; the design card is not in the repo).
- **French wording** in `fr.json` is a first draft: review with Eugene/clinic staff.
