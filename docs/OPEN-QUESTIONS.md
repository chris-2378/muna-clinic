# Open questions and SRS clarifications

Items here are **not approved requirements**. Each one needs a decision from
the Product Owner (Engr Eugene) before it is treated as part of the SRS, and
approved changes go into the SRS change log (SRS §16). The SRS itself
(`docs/SRS.md`) is kept unmodified.

| # | Topic | Status | Owner |
|---|-------|--------|-------|
| Q1 | Who creates the GitHub repo, Supabase project and Vercel project | Open | Chris + Eugene |
| Q2 | `patients.dob_estimated` column | Proposed, needs approval | Eugene |
| Q3 | Clinic timezone `Africa/Douala` | Proposed, needs confirmation | Eugene |
| Q4 | Allowed values for `patients.sex` | Open | Eugene |
| Q5 | Logging denied patient-access attempts | Decided by Chris, needs SRS note | Chris |
| Q6 | 30-minute inactivity timeout (FR-9.6): who builds what | Split agreed in principle | Chris + Nemia |
| Q7 | Vitals and consultations have different access rules but share a table | Open (affects F3, not Sprint 1 morning) | Chris + Eugene |
| Q8 | F4/F5 ownership and timing | Open | Eugene |
| Q9 | Server Action result shape | Proposed, needs Nemia's agreement | Chris + Nemia |

## Q1. Cloud resource ownership

SRS §14 assigns "Repo + Supabase + Vercel setup, seed data" to **Engr Eugene**.
`Agent.md` assigns creating the repo and Supabase connection to **Chris**.
Chris is resolving this with Eugene before any cloud resource is created.

## Q2. Estimated date of birth (W5)

What-if W5 says: "Estimated age field; system stores an approximate year,
flagged as estimated." SRS §9.2 lists no column for that flag.

**Proposal:** `patients.dob_estimated boolean not null default false`. When the
age is estimated, `date_of_birth` stores an approximate date and the flag is
true. Still to decide: which approximate date to store (e.g. 1 January or
1 July of the estimated year).

## Q3. Clinic timezone

**Proposal:** `Africa/Douala` (UTC+1, no daylight saving). It decides the year in
the Muna ID (FR-1.2), "today" for the queue reset (FR-2.1, W11) and displayed
times (L-4). It is defined in one place in the app (`src/lib/time.ts`) and
will be defined in one place in the database.

## Q4. Values for `sex`

FR-1.1 makes sex required but the SRS does not list the allowed values. The
schema keeps this as a check constraint (not a Postgres enum), so the list can
be changed by a small migration once confirmed. **Question:** `male`/`female`
only, or with an additional option?

## Q5. Denied access attempts (W2)

W2 says a receptionist typing a consultation URL gets "Access denied page;
RLS returns no data; attempt logged". FR-9.4 only lists view, create, update
and print.

**Decision (Chris):** denied attempts are logged as separate security events
(action such as `access_denied`), never as `view`. The log row records who,
which route or entity, and when. It must not copy any patient data. It is
written server-side only.

## Q6. Inactivity timeout (FR-9.6, W1)

- **Chris (server):** sessions inactive for more than 30 minutes are rejected
  server-side, so a session cannot be revived by reopening the tablet.
  Approach to be confirmed in `feat/f9-auth`. Supabase's own "inactivity
  timeout" setting may need a paid plan, so it is not assumed.
- **Nemia (client):** idle timer with the 5-minute warning from W1, then
  sign-out.

## Q7. Vitals vs consultations access

SRS §9.2 stores vitals in `consultations.vitals (jsonb)`, but §9.3 gives
vitals (Nurse read/write; Admin and Doctor read) different rules from
consultations (Doctor only). One row can't carry two access rules under RLS.
This needs a decision before F3 (for example, a separate table for vitals).
Not needed for this morning's scope.

## Q8. F4/F5 ownership

SRS §14 assigns F4 (lab) and F5 (pharmacy, alerts, email) to Chris. They are
not on the `Agent.md` Sprint 1 card. Assumed to follow the 9:00am scope check.

## Q9. Server Action result shape

Proposed in `src/lib/actions/result.ts`: every action returns
`{ ok: true, data } | { ok: false, error: { code, message?, fieldErrors? } }`.
Screens translate `code` (L-2). Needs Nemia's agreement before the patient
actions are built.
