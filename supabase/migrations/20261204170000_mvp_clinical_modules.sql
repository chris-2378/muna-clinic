-- =============================================================================
-- Migration 7: the clinical MVP modules (SRS 3.1, 6.3-6.7, 9.2, 9.3)
--
--   F2  queue with priority      visits.status, queue_entries.priority, call next
--   F3  consultation (light)     visit_vitals (Q7: separate from consultations,
--                                because the access rules differ), consultations,
--                                diagnoses (ICD-10 or free text), versions
--   F4  lab requests / results   lab_tests, lab_requests, lab_results
--                                (corrections keep the old row), notifications
--   F5  pharmacy                 drugs, drug_batches, stock_movements,
--                                prescriptions, items, dispensations (FEFO,
--                                one transaction), alerts (+ daily check)
--   PB  paper catch-up           downtime_sessions, paper visits, backlog
--
-- Same pattern as migrations 1-6: API roles have no table privileges; every
-- read/write goes through a SECURITY DEFINER function owned by muna_definer
-- that checks the caller's active role; RLS policies for muna_definer repeat
-- the SRS 9.3 matrix as a second layer; patient data reads/writes write
-- audit_logs rows (FR-9.4). Seeds: SRS appendices A (drugs), B (lab tests),
-- C (ICD-10) as test data (to be reviewed by the pharmacist and head of lab).
-- =============================================================================

grant create on schema private to muna_definer;
grant create on schema public  to muna_definer;

-- Fix: migration 5 added patients.dob_is_estimated, which update_patient sets.
grant update (dob_is_estimated) on table public.patients to muna_definer;

-- -----------------------------------------------------------------------------
-- 0. Helpers
-- -----------------------------------------------------------------------------
create function private.require_role(p_roles public.user_role[])
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_actor uuid := private.current_actor_id();
  v_role  public.user_role;
begin
  if v_actor is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  v_role := private.current_app_role();
  if v_role is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if not (v_role = any (p_roles)) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return v_actor;
end
$$;

-- FR-2.2: Emergency first, then the other priority flags, then everyone else.
create function private.priority_rank(p_priority text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_priority when 'emergency' then 0 when 'none' then 2 else 1 end
$$;

create function private.queue_label(p_number integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select 'A-' || lpad(p_number::text, 3, '0')
$$;

-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------

-- PB: downtime sessions (before visits, which reference them).
create table public.downtime_sessions (
  id          uuid primary key default gen_random_uuid(),
  started_at  timestamptz not null,
  ended_at    timestamptz not null,
  forms_used  integer not null check (forms_used between 0 and 10000),
  status      text not null default 'open' check (status in ('open', 'closed')),
  logged_by   uuid not null references public.profiles (id) on delete restrict,
  closed_at   timestamptz,
  created_at  timestamptz not null default now(),
  constraint downtime_sessions_times check (ended_at >= started_at)
);

-- F2: visit status (FR-2.3) and paper link (PB-4).
alter table public.visits
  add column status text not null default 'waiting'
    check (status in ('waiting', 'vitals_done', 'in_consultation', 'waiting_for_lab', 'done', 'no_show', 'cancelled')),
  add column downtime_session_id uuid references public.downtime_sessions (id) on delete restrict,
  add column updated_at timestamptz not null default now(),
  add constraint visits_paper_session check ((source = 'paper') = (downtime_session_id is not null));

alter table public.queue_entries
  add column priority text not null default 'none'
    check (priority in ('none', 'emergency', 'pregnant', 'elderly', 'child_under_5'));

-- F3: vitals (Nurse writes; Nurse, Doctor, Admin read: SRS 9.3).
create table public.visit_vitals (
  id           uuid primary key default gen_random_uuid(),
  visit_id     uuid not null unique references public.visits (id) on delete restrict,
  patient_id   uuid not null references public.patients (id) on delete restrict,
  temp_c       numeric(4,1) check (temp_c between 25 and 45),
  bp_sys       integer check (bp_sys between 40 and 300),
  bp_dia       integer check (bp_dia between 20 and 200),
  pulse        integer check (pulse between 20 and 250),
  resp_rate    integer check (resp_rate between 4 and 80),
  weight_kg    numeric(5,1) check (weight_kg between 0.3 and 400),
  spo2         integer check (spo2 between 30 and 100),
  recorded_by  uuid not null references public.profiles (id) on delete restrict,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint visit_vitals_some_value check (num_nonnulls(temp_c, bp_sys, bp_dia, pulse, resp_rate, weight_kg, spo2) > 0),
  constraint visit_vitals_bp_pair check ((bp_sys is null) = (bp_dia is null))
);

create table public.icd10_codes (
  code      text primary key,
  label_en  text not null,
  label_fr  text not null
);

create table public.consultations (
  id            uuid primary key default gen_random_uuid(),
  visit_id      uuid not null unique references public.visits (id) on delete restrict,
  patient_id    uuid not null references public.patients (id) on delete restrict,
  doctor_id     uuid not null references public.profiles (id) on delete restrict,
  symptoms      text not null default '' check (length(symptoms) <= 5000),
  notes         text not null default '' check (length(notes) <= 10000),
  status        text not null default 'draft' check (status in ('draft', 'final')),
  finalized_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.consultation_diagnoses (
  id               uuid primary key default gen_random_uuid(),
  consultation_id  uuid not null references public.consultations (id) on delete cascade,
  icd10_code       text references public.icd10_codes (code) on delete restrict,
  free_text        text check (length(free_text) <= 300),
  created_at       timestamptz not null default now(),
  constraint consultation_diagnoses_code_or_text check (icd10_code is not null or btrim(coalesce(free_text, '')) <> '')
);

-- FR-3.5: the content before each amendment of a final consultation.
create table public.consultation_versions (
  id               uuid primary key default gen_random_uuid(),
  consultation_id  uuid not null references public.consultations (id) on delete restrict,
  version          integer not null,
  symptoms         text not null,
  notes            text not null,
  diagnoses        jsonb not null,
  saved_by         uuid not null references public.profiles (id) on delete restrict,
  created_at       timestamptz not null default now(),
  unique (consultation_id, version)
);

-- F4
create table public.lab_tests (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique,
  name_en       text not null,
  name_fr       text not null,
  result_type   text not null check (result_type in ('numeric', 'pos_neg', 'text')),
  unit          text,
  normal_min    numeric,
  normal_max    numeric,
  normal_value  text check (normal_value in ('positive', 'negative')),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);

create table public.lab_requests (
  id               uuid primary key default gen_random_uuid(),
  visit_id         uuid not null references public.visits (id) on delete restrict,
  patient_id       uuid not null references public.patients (id) on delete restrict,
  test_id          uuid not null references public.lab_tests (id) on delete restrict,
  requested_by     uuid not null references public.profiles (id) on delete restrict,
  priority         text not null default 'normal' check (priority in ('normal', 'urgent')),
  status           text not null default 'requested'
                     check (status in ('requested', 'sample_taken', 'result_ready', 'reviewed', 'cancelled')),
  cancel_reason    text check (length(cancel_reason) <= 300),
  sample_taken_at  timestamptz,
  sample_taken_by  uuid references public.profiles (id) on delete restrict,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index lab_requests_status on public.lab_requests (status, priority, created_at);
create index lab_requests_patient on public.lab_requests (patient_id, created_at desc);

-- FR-4.6: never deleted; a correction adds a row and marks the old one not current.
create table public.lab_results (
  id                 uuid primary key default gen_random_uuid(),
  lab_request_id     uuid not null references public.lab_requests (id) on delete restrict,
  value              text not null check (btrim(value) <> '' and length(value) <= 2000),
  is_abnormal        boolean not null default false,
  file_path          text check (file_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|pdf)$'),
  entered_by         uuid not null references public.profiles (id) on delete restrict,
  correction_of      uuid references public.lab_results (id) on delete restrict,
  correction_reason  text check (length(correction_reason) <= 300),
  is_current         boolean not null default true,
  reviewed_by        uuid references public.profiles (id) on delete restrict,
  reviewed_at        timestamptz,
  created_at         timestamptz not null default now(),
  constraint lab_results_correction_reason check ((correction_of is null) = (correction_reason is null))
);
create unique index lab_results_one_current on public.lab_results (lab_request_id) where is_current;

-- FR-4.5: in-app notifications (doctor).
create table public.notifications (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles (id) on delete restrict,
  kind            text not null check (kind in ('lab_result', 'lab_abnormal', 'lab_corrected')),
  patient_id      uuid references public.patients (id) on delete restrict,
  lab_request_id  uuid references public.lab_requests (id) on delete restrict,
  read_at         timestamptz,
  created_at      timestamptz not null default now()
);
create index notifications_user on public.notifications (user_id, read_at, created_at desc);

-- F5
create table public.drugs (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (btrim(name) <> '' and length(name) <= 120),
  generic_name   text check (length(generic_name) <= 120),
  form           text not null check (form in ('tablet', 'capsule', 'syrup', 'suspension', 'injection', 'infusion', 'sachet', 'inhaler', 'cream')),
  strength       text not null check (btrim(strength) <> '' and length(strength) <= 60),
  base_unit      text not null check (btrim(base_unit) <> '' and length(base_unit) <= 30),
  pack_size      integer not null check (pack_size between 1 and 100000),
  reorder_level  integer not null default 0 check (reorder_level between 0 and 10000000),
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (name, form, strength)
);

create table public.drug_batches (
  id           uuid primary key default gen_random_uuid(),
  drug_id      uuid not null references public.drugs (id) on delete restrict,
  batch_no     text not null check (btrim(batch_no) <> '' and length(batch_no) <= 60),
  expiry_date  date not null,
  qty_units    integer not null default 0 check (qty_units >= 0),
  created_at   timestamptz not null default now(),
  unique (drug_id, batch_no)
);
create index drug_batches_fefo on public.drug_batches (drug_id, expiry_date, created_at);

create table public.prescriptions (
  id               uuid primary key default gen_random_uuid(),
  consultation_id  uuid not null references public.consultations (id) on delete restrict,
  visit_id         uuid not null references public.visits (id) on delete restrict,
  patient_id       uuid not null references public.patients (id) on delete restrict,
  prescribed_by    uuid not null references public.profiles (id) on delete restrict,
  status           text not null default 'pending' check (status in ('pending', 'partly_dispensed', 'dispensed', 'cancelled')),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table public.prescription_items (
  id               uuid primary key default gen_random_uuid(),
  prescription_id  uuid not null references public.prescriptions (id) on delete restrict,
  drug_id          uuid not null references public.drugs (id) on delete restrict,
  dose             text not null check (btrim(dose) <> '' and length(dose) <= 60),
  frequency        text not null check (btrim(frequency) <> '' and length(frequency) <= 60),
  duration_days    integer not null check (duration_days between 1 and 365),
  quantity_units   integer not null check (quantity_units between 1 and 100000),
  dispensed_units  integer not null default 0,
  created_at       timestamptz not null default now(),
  constraint prescription_items_dispensed check (dispensed_units between 0 and quantity_units)
);

create table public.stock_movements (
  id                    uuid primary key default gen_random_uuid(),
  batch_id              uuid not null references public.drug_batches (id) on delete restrict,
  drug_id               uuid not null references public.drugs (id) on delete restrict,
  type                  text not null check (type in ('receive', 'dispense', 'adjust', 'expire', 'return')),
  qty_units             integer not null check (qty_units <> 0),
  reason                text check (length(reason) <= 300),
  user_id               uuid not null references public.profiles (id) on delete restrict,
  prescription_item_id  uuid references public.prescription_items (id) on delete restrict,
  created_at            timestamptz not null default now()
);

create table public.dispensations (
  id                    uuid primary key default gen_random_uuid(),
  prescription_item_id  uuid not null references public.prescription_items (id) on delete restrict,
  batch_id              uuid not null references public.drug_batches (id) on delete restrict,
  qty_units             integer not null check (qty_units > 0),
  pharmacist_id         uuid not null references public.profiles (id) on delete restrict,
  created_at            timestamptz not null default now()
);

create table public.alerts (
  id               uuid primary key default gen_random_uuid(),
  drug_id          uuid not null references public.drugs (id) on delete restrict,
  batch_id         uuid references public.drug_batches (id) on delete restrict,
  type             text not null check (type in ('low_stock', 'expiring', 'expired', 'out_of_stock')),
  severity         text not null check (severity in ('info', 'warning', 'high', 'critical')),
  status           text not null default 'open' check (status in ('open', 'acknowledged', 'resolved')),
  note             text check (length(note) <= 500),
  acknowledged_by  uuid references public.profiles (id) on delete restrict,
  acknowledged_at  timestamptz,
  resolved_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
-- FR-5.19: one unresolved alert per type and drug/batch.
create unique index alerts_one_unresolved
  on public.alerts (type, drug_id, coalesce(batch_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where status <> 'resolved';

-- -----------------------------------------------------------------------------
-- 2. Integrity triggers
-- -----------------------------------------------------------------------------
create function private.tg_lab_results_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id or new.lab_request_id is distinct from old.lab_request_id
     or new.value is distinct from old.value or new.is_abnormal is distinct from old.is_abnormal
     or new.file_path is distinct from old.file_path or new.entered_by is distinct from old.entered_by
     or new.correction_of is distinct from old.correction_of
     or new.correction_reason is distinct from old.correction_reason
     or new.created_at is distinct from old.created_at
     or (new.is_current and not old.is_current) then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'lab results cannot be changed; correct them instead';
  end if;
  return new;
end
$$;
create trigger lab_results_guard before update on public.lab_results
  for each row execute function private.tg_lab_results_guard();

create function private.tg_consultations_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id or new.visit_id is distinct from old.visit_id
     or new.patient_id is distinct from old.patient_id or new.doctor_id is distinct from old.doctor_id
     or new.created_at is distinct from old.created_at then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'consultation identity cannot be changed';
  end if;
  new.updated_at := now();
  return new;
end
$$;
create trigger consultations_guard before update on public.consultations
  for each row execute function private.tg_consultations_guard();

-- -----------------------------------------------------------------------------
-- 3. F2 queue
-- -----------------------------------------------------------------------------
drop function public.list_queue(date);

-- FR-2.1, FR-2.2, FR-2.5. Receptionist and Admin.
create function public.queue_add(p_patient_id uuid, p_priority text default 'none')
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor  uuid;
  v_today  date := private.clinic_today();
  v_label  text;
  v_number integer;
  v_visit  uuid;
  v_entry  uuid;
begin
  v_actor := private.require_role(array['receptionist', 'admin']::public.user_role[]);
  if p_priority is null or p_priority not in ('none', 'emergency', 'pregnant', 'elderly', 'child_under_5') then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'priority';
  end if;
  if not exists (select 1 from public.patients p where p.id = p_patient_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;

  perform pg_advisory_xact_lock(hashtext('muna.queue.' || v_today::text));

  select private.queue_label(q.number) into v_label
    from public.queue_entries q join public.visits v on v.id = q.visit_id
   where q.patient_id = p_patient_id
     and v.source = 'live'
     and v.status in ('waiting', 'vitals_done', 'in_consultation', 'waiting_for_lab')
   limit 1;
  if v_label is not null then
    return jsonb_build_object('status', 'already', 'label', v_label);
  end if;

  select coalesce(max(q.number), 0) + 1 into v_number from public.queue_entries q where q.queue_date = v_today;
  if v_number > 999 then
    raise exception 'QUEUE_FULL' using errcode = '54000';
  end if;

  insert into public.visits (patient_id, visit_date, source, created_by, status)
  values (p_patient_id, v_today, 'live', v_actor, 'waiting')
  returning id into v_visit;
  insert into public.queue_entries (visit_id, patient_id, queue_date, number, priority)
  values (v_visit, p_patient_id, v_today, v_number, p_priority)
  returning id into v_entry;

  perform private.write_audit(v_actor, 'create', 'visit', v_visit, p_patient_id,
                              jsonb_build_object('queue_label', private.queue_label(v_number), 'priority', p_priority));
  return jsonb_build_object('status', 'added', 'visit_id', v_visit, 'label', private.queue_label(v_number));
end
$$;

-- FR-2.2 / nurse marks priority. Receptionist, Nurse, Admin.
create function public.queue_set_priority(p_visit_id uuid, p_priority text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor   uuid;
  v_patient uuid;
begin
  v_actor := private.require_role(array['receptionist', 'nurse', 'admin']::public.user_role[]);
  if p_priority is null or p_priority not in ('none', 'emergency', 'pregnant', 'elderly', 'child_under_5') then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'priority';
  end if;
  update public.queue_entries q set priority = p_priority
   where q.visit_id = p_visit_id
     and exists (select 1 from public.visits v where v.id = q.visit_id
                  and v.status in ('waiting', 'vitals_done'))
  returning q.patient_id into v_patient;
  if v_patient is null then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  perform private.write_audit(v_actor, 'update', 'queue_entry', p_visit_id, v_patient,
                              jsonb_build_object('priority', p_priority));
end
$$;

-- FR-2.3 status changes that are not vitals or call-next:
--   no_show / cancelled (W8): from waiting or vitals_done; Receptionist, Nurse, Doctor, Admin.
--   done: from in_consultation or waiting_for_lab; Doctor.
--   in_consultation: back from waiting_for_lab (lab results in); Doctor.
create function public.visit_set_status(p_visit_id uuid, p_status text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_role  public.user_role;
  v       public.visits%rowtype;
begin
  v_actor := private.require_role(array['receptionist', 'nurse', 'doctor', 'admin']::public.user_role[]);
  v_role := private.current_app_role();
  select * into v from public.visits x where x.id = p_visit_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;

  if p_status in ('no_show', 'cancelled') and v.status in ('waiting', 'vitals_done') then
    null;
  elsif p_status = 'done' and v.status in ('in_consultation', 'waiting_for_lab') and v_role = 'doctor' then
    null;
  elsif p_status = 'in_consultation' and v.status = 'waiting_for_lab' and v_role = 'doctor' then
    null;
  else
    raise exception 'VALIDATION' using errcode = '22023', detail = 'status';
  end if;

  update public.visits x set status = p_status, updated_at = now() where x.id = v.id;
  perform private.write_audit(v_actor, 'update', 'visit', v.id, v.patient_id,
                              jsonb_build_object('status', jsonb_build_object('old', v.status, 'new', p_status)));
end
$$;

-- FR-2.4, W10: the highest-priority, longest-waiting patient with vitals done.
-- SKIP LOCKED: two doctors pressing at once get two different patients.
create function public.queue_call_next()
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  r       record;
begin
  v_actor := private.require_role(array['doctor']::public.user_role[]);
  select v.id as visit_id, v.patient_id, q.id as entry_id into r
    from public.visits v join public.queue_entries q on q.visit_id = v.id
   where v.status = 'vitals_done' and v.source = 'live'
   order by private.priority_rank(q.priority), q.created_at
   limit 1
   for update of v, q skip locked;
  if not found then
    return null;
  end if;

  update public.visits x set status = 'in_consultation', updated_at = now() where x.id = r.visit_id;
  update public.queue_entries x set called_by = v_actor, called_at = now() where x.id = r.entry_id;
  perform private.write_audit(v_actor, 'update', 'visit', r.visit_id, r.patient_id,
                              jsonb_build_object('status', jsonb_build_object('old', 'vitals_done', 'new', 'in_consultation')));
  return r.visit_id;
end
$$;

-- FR-2.2, FR-2.7, W11: today's queue plus any earlier visit still open.
-- Every active role reads the queue (SRS 9.3). Names and IDs only.
create function public.list_queue(p_date date default null)
returns table (
  visit_id        uuid,
  patient_id      uuid,
  muna_id         text,
  full_name       text,
  queue_label     text,
  queue_date      date,
  priority        text,
  status          text,
  created_at      timestamptz,
  called_at       timestamptz,
  called_by       uuid,
  called_by_name  text,
  has_vitals      boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_day date := coalesce(p_date, private.clinic_today());
begin
  perform private.require_app_role();
  return query
    select v.id, p.id, p.muna_id, p.full_name, private.queue_label(q.number), q.queue_date, q.priority,
           v.status, q.created_at, q.called_at, q.called_by, d.full_name,
           exists (select 1 from public.visit_vitals vv where vv.visit_id = v.id)
      from public.queue_entries q
      join public.visits v on v.id = q.visit_id
      join public.patients p on p.id = q.patient_id
      left join public.profiles d on d.id = q.called_by
     where q.queue_date = v_day
        or (q.queue_date < v_day and v.status in ('waiting', 'vitals_done', 'in_consultation', 'waiting_for_lab'))
     order by (v.status in ('done', 'no_show', 'cancelled')), private.priority_rank(q.priority), q.created_at;
end
$$;

drop function public.list_patient_visits(uuid);

create function public.list_patient_visits(p_patient_id uuid)
returns table (
  id           uuid,
  visit_date   date,
  source       text,
  status       text,
  queue_label  text,
  occurred_at  timestamptz,
  created_at   timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform private.require_app_role();
  return query
    select v.id, v.visit_date, v.source, v.status,
           (select private.queue_label(q.number) from public.queue_entries q where q.visit_id = v.id),
           v.occurred_at, v.created_at
      from public.visits v
     where v.patient_id = p_patient_id
     order by v.occurred_at desc
     limit 100;
end
$$;

-- -----------------------------------------------------------------------------
-- 4. F3 vitals and consultation
-- -----------------------------------------------------------------------------

-- One visit with its patient, for the vitals and consultation screens.
-- Nurse, Doctor, Admin (vitals included); writes a 'view' row.
create function public.visit_context(p_visit_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v       public.visits%rowtype;
  p       public.patients%rowtype;
  q       public.queue_entries%rowtype;
  vv      public.visit_vitals%rowtype;
begin
  v_actor := private.require_role(array['nurse', 'doctor', 'admin']::public.user_role[]);
  select * into v from public.visits x where x.id = p_visit_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  select * into p from public.patients x where x.id = v.patient_id;
  select * into q from public.queue_entries x where x.visit_id = v.id;
  select * into vv from public.visit_vitals x where x.visit_id = v.id;

  perform private.write_audit(v_actor, 'view', 'visit', v.id, v.patient_id, '{}'::jsonb);
  return jsonb_build_object(
    'visit', jsonb_build_object('id', v.id, 'status', v.status, 'source', v.source, 'visit_date', v.visit_date,
                                'occurred_at', v.occurred_at,
                                'queue_label', case when q.id is null then null else private.queue_label(q.number) end,
                                'priority', q.priority),
    'patient', jsonb_build_object('id', p.id, 'muna_id', p.muna_id, 'full_name', p.full_name, 'sex', p.sex,
                                  'date_of_birth', p.date_of_birth, 'dob_is_estimated', p.dob_is_estimated),
    'vitals', case when vv.id is null then null else jsonb_build_object(
                'temp_c', vv.temp_c, 'bp_sys', vv.bp_sys, 'bp_dia', vv.bp_dia, 'pulse', vv.pulse,
                'resp_rate', vv.resp_rate, 'weight_kg', vv.weight_kg, 'spo2', vv.spo2,
                'updated_at', vv.updated_at) end
  );
end
$$;

-- FR-3.1. Nurse. Records or corrects the visit's vitals; Waiting -> Vitals done.
create function public.record_vitals(
  p_visit_id  uuid,
  p_temp_c    numeric,
  p_bp_sys    integer,
  p_bp_dia    integer,
  p_pulse     integer,
  p_resp_rate integer,
  p_weight_kg numeric,
  p_spo2      integer
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor  uuid;
  v        public.visits%rowtype;
  v_exists boolean;
begin
  v_actor := private.require_role(array['nurse']::public.user_role[]);
  select * into v from public.visits x where x.id = p_visit_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  if v.status in ('no_show', 'cancelled') then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'status';
  end if;
  if num_nonnulls(p_temp_c, p_bp_sys, p_bp_dia, p_pulse, p_resp_rate, p_weight_kg, p_spo2) = 0 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'vitals';
  end if;

  v_exists := exists (select 1 from public.visit_vitals x where x.visit_id = v.id);
  begin
    insert into public.visit_vitals as t (visit_id, patient_id, temp_c, bp_sys, bp_dia, pulse, resp_rate, weight_kg, spo2, recorded_by)
    values (v.id, v.patient_id, p_temp_c, p_bp_sys, p_bp_dia, p_pulse, p_resp_rate, p_weight_kg, p_spo2, v_actor)
    on conflict (visit_id) do update
      set temp_c = excluded.temp_c, bp_sys = excluded.bp_sys, bp_dia = excluded.bp_dia, pulse = excluded.pulse,
          resp_rate = excluded.resp_rate, weight_kg = excluded.weight_kg, spo2 = excluded.spo2,
          recorded_by = excluded.recorded_by, updated_at = now();
  exception
    when check_violation then
      raise exception 'VALIDATION' using errcode = '22023', detail = 'vitals_range';
  end;

  if v.status = 'waiting' then
    update public.visits x set status = 'vitals_done', updated_at = now() where x.id = v.id;
  end if;
  perform private.write_audit(v_actor, case when v_exists then 'update' else 'create' end, 'vitals', v.id, v.patient_id, '{}'::jsonb);
end
$$;

create function public.icd10_search(p_query text)
returns table (code text, label_en text, label_fr text)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_q text := private.normalize_text(p_query);
begin
  perform private.require_role(array['doctor']::public.user_role[]);
  return query
    select c.code, c.label_en, c.label_fr from public.icd10_codes c
     where v_q is null
        or lower(c.code) like lower(btrim(p_query)) || '%'
        or private.normalize_text(c.label_en) like '%' || v_q || '%'
        or private.normalize_text(c.label_fr) like '%' || v_q || '%'
     order by c.code
     limit 30;
end
$$;

-- The consultation of a visit (Doctor only, SRS 9.3); writes a 'view' row.
create function public.consultation_get(p_visit_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  c       public.consultations%rowtype;
  v_patient uuid;
begin
  v_actor := private.require_role(array['doctor']::public.user_role[]);
  select x.patient_id into v_patient from public.visits x where x.id = p_visit_id;
  if v_patient is null then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  select * into c from public.consultations x where x.visit_id = p_visit_id;
  if c.id is null then
    return jsonb_build_object('consultation', null, 'diagnoses', '[]'::jsonb, 'can_edit', true, 'versions', 0);
  end if;
  perform private.write_audit(v_actor, 'view', 'consultation', c.id, v_patient, '{}'::jsonb);
  return jsonb_build_object(
    'consultation', jsonb_build_object('id', c.id, 'symptoms', c.symptoms, 'notes', c.notes, 'status', c.status,
                                       'doctor_id', c.doctor_id, 'updated_at', c.updated_at,
                                       'doctor_name', (select d.full_name from public.profiles d where d.id = c.doctor_id)),
    'diagnoses', coalesce((select jsonb_agg(jsonb_build_object('code', d.icd10_code, 'text', d.free_text,
                                  'label_en', i.label_en, 'label_fr', i.label_fr) order by d.created_at)
                             from public.consultation_diagnoses d left join public.icd10_codes i on i.code = d.icd10_code
                            where d.consultation_id = c.id), '[]'::jsonb),
    'can_edit', c.doctor_id = v_actor,
    'versions', (select count(*) from public.consultation_versions x where x.consultation_id = c.id)
  );
end
$$;

-- FR-3.2, FR-3.5, FR-3.6, PB-6. Doctor. Saves the draft (autosave) or the
-- final note. Only the author may change it; amending a final note keeps the
-- previous version. p_outcome on finalize: 'done' or 'waiting_for_lab'.
create function public.consultation_save(
  p_visit_id  uuid,
  p_symptoms  text,
  p_notes     text,
  p_diagnoses jsonb,
  p_finalize  boolean default false,
  p_outcome   text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor   uuid;
  v         public.visits%rowtype;
  c         public.consultations%rowtype;
  d         jsonb;
  v_code    text;
  v_text    text;
  v_old_dx  jsonb;
  v_new_dx  jsonb := '[]'::jsonb;
  v_changed boolean;
begin
  v_actor := private.require_role(array['doctor']::public.user_role[]);
  select * into v from public.visits x where x.id = p_visit_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  if not (v.source = 'paper' or v.status in ('in_consultation', 'waiting_for_lab', 'done')) then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'status';
  end if;
  if length(coalesce(p_symptoms, '')) > 5000 or length(coalesce(p_notes, '')) > 10000 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'notes';
  end if;
  if p_finalize and coalesce(p_outcome, '') not in ('done', 'waiting_for_lab') then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'outcome';
  end if;

  -- Validate and normalise the diagnoses: [{code, text}], at most 10.
  if p_diagnoses is null or jsonb_typeof(p_diagnoses) <> 'array' or jsonb_array_length(p_diagnoses) > 10 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'diagnoses';
  end if;
  for d in select * from jsonb_array_elements(p_diagnoses) loop
    v_code := nullif(btrim(coalesce(d ->> 'code', '')), '');
    v_text := nullif(btrim(coalesce(d ->> 'text', '')), '');
    if (v_code is null and v_text is null) or length(coalesce(v_text, '')) > 300
       or (v_code is not null and not exists (select 1 from public.icd10_codes i where i.code = v_code)) then
      raise exception 'VALIDATION' using errcode = '22023', detail = 'diagnoses';
    end if;
    v_new_dx := v_new_dx || jsonb_build_array(jsonb_build_object('code', v_code, 'text', v_text));
  end loop;

  select * into c from public.consultations x where x.visit_id = v.id for update;
  if c.id is null then
    insert into public.consultations (visit_id, patient_id, doctor_id, symptoms, notes)
    values (v.id, v.patient_id, v_actor, coalesce(p_symptoms, ''), coalesce(p_notes, ''))
    returning * into c;
    perform private.write_audit(v_actor, 'create', 'consultation', c.id, v.patient_id, '{}'::jsonb);
    v_old_dx := '[]'::jsonb;
    v_changed := true;
  else
    if c.doctor_id <> v_actor then
      raise exception 'FORBIDDEN' using errcode = '42501', detail = 'not_author';
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('code', x.icd10_code, 'text', x.free_text) order by x.created_at), '[]'::jsonb)
      into v_old_dx from public.consultation_diagnoses x where x.consultation_id = c.id;
    v_changed := c.symptoms is distinct from coalesce(p_symptoms, '') or c.notes is distinct from coalesce(p_notes, '')
                 or v_old_dx is distinct from v_new_dx;
    if v_changed and c.status = 'final' then
      insert into public.consultation_versions (consultation_id, version, symptoms, notes, diagnoses, saved_by)
      values (c.id, (select count(*) + 1 from public.consultation_versions x where x.consultation_id = c.id),
              c.symptoms, c.notes, v_old_dx, v_actor);
    end if;
    if v_changed then
      update public.consultations x set symptoms = coalesce(p_symptoms, ''), notes = coalesce(p_notes, '')
       where x.id = c.id;
      perform private.write_audit(v_actor, 'update', 'consultation', c.id, v.patient_id,
                                  jsonb_build_object('amended_final', c.status = 'final'));
    end if;
  end if;

  if v_changed then
    delete from public.consultation_diagnoses x where x.consultation_id = c.id;
    insert into public.consultation_diagnoses (consultation_id, icd10_code, free_text)
    select c.id, nullif(e ->> 'code', ''), nullif(e ->> 'text', '') from jsonb_array_elements(v_new_dx) e;
  end if;

  if p_finalize then
    update public.consultations x set status = 'final', finalized_at = coalesce(x.finalized_at, now()) where x.id = c.id;
    if v.source = 'live' and v.status in ('in_consultation', 'waiting_for_lab') and v.status <> p_outcome then
      update public.visits x set status = p_outcome, updated_at = now() where x.id = v.id;
      perform private.write_audit(v_actor, 'update', 'visit', v.id, v.patient_id,
                                  jsonb_build_object('status', jsonb_build_object('old', v.status, 'new', p_outcome)));
    end if;
  end if;
  return jsonb_build_object('status', 'saved', 'consultation_id', c.id, 'changed', v_changed);
end
$$;

-- FR-3.3. Doctor. Past visits with diagnoses and vitals, lab results and
-- prescriptions, newest first. Writes one 'view' row.
create function public.patient_clinical_summary(p_patient_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
begin
  v_actor := private.require_role(array['doctor']::public.user_role[]);
  if not exists (select 1 from public.patients p where p.id = p_patient_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  perform private.write_audit(v_actor, 'view', 'consultation', null, p_patient_id, jsonb_build_object('summary', true));
  return jsonb_build_object(
    'visits', coalesce((
      select jsonb_agg(x order by x.occurred_at desc) from (
        select v.id, v.visit_date, v.status, v.source, v.occurred_at,
               (select jsonb_agg(jsonb_build_object('code', d.icd10_code, 'text', d.free_text,
                                                    'label_en', i.label_en, 'label_fr', i.label_fr))
                  from public.consultations c
                  join public.consultation_diagnoses d on d.consultation_id = c.id
                  left join public.icd10_codes i on i.code = d.icd10_code
                 where c.visit_id = v.id) as diagnoses,
               (select jsonb_build_object('temp_c', vv.temp_c, 'bp_sys', vv.bp_sys, 'bp_dia', vv.bp_dia,
                                          'pulse', vv.pulse, 'resp_rate', vv.resp_rate,
                                          'weight_kg', vv.weight_kg, 'spo2', vv.spo2)
                  from public.visit_vitals vv where vv.visit_id = v.id) as vitals
          from public.visits v where v.patient_id = p_patient_id
         order by v.occurred_at desc limit 20) x), '[]'::jsonb),
    'labs', coalesce((
      select jsonb_agg(x order by x.created_at desc) from (
        select r.id, r.visit_id, r.status, r.priority, r.created_at, t.name_en, t.name_fr, t.unit,
               res.id as result_id, res.value, res.is_abnormal, res.created_at as result_at,
               res.file_path is not null as has_file, res.reviewed_at
          from public.lab_requests r
          join public.lab_tests t on t.id = r.test_id
          left join public.lab_results res on res.lab_request_id = r.id and res.is_current
         where r.patient_id = p_patient_id
         order by r.created_at desc limit 50) x), '[]'::jsonb),
    'prescriptions', coalesce((
      select jsonb_agg(x order by x.created_at desc) from (
        select pr.id, pr.visit_id, pr.status, pr.created_at,
               (select jsonb_agg(jsonb_build_object('drug', dr.name, 'strength', dr.strength, 'form', dr.form,
                                                    'dose', it.dose, 'frequency', it.frequency,
                                                    'duration_days', it.duration_days,
                                                    'quantity_units', it.quantity_units,
                                                    'dispensed_units', it.dispensed_units, 'base_unit', dr.base_unit))
                  from public.prescription_items it join public.drugs dr on dr.id = it.drug_id
                 where it.prescription_id = pr.id) as items
          from public.prescriptions pr where pr.patient_id = p_patient_id
         order by pr.created_at desc limit 20) x), '[]'::jsonb)
  );
end
$$;

-- -----------------------------------------------------------------------------
-- 5. F4 lab
-- -----------------------------------------------------------------------------
create function public.lab_tests_list()
returns table (id uuid, code text, name_en text, name_fr text, result_type text, unit text,
               normal_min numeric, normal_max numeric, normal_value text)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform private.require_role(array['doctor', 'lab_tech', 'admin']::public.user_role[]);
  return query select t.id, t.code, t.name_en, t.name_fr, t.result_type, t.unit, t.normal_min, t.normal_max, t.normal_value
                 from public.lab_tests t where t.is_active order by t.name_en;
end
$$;

-- FR-4.1. Doctor.
create function public.lab_request_tests(p_visit_id uuid, p_test_ids uuid[], p_priority text default 'normal')
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v       public.visits%rowtype;
  v_test  uuid;
  v_id    uuid;
  v_count integer := 0;
begin
  v_actor := private.require_role(array['doctor']::public.user_role[]);
  if p_priority is null or p_priority not in ('normal', 'urgent') then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'priority';
  end if;
  if p_test_ids is null or cardinality(p_test_ids) = 0 or cardinality(p_test_ids) > 20 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'tests';
  end if;
  select * into v from public.visits x where x.id = p_visit_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  if v.status in ('no_show', 'cancelled') then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'status';
  end if;
  foreach v_test in array (select array_agg(distinct t) from unnest(p_test_ids) t) loop
    if not exists (select 1 from public.lab_tests t where t.id = v_test and t.is_active) then
      raise exception 'VALIDATION' using errcode = '22023', detail = 'tests';
    end if;
    insert into public.lab_requests (visit_id, patient_id, test_id, requested_by, priority)
    values (v.id, v.patient_id, v_test, v_actor, p_priority) returning id into v_id;
    perform private.write_audit(v_actor, 'create', 'lab_request', v_id, v.patient_id,
                                jsonb_build_object('priority', p_priority));
    v_count := v_count + 1;
  end loop;
  return v_count;
end
$$;

-- FR-4.2. Lab Technician: open requests (urgent first, oldest first) and
-- today's finished results (for corrections).
create function public.lab_worklist()
returns table (
  request_id        uuid,
  patient_id        uuid,
  muna_id           text,
  full_name         text,
  test_name_en      text,
  test_name_fr      text,
  result_type       text,
  unit              text,
  normal_min        numeric,
  normal_max        numeric,
  priority          text,
  status            text,
  created_at        timestamptz,
  sample_taken_at   timestamptz,
  result_id         uuid,
  result_value      text,
  is_abnormal       boolean,
  has_file          boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform private.require_role(array['lab_tech']::public.user_role[]);
  return query
    select r.id, p.id, p.muna_id, p.full_name, t.name_en, t.name_fr, t.result_type, t.unit, t.normal_min, t.normal_max,
           r.priority, r.status, r.created_at, r.sample_taken_at, res.id, res.value, res.is_abnormal,
           res.file_path is not null
      from public.lab_requests r
      join public.lab_tests t on t.id = r.test_id
      join public.patients p on p.id = r.patient_id
      left join public.lab_results res on res.lab_request_id = r.id and res.is_current
     where r.status in ('requested', 'sample_taken')
        or (r.status in ('result_ready', 'reviewed') and r.updated_at >= now() - interval '2 days')
     order by (r.status not in ('requested', 'sample_taken')), (r.priority <> 'urgent'), r.created_at
     limit 300;
end
$$;

create function public.lab_mark_sample(p_request_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor   uuid;
  v_patient uuid;
begin
  v_actor := private.require_role(array['lab_tech']::public.user_role[]);
  update public.lab_requests r
     set status = 'sample_taken', sample_taken_at = now(), sample_taken_by = v_actor, updated_at = now()
   where r.id = p_request_id and r.status = 'requested'
  returning r.patient_id into v_patient;
  if v_patient is null then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'status';
  end if;
  perform private.write_audit(v_actor, 'update', 'lab_request', p_request_id, v_patient,
                              jsonb_build_object('status', 'sample_taken'));
end
$$;

-- Abnormal flag (FR-4.5) for a value of a test.
create function private.lab_is_abnormal(p_test_id uuid, p_value text)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  t   public.lab_tests%rowtype;
  v_n numeric;
begin
  select * into t from public.lab_tests x where x.id = p_test_id;
  if t.result_type = 'numeric' then
    begin
      v_n := replace(btrim(p_value), ',', '.')::numeric;
    exception when others then
      raise exception 'VALIDATION' using errcode = '22023', detail = 'value';
    end;
    return (t.normal_min is not null and v_n < t.normal_min) or (t.normal_max is not null and v_n > t.normal_max);
  elsif t.result_type = 'pos_neg' then
    if lower(btrim(p_value)) not in ('positive', 'negative') then
      raise exception 'VALIDATION' using errcode = '22023', detail = 'value';
    end if;
    return t.normal_value is not null and lower(btrim(p_value)) <> t.normal_value;
  end if;
  return false;
end
$$;

-- FR-4.4, FR-4.5. Lab Technician. p_file_path: uploaded by the server to the
-- private bucket "lab-results" as "<request id>/<uuid>.<ext>".
create function public.lab_enter_result(p_request_id uuid, p_value text, p_file_path text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor    uuid;
  r          public.lab_requests%rowtype;
  v_abnormal boolean;
  v_value    text := btrim(coalesce(p_value, ''));
  v_id       uuid;
begin
  v_actor := private.require_role(array['lab_tech']::public.user_role[]);
  select * into r from public.lab_requests x where x.id = p_request_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  if r.status not in ('requested', 'sample_taken') then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'status';
  end if;
  if v_value = '' or length(v_value) > 2000 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'value';
  end if;
  if p_file_path is not null and split_part(p_file_path, '/', 1) <> r.id::text then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'file';
  end if;
  v_abnormal := private.lab_is_abnormal(r.test_id, v_value);
  if (select t.result_type from public.lab_tests t where t.id = r.test_id) = 'pos_neg' then
    v_value := lower(v_value);
  end if;

  insert into public.lab_results (lab_request_id, value, is_abnormal, file_path, entered_by)
  values (r.id, v_value, v_abnormal, p_file_path, v_actor) returning id into v_id;
  update public.lab_requests x set status = 'result_ready', updated_at = now(),
         sample_taken_at = coalesce(x.sample_taken_at, now()), sample_taken_by = coalesce(x.sample_taken_by, v_actor)
   where x.id = r.id;
  insert into public.notifications (user_id, kind, patient_id, lab_request_id)
  values (r.requested_by, case when v_abnormal then 'lab_abnormal' else 'lab_result' end, r.patient_id, r.id);
  perform private.write_audit(v_actor, 'create', 'lab_result', v_id, r.patient_id,
                              jsonb_build_object('abnormal', v_abnormal, 'file', p_file_path is not null));
  return jsonb_build_object('result_id', v_id, 'is_abnormal', v_abnormal);
end
$$;

-- FR-4.6, W15. Lab Technician. The old value stays; the doctor is told.
create function public.lab_correct_result(p_request_id uuid, p_value text, p_reason text, p_file_path text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor    uuid;
  r          public.lab_requests%rowtype;
  old        public.lab_results%rowtype;
  v_abnormal boolean;
  v_value    text := btrim(coalesce(p_value, ''));
  v_reason   text := btrim(coalesce(p_reason, ''));
  v_id       uuid;
begin
  v_actor := private.require_role(array['lab_tech']::public.user_role[]);
  select * into r from public.lab_requests x where x.id = p_request_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  select * into old from public.lab_results x where x.lab_request_id = r.id and x.is_current for update;
  if old.id is null then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'status';
  end if;
  if v_value = '' or length(v_value) > 2000 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'value';
  end if;
  if v_reason = '' or length(v_reason) > 300 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'reason';
  end if;
  if p_file_path is not null and split_part(p_file_path, '/', 1) <> r.id::text then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'file';
  end if;
  v_abnormal := private.lab_is_abnormal(r.test_id, v_value);
  if (select t.result_type from public.lab_tests t where t.id = r.test_id) = 'pos_neg' then
    v_value := lower(v_value);
  end if;

  update public.lab_results x set is_current = false where x.id = old.id;
  insert into public.lab_results (lab_request_id, value, is_abnormal, file_path, entered_by, correction_of, correction_reason)
  values (r.id, v_value, v_abnormal, coalesce(p_file_path, old.file_path), v_actor, old.id, v_reason)
  returning id into v_id;
  update public.lab_requests x set status = 'result_ready', updated_at = now() where x.id = r.id;
  insert into public.notifications (user_id, kind, patient_id, lab_request_id)
  values (r.requested_by, 'lab_corrected', r.patient_id, r.id);
  perform private.write_audit(v_actor, 'update', 'lab_result', v_id, r.patient_id,
                              jsonb_build_object('correction_of', old.id, 'abnormal', v_abnormal));
  return jsonb_build_object('result_id', v_id, 'is_abnormal', v_abnormal);
end
$$;

-- FR-4.3, W18. Lab Technician or Doctor, with a reason.
create function public.lab_cancel(p_request_id uuid, p_reason text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor   uuid;
  v_patient uuid;
  v_reason  text := btrim(coalesce(p_reason, ''));
begin
  v_actor := private.require_role(array['lab_tech', 'doctor']::public.user_role[]);
  if v_reason = '' or length(v_reason) > 300 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'reason';
  end if;
  update public.lab_requests r set status = 'cancelled', cancel_reason = v_reason, updated_at = now()
   where r.id = p_request_id and r.status in ('requested', 'sample_taken')
  returning r.patient_id into v_patient;
  if v_patient is null then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'status';
  end if;
  perform private.write_audit(v_actor, 'update', 'lab_request', p_request_id, v_patient,
                              jsonb_build_object('status', 'cancelled'));
end
$$;

-- FR-4.3: Result ready -> Reviewed by doctor.
create function public.lab_mark_reviewed(p_request_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor   uuid;
  v_patient uuid;
begin
  v_actor := private.require_role(array['doctor']::public.user_role[]);
  update public.lab_requests r set status = 'reviewed', updated_at = now()
   where r.id = p_request_id and r.status = 'result_ready'
  returning r.patient_id into v_patient;
  if v_patient is null then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'status';
  end if;
  update public.lab_results x set reviewed_by = v_actor, reviewed_at = now()
   where x.lab_request_id = p_request_id and x.is_current;
  update public.notifications n set read_at = coalesce(n.read_at, now())
   where n.lab_request_id = p_request_id and n.user_id = v_actor;
  perform private.write_audit(v_actor, 'update', 'lab_request', p_request_id, v_patient,
                              jsonb_build_object('status', 'reviewed'));
end
$$;

-- FR-4.7: server-only (secret key) lookup of a result file for a signed link.
-- Lab Technician and Doctor; writes a 'view' row.
create function public.server_lab_file_path(p_actor_id uuid, p_result_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_role    public.user_role;
  v_path    text;
  v_patient uuid;
begin
  v_role := private.bind_server_actor(p_actor_id);
  if v_role not in ('lab_tech', 'doctor') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  select res.file_path, r.patient_id into v_path, v_patient
    from public.lab_results res join public.lab_requests r on r.id = res.lab_request_id
   where res.id = p_result_id;
  if v_path is null then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  perform private.write_audit(p_actor_id, 'view', 'lab_result', p_result_id, v_patient, jsonb_build_object('file', true));
  return v_path;
end
$$;

create function public.my_notifications()
returns table (
  id              uuid,
  kind            text,
  created_at      timestamptz,
  read_at         timestamptz,
  patient_id      uuid,
  muna_id         text,
  full_name       text,
  lab_request_id  uuid,
  visit_id        uuid,
  test_name_en    text,
  test_name_fr    text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_actor uuid;
begin
  v_actor := private.require_role(enum_range(null::public.user_role));
  return query
    select n.id, n.kind, n.created_at, n.read_at, p.id, p.muna_id, p.full_name, r.id, r.visit_id, t.name_en, t.name_fr
      from public.notifications n
      left join public.patients p on p.id = n.patient_id
      left join public.lab_requests r on r.id = n.lab_request_id
      left join public.lab_tests t on t.id = r.test_id
     where n.user_id = v_actor
     order by (n.read_at is not null), n.created_at desc
     limit 50;
end
$$;

create function public.notification_mark_read(p_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
begin
  v_actor := private.require_role(enum_range(null::public.user_role));
  update public.notifications n set read_at = coalesce(n.read_at, now()) where n.id = p_id and n.user_id = v_actor;
end
$$;

-- -----------------------------------------------------------------------------
-- 6. F5 pharmacy
-- -----------------------------------------------------------------------------

-- FR-5.12 - FR-5.15, FR-5.19: recompute one drug's alerts. Opens missing
-- alerts, updates severity, resolves alerts whose condition has cleared.
create function private.refresh_drug_alerts(p_drug_id uuid)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  d       public.drugs%rowtype;
  b       record;
  v_today date := private.clinic_today();
  v_total bigint;
  v_days  integer;
  v_sev   text;
begin
  select * into d from public.drugs x where x.id = p_drug_id;
  if not found then
    return;
  end if;
  select coalesce(sum(x.qty_units), 0) into v_total
    from public.drug_batches x where x.drug_id = d.id and x.expiry_date >= v_today;

  perform private.upsert_alert(d.id, null, 'out_of_stock', 'critical', d.is_active and v_total = 0);
  perform private.upsert_alert(d.id, null, 'low_stock', 'warning', d.is_active and v_total > 0 and v_total <= d.reorder_level);

  for b in select x.id, x.expiry_date, x.qty_units from public.drug_batches x where x.drug_id = d.id loop
    v_days := b.expiry_date - v_today;
    perform private.upsert_alert(d.id, b.id, 'expired', 'critical', b.qty_units > 0 and v_days < 0);
    v_sev := case when v_days <= 30 then 'high' when v_days <= 60 then 'warning' else 'info' end;
    perform private.upsert_alert(d.id, b.id, 'expiring', v_sev, b.qty_units > 0 and v_days between 0 and 90);
  end loop;
end
$$;

create function private.upsert_alert(p_drug_id uuid, p_batch_id uuid, p_type text, p_severity text, p_active boolean)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select a.id into v_id from public.alerts a
   where a.type = p_type and a.drug_id = p_drug_id and a.batch_id is not distinct from p_batch_id
     and a.status <> 'resolved'
   for update;
  if p_active and v_id is null then
    insert into public.alerts (drug_id, batch_id, type, severity) values (p_drug_id, p_batch_id, p_type, p_severity);
  elsif p_active then
    update public.alerts a set severity = p_severity, updated_at = now() where a.id = v_id and a.severity <> p_severity;
  elsif v_id is not null then
    update public.alerts a set status = 'resolved', resolved_at = now(), updated_at = now() where a.id = v_id;
  end if;
end
$$;

-- FR-5.16: daily run at 07:00 clinic time (scheduled below when pg_cron exists).
create function private.refresh_all_alerts()
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_id uuid;
begin
  for v_id in select d.id from public.drugs d loop
    perform private.refresh_drug_alerts(v_id);
  end loop;
end
$$;

create function public.pharmacy_refresh_alerts()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.require_role(array['pharmacist', 'admin']::public.user_role[]);
  perform private.refresh_all_alerts();
end
$$;

-- FR-5.5. Pharmacist, Admin (with stock), Doctor (active drugs, no stock: SRS 9.3).
create function public.drug_list(p_query text default null, p_include_inactive boolean default false)
returns table (
  id             uuid,
  name           text,
  generic_name   text,
  form           text,
  strength       text,
  base_unit      text,
  pack_size      integer,
  reorder_level  integer,
  is_active      boolean,
  stock_units    bigint,
  next_expiry    date,
  open_alerts    integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_role  public.user_role;
  v_q     text := private.normalize_text(p_query);
  v_today date := private.clinic_today();
begin
  perform private.require_role(array['pharmacist', 'admin', 'doctor']::public.user_role[]);
  v_role := private.current_app_role();
  return query
    select d.id, d.name, d.generic_name, d.form, d.strength, d.base_unit, d.pack_size, d.reorder_level, d.is_active,
           case when v_role = 'doctor' then null else
             (select coalesce(sum(b.qty_units), 0) from public.drug_batches b where b.drug_id = d.id and b.expiry_date >= v_today) end,
           case when v_role = 'doctor' then null else
             (select min(b.expiry_date) from public.drug_batches b where b.drug_id = d.id and b.qty_units > 0 and b.expiry_date >= v_today) end,
           case when v_role = 'doctor' then null else
             (select count(*)::integer from public.alerts a where a.drug_id = d.id and a.status = 'open') end
      from public.drugs d
     where (d.is_active or (p_include_inactive and v_role <> 'doctor'))
       and (v_q is null or private.normalize_text(d.name) like '%' || v_q || '%'
            or private.normalize_text(coalesce(d.generic_name, '')) like '%' || v_q || '%')
     order by d.name, d.form, d.strength
     limit 300;
end
$$;

create function public.drug_batches_list(p_drug_id uuid)
returns table (id uuid, batch_no text, expiry_date date, qty_units integer, is_expired boolean, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform private.require_role(array['pharmacist', 'admin']::public.user_role[]);
  return query
    select b.id, b.batch_no, b.expiry_date, b.qty_units, b.expiry_date < private.clinic_today(), b.created_at
      from public.drug_batches b where b.drug_id = p_drug_id
     order by b.expiry_date, b.created_at;
end
$$;

-- FR-5.1. Pharmacist, Admin. p_id null = new drug.
create function public.drug_save(
  p_id            uuid,
  p_name          text,
  p_generic_name  text,
  p_form          text,
  p_strength      text,
  p_base_unit     text,
  p_pack_size     integer,
  p_reorder_level integer,
  p_is_active     boolean
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_id    uuid;
begin
  v_actor := private.require_role(array['pharmacist', 'admin']::public.user_role[]);
  begin
    if p_id is null then
      insert into public.drugs (name, generic_name, form, strength, base_unit, pack_size, reorder_level, is_active)
      values (btrim(p_name), nullif(btrim(p_generic_name), ''), p_form, btrim(p_strength), btrim(p_base_unit),
              p_pack_size, p_reorder_level, coalesce(p_is_active, true))
      returning id into v_id;
      perform private.write_audit(v_actor, 'create', 'drug', v_id, null, '{}'::jsonb);
    else
      update public.drugs d
         set name = btrim(p_name), generic_name = nullif(btrim(p_generic_name), ''), form = p_form,
             strength = btrim(p_strength), base_unit = btrim(p_base_unit), pack_size = p_pack_size,
             reorder_level = p_reorder_level, is_active = coalesce(p_is_active, true), updated_at = now()
       where d.id = p_id
      returning id into v_id;
      if v_id is null then
        raise exception 'NOT_FOUND' using errcode = 'P0002';
      end if;
      perform private.write_audit(v_actor, 'update', 'drug', v_id, null, '{}'::jsonb);
    end if;
  exception
    when check_violation or not_null_violation then
      raise exception 'VALIDATION' using errcode = '22023', detail = 'drug';
    when unique_violation then
      raise exception 'DUPLICATE' using errcode = '23505', detail = 'drug';
  end;
  perform private.refresh_drug_alerts(v_id);
  return v_id;
end
$$;

-- FR-5.3, W22, W23. Pharmacist, Admin. Boxes -> base units, one movement.
create function public.stock_receive(p_drug_id uuid, p_batch_no text, p_expiry_date date, p_boxes integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  d       public.drugs%rowtype;
  b       public.drug_batches%rowtype;
  v_units integer;
begin
  v_actor := private.require_role(array['pharmacist', 'admin']::public.user_role[]);
  select * into d from public.drugs x where x.id = p_drug_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  if p_boxes is null or p_boxes < 1 or p_boxes > 100000 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'boxes';
  end if;
  if p_batch_no is null or btrim(p_batch_no) = '' or length(p_batch_no) > 60 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'batch_no';
  end if;
  if p_expiry_date is null or p_expiry_date < private.clinic_today() then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'expiry_date';
  end if;
  v_units := p_boxes * d.pack_size;

  select * into b from public.drug_batches x where x.drug_id = d.id and x.batch_no = btrim(p_batch_no) for update;
  if b.id is null then
    insert into public.drug_batches (drug_id, batch_no, expiry_date, qty_units)
    values (d.id, btrim(p_batch_no), p_expiry_date, v_units) returning * into b;
  else
    if b.expiry_date <> p_expiry_date then
      raise exception 'VALIDATION' using errcode = '22023', detail = 'expiry_mismatch';
    end if;
    update public.drug_batches x set qty_units = x.qty_units + v_units where x.id = b.id;
  end if;
  insert into public.stock_movements (batch_id, drug_id, type, qty_units, reason, user_id)
  values (b.id, d.id, 'receive', v_units, 'received ' || p_boxes || ' x ' || d.pack_size, v_actor);
  perform private.write_audit(v_actor, 'create', 'drug_batch', b.id, null,
                              jsonb_build_object('units', v_units, 'boxes', p_boxes));
  perform private.refresh_drug_alerts(d.id);
  return jsonb_build_object('batch_id', b.id, 'units', v_units);
end
$$;

-- W21: expired units are removed with an 'expire' movement. Pharmacist, Admin.
create function public.stock_dispose_expired(p_batch_id uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  b       public.drug_batches%rowtype;
begin
  v_actor := private.require_role(array['pharmacist', 'admin']::public.user_role[]);
  select * into b from public.drug_batches x where x.id = p_batch_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  if b.expiry_date >= private.clinic_today() or b.qty_units = 0 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'not_expired';
  end if;
  update public.drug_batches x set qty_units = 0 where x.id = b.id;
  insert into public.stock_movements (batch_id, drug_id, type, qty_units, reason, user_id)
  values (b.id, b.drug_id, 'expire', -b.qty_units, 'expired stock disposed', v_actor);
  perform private.write_audit(v_actor, 'update', 'drug_batch', b.id, null, jsonb_build_object('expired_units', b.qty_units));
  perform private.refresh_drug_alerts(b.drug_id);
  return b.qty_units;
end
$$;

-- FR-5.6, FR-5.7. Doctor; the visit's consultation must exist (saved draft).
-- p_items: [{drug_id, dose, frequency, duration_days, quantity_units}]
create function public.prescribe(p_visit_id uuid, p_items jsonb)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  c       public.consultations%rowtype;
  i       jsonb;
  v_id    uuid;
begin
  v_actor := private.require_role(array['doctor']::public.user_role[]);
  select * into c from public.consultations x where x.visit_id = p_visit_id;
  if c.id is null then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'consultation';
  end if;
  if c.doctor_id <> v_actor then
    raise exception 'FORBIDDEN' using errcode = '42501', detail = 'not_author';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0
     or jsonb_array_length(p_items) > 20 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'items';
  end if;

  insert into public.prescriptions (consultation_id, visit_id, patient_id, prescribed_by)
  values (c.id, c.visit_id, c.patient_id, v_actor) returning id into v_id;
  begin
    for i in select * from jsonb_array_elements(p_items) loop
      if not exists (select 1 from public.drugs d where d.id = (i ->> 'drug_id')::uuid and d.is_active) then
        raise exception 'VALIDATION' using errcode = '22023', detail = 'items';
      end if;
      insert into public.prescription_items (prescription_id, drug_id, dose, frequency, duration_days, quantity_units)
      values (v_id, (i ->> 'drug_id')::uuid, btrim(i ->> 'dose'), btrim(i ->> 'frequency'),
              (i ->> 'duration_days')::integer, (i ->> 'quantity_units')::integer);
    end loop;
  exception
    when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range then
      raise exception 'VALIDATION' using errcode = '22023', detail = 'items';
  end;
  perform private.write_audit(v_actor, 'create', 'prescription', v_id, c.patient_id,
                              jsonb_build_object('items', jsonb_array_length(p_items)));
  return v_id;
end
$$;

-- FR-5.7. Pharmacist: pending and partly dispensed prescription items.
create function public.pharmacy_queue()
returns table (
  prescription_id     uuid,
  item_id             uuid,
  patient_id          uuid,
  muna_id             text,
  full_name           text,
  prescribed_at       timestamptz,
  prescription_status text,
  prescriber_name     text,
  drug_id             uuid,
  drug_name           text,
  strength            text,
  form                text,
  base_unit           text,
  dose                text,
  frequency           text,
  duration_days       integer,
  quantity_units      integer,
  dispensed_units     integer,
  stock_units         bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_today date := private.clinic_today();
begin
  perform private.require_role(array['pharmacist']::public.user_role[]);
  return query
    select pr.id, it.id, p.id, p.muna_id, p.full_name, pr.created_at, pr.status, doc.full_name,
           d.id, d.name, d.strength, d.form, d.base_unit, it.dose, it.frequency, it.duration_days,
           it.quantity_units, it.dispensed_units,
           (select coalesce(sum(b.qty_units), 0) from public.drug_batches b where b.drug_id = d.id and b.expiry_date >= v_today)
      from public.prescriptions pr
      join public.prescription_items it on it.prescription_id = pr.id
      join public.patients p on p.id = pr.patient_id
      join public.drugs d on d.id = it.drug_id
      left join public.profiles doc on doc.id = pr.prescribed_by
     where pr.status in ('pending', 'partly_dispensed')
     order by pr.created_at, it.created_at
     limit 500;
end
$$;

-- FR-5.8 - FR-5.10, W19, W20, W21, W24. Pharmacist. FEFO from non-expired
-- batches only, in one transaction; never below zero. Partial when short.
create function public.dispense(p_item_id uuid, p_qty_units integer)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor     uuid;
  it          public.prescription_items%rowtype;
  pr          public.prescriptions%rowtype;
  b           record;
  v_left      integer;
  v_take      integer;
  v_done      integer := 0;
  v_today     date := private.clinic_today();
  v_remaining integer;
begin
  v_actor := private.require_role(array['pharmacist']::public.user_role[]);
  select * into it from public.prescription_items x where x.id = p_item_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  select * into pr from public.prescriptions x where x.id = it.prescription_id for update;
  if pr.status not in ('pending', 'partly_dispensed') then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'status';
  end if;
  v_remaining := it.quantity_units - it.dispensed_units;
  if p_qty_units is null or p_qty_units < 1 or p_qty_units > v_remaining then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'quantity';
  end if;

  v_left := p_qty_units;
  for b in select x.id, x.qty_units from public.drug_batches x
            where x.drug_id = it.drug_id and x.expiry_date >= v_today and x.qty_units > 0
            order by x.expiry_date, x.created_at
            for update loop
    exit when v_left = 0;
    v_take := least(v_left, b.qty_units);
    update public.drug_batches x set qty_units = x.qty_units - v_take where x.id = b.id;
    insert into public.stock_movements (batch_id, drug_id, type, qty_units, reason, user_id, prescription_item_id)
    values (b.id, it.drug_id, 'dispense', -v_take, 'dispensed', v_actor, it.id);
    insert into public.dispensations (prescription_item_id, batch_id, qty_units, pharmacist_id)
    values (it.id, b.id, v_take, v_actor);
    v_left := v_left - v_take;
    v_done := v_done + v_take;
  end loop;

  if v_done > 0 then
    update public.prescription_items x set dispensed_units = x.dispensed_units + v_done where x.id = it.id;
    update public.prescriptions x
       set status = case when not exists (select 1 from public.prescription_items y
                                           where y.prescription_id = pr.id and y.dispensed_units < y.quantity_units)
                         then 'dispensed' else 'partly_dispensed' end,
           updated_at = now()
     where x.id = pr.id;
    perform private.write_audit(v_actor, 'create', 'dispensation', it.id, pr.patient_id,
                                jsonb_build_object('units', v_done));
  end if;

  perform private.refresh_drug_alerts(it.drug_id);
  if v_left > 0 then
    -- FR-5.15: a prescription could not be filled.
    perform private.upsert_alert(it.drug_id, null, 'out_of_stock', 'critical', true);
  end if;
  return jsonb_build_object('dispensed', v_done, 'short', v_left,
                            'status', case when v_done = 0 then 'insufficient' when v_left > 0 then 'partial' else 'dispensed' end);
end
$$;

-- FR-5.11: Cancelled. Doctor (prescriber) or Pharmacist, only before anything was dispensed.
create function public.prescription_cancel(p_prescription_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  pr      public.prescriptions%rowtype;
begin
  v_actor := private.require_role(array['doctor', 'pharmacist']::public.user_role[]);
  select * into pr from public.prescriptions x where x.id = p_prescription_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  if pr.status <> 'pending' or (private.current_app_role() = 'doctor' and pr.prescribed_by <> v_actor) then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'status';
  end if;
  update public.prescriptions x set status = 'cancelled', updated_at = now() where x.id = pr.id;
  perform private.write_audit(v_actor, 'update', 'prescription', pr.id, pr.patient_id, jsonb_build_object('status', 'cancelled'));
end
$$;

-- FR-5.17. Pharmacist, Admin.
create function public.alerts_list(p_include_resolved boolean default false)
returns table (
  id               uuid,
  drug_id          uuid,
  drug_name        text,
  strength         text,
  form             text,
  batch_id         uuid,
  batch_no         text,
  expiry_date      date,
  type             text,
  severity         text,
  status           text,
  note             text,
  acknowledged_by  text,
  acknowledged_at  timestamptz,
  created_at       timestamptz,
  updated_at       timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform private.require_role(array['pharmacist', 'admin']::public.user_role[]);
  return query
    select a.id, d.id, d.name, d.strength, d.form, b.id, b.batch_no, b.expiry_date, a.type, a.severity, a.status,
           a.note, pr.full_name, a.acknowledged_at, a.created_at, a.updated_at
      from public.alerts a
      join public.drugs d on d.id = a.drug_id
      left join public.drug_batches b on b.id = a.batch_id
      left join public.profiles pr on pr.id = a.acknowledged_by
     where p_include_resolved or a.status <> 'resolved'
     order by (a.status = 'resolved'), (a.status = 'acknowledged'),
              case a.severity when 'critical' then 0 when 'high' then 1 when 'warning' then 2 else 3 end,
              a.created_at desc
     limit 500;
end
$$;

-- FR-5.20. Pharmacist, Admin; a note is required.
create function public.alert_acknowledge(p_alert_id uuid, p_note text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_note  text := btrim(coalesce(p_note, ''));
begin
  v_actor := private.require_role(array['pharmacist', 'admin']::public.user_role[]);
  if v_note = '' or length(v_note) > 500 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'note';
  end if;
  update public.alerts a set status = 'acknowledged', note = v_note, acknowledged_by = v_actor,
         acknowledged_at = now(), updated_at = now()
   where a.id = p_alert_id and a.status = 'open';
  if not found then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'status';
  end if;
  perform private.write_audit(v_actor, 'update', 'alert', p_alert_id, null, jsonb_build_object('status', 'acknowledged'));
end
$$;

-- -----------------------------------------------------------------------------
-- 7. PB paper catch-up
-- -----------------------------------------------------------------------------
create function public.downtime_list()
returns table (
  id              uuid,
  started_at      timestamptz,
  ended_at        timestamptz,
  forms_used      integer,
  entered         integer,
  backlog         integer,
  status          text,
  logged_by_name  text,
  created_at      timestamptz,
  closed_at       timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform private.require_role(array['receptionist', 'doctor', 'admin']::public.user_role[]);
  return query
    select s.id, s.started_at, s.ended_at, s.forms_used, x.n, greatest(s.forms_used - x.n, 0), s.status,
           pr.full_name, s.created_at, s.closed_at
      from public.downtime_sessions s
      cross join lateral (select count(*)::integer as n from public.visits v where v.downtime_session_id = s.id) x
      left join public.profiles pr on pr.id = s.logged_by
     order by (s.status = 'closed'), s.started_at desc
     limit 200;
end
$$;

-- PB-2. Receptionist, Admin.
create function public.downtime_create(p_started_at timestamptz, p_ended_at timestamptz, p_forms_used integer)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_id    uuid;
begin
  v_actor := private.require_role(array['receptionist', 'admin']::public.user_role[]);
  if p_started_at is null or p_ended_at is null or p_ended_at < p_started_at or p_ended_at > now() + interval '5 minutes'
     or p_started_at < now() - interval '60 days' then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'times';
  end if;
  if p_forms_used is null or p_forms_used < 1 or p_forms_used > 10000 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'forms_used';
  end if;
  insert into public.downtime_sessions (started_at, ended_at, forms_used, logged_by)
  values (p_started_at, p_ended_at, p_forms_used, v_actor) returning id into v_id;
  perform private.write_audit(v_actor, 'create', 'downtime_session', v_id, null, jsonb_build_object('forms_used', p_forms_used));
  return v_id;
end
$$;

-- PB-3, PB-4, W26, W27. Receptionist, Doctor, Admin. Creates the paper visit
-- with its original time (occurred_at) and the typing time (entered_at).
create function public.downtime_enter_visit(
  p_session_id         uuid,
  p_patient_id         uuid,
  p_occurred_at        timestamptz,
  p_confirm_duplicate  boolean default false
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  s       public.downtime_sessions%rowtype;
  v_id    uuid;
begin
  v_actor := private.require_role(array['receptionist', 'doctor', 'admin']::public.user_role[]);
  select * into s from public.downtime_sessions x where x.id = p_session_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  if s.status <> 'open' then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'session_closed';
  end if;
  if not exists (select 1 from public.patients p where p.id = p_patient_id) then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  if p_occurred_at is null or p_occurred_at < s.started_at or p_occurred_at > s.ended_at then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'occurred_at';
  end if;
  if not coalesce(p_confirm_duplicate, false) and exists (
       select 1 from public.visits v
        where v.patient_id = p_patient_id and v.source = 'paper'
          and abs(extract(epoch from (v.occurred_at - p_occurred_at))) < 60) then
    return jsonb_build_object('status', 'duplicate');
  end if;

  insert into public.visits (patient_id, visit_date, source, occurred_at, entered_at, created_by, status, downtime_session_id)
  values (p_patient_id, (p_occurred_at at time zone private.clinic_timezone())::date, 'paper', p_occurred_at, now(),
          v_actor, 'done', s.id)
  returning id into v_id;
  perform private.write_audit(v_actor, 'create', 'visit', v_id, p_patient_id,
                              jsonb_build_object('source', 'paper', 'downtime_session_id', s.id));
  return jsonb_build_object('status', 'created', 'visit_id', v_id);
end
$$;

-- PB-5. Receptionist, Admin: only when every paper form is entered.
create function public.downtime_close(p_session_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  s       public.downtime_sessions%rowtype;
begin
  v_actor := private.require_role(array['receptionist', 'admin']::public.user_role[]);
  select * into s from public.downtime_sessions x where x.id = p_session_id for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  if s.status <> 'open' then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'session_closed';
  end if;
  if (select count(*) from public.visits v where v.downtime_session_id = s.id) < s.forms_used then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'backlog';
  end if;
  update public.downtime_sessions x set status = 'closed', closed_at = now() where x.id = s.id;
  perform private.write_audit(v_actor, 'update', 'downtime_session', s.id, null, jsonb_build_object('status', 'closed'));
end
$$;

-- -----------------------------------------------------------------------------
-- 8. Dashboard counts (SRS 10: today's queue count, alerts). Counts only, by role.
-- -----------------------------------------------------------------------------
create function public.dashboard_counts()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_role  public.user_role;
  v_today date := private.clinic_today();
  v_out   jsonb := '{}'::jsonb;
begin
  v_actor := private.require_role(enum_range(null::public.user_role));
  v_role := private.current_app_role();
  v_out := v_out || jsonb_build_object(
    'queue_waiting', (select count(*) from public.queue_entries q join public.visits v on v.id = q.visit_id
                       where q.queue_date = v_today and v.status = 'waiting'),
    'queue_ready', (select count(*) from public.queue_entries q join public.visits v on v.id = q.visit_id
                     where q.queue_date = v_today and v.status = 'vitals_done'),
    'queue_total', (select count(*) from public.queue_entries q where q.queue_date = v_today),
    'unread_notifications', (select count(*) from public.notifications n where n.user_id = v_actor and n.read_at is null));
  if v_role = 'lab_tech' then
    v_out := v_out || jsonb_build_object('lab_open', (select count(*) from public.lab_requests r where r.status in ('requested', 'sample_taken')),
                                         'lab_urgent', (select count(*) from public.lab_requests r where r.status in ('requested', 'sample_taken') and r.priority = 'urgent'));
  end if;
  if v_role in ('pharmacist', 'admin') then
    v_out := v_out || jsonb_build_object('alerts_open', (select count(*) from public.alerts a where a.status = 'open'),
                                         'alerts_critical', (select count(*) from public.alerts a where a.status = 'open' and a.severity = 'critical'));
  end if;
  if v_role = 'pharmacist' then
    v_out := v_out || jsonb_build_object('rx_pending', (select count(*) from public.prescriptions p where p.status in ('pending', 'partly_dispensed')));
  end if;
  if v_role in ('receptionist', 'admin') then
    v_out := v_out || jsonb_build_object('downtime_backlog', (
      select coalesce(sum(greatest(s.forms_used - (select count(*) from public.visits v where v.downtime_session_id = s.id), 0)), 0)
        from public.downtime_sessions s where s.status = 'open'));
  end if;
  return v_out;
end
$$;

-- -----------------------------------------------------------------------------
-- 9. Seeds: SRS appendices (test data, to be reviewed before real use)
-- -----------------------------------------------------------------------------
insert into public.icd10_codes (code, label_en, label_fr) values
  ('B50.9', 'Plasmodium falciparum malaria, unspecified', 'Paludisme à Plasmodium falciparum, sans précision'),
  ('B54',   'Unspecified malaria', 'Paludisme, sans précision'),
  ('A01.0', 'Typhoid fever', 'Fièvre typhoïde'),
  ('A09',   'Infectious gastroenteritis and colitis, unspecified', 'Gastro-entérite et colite infectieuses, sans précision'),
  ('J06.9', 'Acute upper respiratory infection, unspecified', 'Infection aiguë des voies respiratoires supérieures, sans précision'),
  ('J18.9', 'Pneumonia, unspecified organism', 'Pneumopathie, sans précision'),
  ('J45.9', 'Asthma, unspecified', 'Asthme, sans précision'),
  ('N39.0', 'Urinary tract infection, site not specified', 'Infection des voies urinaires, siège non précisé'),
  ('I10',   'Essential (primary) hypertension', 'Hypertension essentielle (primitive)'),
  ('E11.9', 'Type 2 diabetes mellitus without complications', 'Diabète sucré de type 2, sans complication'),
  ('K29.7', 'Gastritis, unspecified', 'Gastrite, sans précision'),
  ('D64.9', 'Anaemia, unspecified', 'Anémie, sans précision'),
  ('R50.9', 'Fever, unspecified', 'Fièvre, sans précision'),
  ('R51',   'Headache', 'Céphalée'),
  ('M54.5', 'Low back pain', 'Lombalgie basse'),
  ('H10.9', 'Conjunctivitis, unspecified', 'Conjonctivite, sans précision'),
  ('L08.9', 'Local infection of skin and subcutaneous tissue, unspecified', 'Infection localisée de la peau et du tissu cellulaire sous-cutané, sans précision'),
  ('B86',   'Scabies', 'Gale'),
  ('B20',   'HIV disease', 'Maladie due au VIH'),
  ('Z34.9', 'Supervision of normal pregnancy, unspecified', 'Surveillance d''une grossesse normale, sans précision');

-- Normal ranges marked "set by lab" in Appendix B are left empty (no flag)
-- until the head of lab configures them.
insert into public.lab_tests (code, name_en, name_fr, result_type, unit, normal_value) values
  ('MAL_RDT',  'Malaria rapid diagnostic test', 'Test de diagnostic rapide du paludisme', 'pos_neg', null, 'negative'),
  ('MAL_FILM', 'Malaria thick film', 'Goutte épaisse (paludisme)', 'text', 'parasites/µl', null),
  ('FBC',      'Full blood count (FBC)', 'Numération formule sanguine (NFS)', 'text', null, null),
  ('HB',       'Haemoglobin', 'Hémoglobine', 'numeric', 'g/dl', null),
  ('GLU_RAND', 'Blood glucose (random)', 'Glycémie (aléatoire)', 'numeric', 'mmol/l', null),
  ('GLU_FAST', 'Blood glucose (fasting)', 'Glycémie à jeun', 'numeric', 'mmol/l', null),
  ('URINE',    'Urinalysis (dipstick)', 'Analyse d''urine (bandelette)', 'text', null, null),
  ('HCG',      'Urine pregnancy test (hCG)', 'Test de grossesse urinaire (hCG)', 'pos_neg', null, null),
  ('HIV',      'HIV rapid test', 'Test rapide VIH', 'pos_neg', null, 'negative'),
  ('HBSAG',    'Hepatitis B (HBsAg)', 'Hépatite B (AgHBs)', 'pos_neg', null, 'negative'),
  ('SYPH',     'Syphilis (RPR/VDRL)', 'Syphilis (RPR/VDRL)', 'pos_neg', null, 'negative'),
  ('WIDAL',    'Typhoid (Widal)', 'Typhoïde (Widal)', 'text', null, null),
  ('STOOL',    'Stool examination', 'Examen des selles', 'text', null, null),
  ('BLOODGRP', 'Blood group and Rhesus', 'Groupe sanguin et Rhésus', 'text', null, null),
  ('CREAT',    'Serum creatinine', 'Créatinine sérique', 'numeric', 'µmol/l', null);

insert into public.drugs (name, generic_name, form, strength, base_unit, pack_size, reorder_level) values
  ('Artemether/Lumefantrine', 'Artemether/Lumefantrine', 'tablet', '20/120 mg', 'tablet', 24, 240),
  ('Artesunate', 'Artesunate', 'injection', '60 mg', 'vial', 1, 30),
  ('Quinine', 'Quinine', 'tablet', '300 mg', 'tablet', 100, 200),
  ('Paracetamol', 'Paracetamol', 'tablet', '500 mg', 'tablet', 100, 500),
  ('Paracetamol', 'Paracetamol', 'syrup', '120 mg/5 ml', 'bottle', 1, 20),
  ('Ibuprofen', 'Ibuprofen', 'tablet', '400 mg', 'tablet', 100, 300),
  ('Diclofenac', 'Diclofenac', 'tablet', '50 mg', 'tablet', 100, 200),
  ('Amoxicillin', 'Amoxicillin', 'capsule', '500 mg', 'capsule', 100, 300),
  ('Amoxicillin', 'Amoxicillin', 'suspension', '125 mg/5 ml', 'bottle', 1, 20),
  ('Amoxicillin/Clavulanate', 'Amoxicillin/Clavulanic acid', 'tablet', '625 mg', 'tablet', 14, 140),
  ('Ciprofloxacin', 'Ciprofloxacin', 'tablet', '500 mg', 'tablet', 100, 200),
  ('Metronidazole', 'Metronidazole', 'tablet', '250 mg', 'tablet', 100, 300),
  ('Cotrimoxazole', 'Sulfamethoxazole/Trimethoprim', 'tablet', '480 mg', 'tablet', 100, 200),
  ('Doxycycline', 'Doxycycline', 'capsule', '100 mg', 'capsule', 100, 200),
  ('Ceftriaxone', 'Ceftriaxone', 'injection', '1 g', 'vial', 1, 30),
  ('Gentamicin', 'Gentamicin', 'injection', '80 mg', 'ampoule', 10, 30),
  ('Oral rehydration salts', 'ORS', 'sachet', '20.5 g', 'sachet', 50, 100),
  ('Zinc', 'Zinc sulfate', 'tablet', '20 mg', 'tablet', 100, 200),
  ('Ferrous sulfate + folic acid', 'Ferrous sulfate/Folic acid', 'tablet', '200 mg + 0.4 mg', 'tablet', 100, 300),
  ('Folic acid', 'Folic acid', 'tablet', '5 mg', 'tablet', 100, 200),
  ('Sulfadoxine/Pyrimethamine', 'Sulfadoxine/Pyrimethamine', 'tablet', '500/25 mg', 'tablet', 3, 60),
  ('Albendazole', 'Albendazole', 'tablet', '400 mg', 'tablet', 1, 50),
  ('Omeprazole', 'Omeprazole', 'capsule', '20 mg', 'capsule', 28, 140),
  ('Metformin', 'Metformin', 'tablet', '500 mg', 'tablet', 100, 300),
  ('Amlodipine', 'Amlodipine', 'tablet', '5 mg', 'tablet', 30, 150),
  ('Hydrochlorothiazide', 'Hydrochlorothiazide', 'tablet', '25 mg', 'tablet', 100, 200),
  ('Salbutamol', 'Salbutamol', 'inhaler', '100 mcg/dose', 'inhaler', 1, 10),
  ('Chlorphenamine', 'Chlorphenamine', 'tablet', '4 mg', 'tablet', 100, 200),
  ('Oxytocin', 'Oxytocin', 'injection', '10 IU', 'ampoule', 10, 30),
  ('Sodium chloride 0.9%', 'Sodium chloride', 'infusion', '500 ml', 'bag', 1, 40);

-- -----------------------------------------------------------------------------
-- 10. Privileges and RLS (SRS 9.3 as the second layer)
-- -----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['downtime_sessions', 'visit_vitals', 'icd10_codes', 'consultations',
                           'consultation_diagnoses', 'consultation_versions', 'lab_tests', 'lab_requests',
                           'lab_results', 'notifications', 'drugs', 'drug_batches', 'prescriptions',
                           'prescription_items', 'stock_movements', 'dispensations', 'alerts'] loop
    execute format('revoke all on table public.%I from public, anon, authenticated, service_role', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end
$$;

grant insert, update (status, updated_at) on table public.visits to muna_definer;
grant insert, update (priority, called_by, called_at) on table public.queue_entries to muna_definer;
grant select, insert, update on table public.downtime_sessions, public.visit_vitals, public.consultations,
  public.lab_requests, public.lab_results, public.notifications, public.drugs, public.drug_batches,
  public.prescriptions, public.prescription_items, public.alerts to muna_definer;
grant select, insert, delete on table public.consultation_diagnoses to muna_definer;
grant select, insert on table public.consultation_versions, public.stock_movements, public.dispensations to muna_definer;
grant select on table public.icd10_codes, public.lab_tests to muna_definer;

-- Visits and queue (all roles read; writes by the queue/vitals/consultation/paper functions).
create policy visits_definer_insert on public.visits for insert to muna_definer
  with check ((select private.current_app_role()) in ('receptionist', 'doctor', 'admin')
              and created_by = (select private.current_actor_id()));
create policy visits_definer_update on public.visits for update to muna_definer
  using ((select private.current_app_role()) in ('receptionist', 'nurse', 'doctor', 'admin'))
  with check ((select private.current_app_role()) in ('receptionist', 'nurse', 'doctor', 'admin'));
create policy queue_entries_definer_insert on public.queue_entries for insert to muna_definer
  with check ((select private.current_app_role()) in ('receptionist', 'admin'));
create policy queue_entries_definer_update on public.queue_entries for update to muna_definer
  using ((select private.current_app_role()) in ('receptionist', 'nurse', 'doctor', 'admin'))
  with check ((select private.current_app_role()) in ('receptionist', 'nurse', 'doctor', 'admin'));

-- Vitals: Nurse R/W; Doctor, Admin read.
create policy visit_vitals_select on public.visit_vitals for select to muna_definer
  using ((select private.current_app_role()) in ('nurse', 'doctor', 'admin'));
create policy visit_vitals_write on public.visit_vitals for insert to muna_definer
  with check ((select private.current_app_role()) = 'nurse');
create policy visit_vitals_update on public.visit_vitals for update to muna_definer
  using ((select private.current_app_role()) = 'nurse') with check ((select private.current_app_role()) = 'nurse');

-- Consultations and diagnoses: Doctor only.
create policy consultations_doctor on public.consultations for all to muna_definer
  using ((select private.current_app_role()) = 'doctor') with check ((select private.current_app_role()) = 'doctor');
create policy consultation_diagnoses_doctor on public.consultation_diagnoses for all to muna_definer
  using ((select private.current_app_role()) = 'doctor') with check ((select private.current_app_role()) = 'doctor');
create policy consultation_versions_doctor on public.consultation_versions for all to muna_definer
  using ((select private.current_app_role()) = 'doctor') with check ((select private.current_app_role()) = 'doctor');
create policy icd10_codes_read on public.icd10_codes for select to muna_definer
  using ((select private.current_app_role()) is not null);

-- Lab: Doctor requests and reads results; Lab Technician writes results.
create policy lab_tests_read on public.lab_tests for select to muna_definer
  using ((select private.current_app_role()) is not null);
create policy lab_requests_select on public.lab_requests for select to muna_definer
  using ((select private.current_app_role()) in ('doctor', 'lab_tech'));
create policy lab_requests_insert on public.lab_requests for insert to muna_definer
  with check ((select private.current_app_role()) = 'doctor');
create policy lab_requests_update on public.lab_requests for update to muna_definer
  using ((select private.current_app_role()) in ('doctor', 'lab_tech'))
  with check ((select private.current_app_role()) in ('doctor', 'lab_tech'));
create policy lab_results_select on public.lab_results for select to muna_definer
  using ((select private.current_app_role()) in ('doctor', 'lab_tech'));
create policy lab_results_insert on public.lab_results for insert to muna_definer
  with check ((select private.current_app_role()) = 'lab_tech');
create policy lab_results_update on public.lab_results for update to muna_definer
  using ((select private.current_app_role()) in ('doctor', 'lab_tech'))
  with check ((select private.current_app_role()) in ('doctor', 'lab_tech'));

-- Notifications: the recipient reads and marks read; the lab creates them.
create policy notifications_own on public.notifications for select to muna_definer
  using (user_id = (select private.current_actor_id()));
create policy notifications_insert on public.notifications for insert to muna_definer
  with check ((select private.current_app_role()) = 'lab_tech');
create policy notifications_update_own on public.notifications for update to muna_definer
  using (user_id = (select private.current_actor_id())) with check (user_id = (select private.current_actor_id()));

-- Drugs: Pharmacist, Admin R/W; Doctor reads drugs. Batches, movements: Pharmacist, Admin.
create policy drugs_select on public.drugs for select to muna_definer
  using ((select private.current_app_role()) in ('pharmacist', 'admin', 'doctor'));
create policy drugs_insert on public.drugs for insert to muna_definer
  with check ((select private.current_app_role()) in ('pharmacist', 'admin'));
create policy drugs_update on public.drugs for update to muna_definer
  using ((select private.current_app_role()) in ('pharmacist', 'admin'))
  with check ((select private.current_app_role()) in ('pharmacist', 'admin'));
create policy drug_batches_rw on public.drug_batches for all to muna_definer
  using ((select private.current_app_role()) in ('pharmacist', 'admin'))
  with check ((select private.current_app_role()) in ('pharmacist', 'admin'));
create policy stock_movements_rw on public.stock_movements for all to muna_definer
  using ((select private.current_app_role()) in ('pharmacist', 'admin'))
  with check ((select private.current_app_role()) in ('pharmacist', 'admin'));

-- Prescriptions: Doctor R/W; Pharmacist reads and dispenses.
create policy prescriptions_select on public.prescriptions for select to muna_definer
  using ((select private.current_app_role()) in ('doctor', 'pharmacist'));
create policy prescriptions_insert on public.prescriptions for insert to muna_definer
  with check ((select private.current_app_role()) = 'doctor');
create policy prescriptions_update on public.prescriptions for update to muna_definer
  using ((select private.current_app_role()) in ('doctor', 'pharmacist'))
  with check ((select private.current_app_role()) in ('doctor', 'pharmacist'));
create policy prescription_items_select on public.prescription_items for select to muna_definer
  using ((select private.current_app_role()) in ('doctor', 'pharmacist'));
create policy prescription_items_insert on public.prescription_items for insert to muna_definer
  with check ((select private.current_app_role()) = 'doctor');
create policy prescription_items_update on public.prescription_items for update to muna_definer
  using ((select private.current_app_role()) = 'pharmacist') with check ((select private.current_app_role()) = 'pharmacist');
create policy dispensations_rw on public.dispensations for all to muna_definer
  using ((select private.current_app_role()) = 'pharmacist') with check ((select private.current_app_role()) = 'pharmacist');

-- Alerts: Pharmacist, Admin read. Written by the alert engine, which also runs
-- from the daily job (no signed-in user), so writes are not role-limited here;
-- only muna_definer-owned functions can write at all.
create policy alerts_select on public.alerts for select to muna_definer
  using ((select private.current_app_role()) in ('pharmacist', 'admin'));
create policy alerts_insert on public.alerts for insert to muna_definer with check (true);
create policy alerts_update on public.alerts for update to muna_definer using (true) with check (true);

-- Paper catch-up: Receptionist, Doctor, Admin read; Receptionist, Admin write.
create policy downtime_select on public.downtime_sessions for select to muna_definer
  using ((select private.current_app_role()) in ('receptionist', 'doctor', 'admin'));
create policy downtime_insert on public.downtime_sessions for insert to muna_definer
  with check ((select private.current_app_role()) in ('receptionist', 'admin'));
create policy downtime_update on public.downtime_sessions for update to muna_definer
  using ((select private.current_app_role()) in ('receptionist', 'doctor', 'admin'))
  with check ((select private.current_app_role()) in ('receptionist', 'doctor', 'admin'));

-- Function ownership and EXECUTE: every function created above.
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig, n.nspname, p.proname
      from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
     where (n.nspname = 'private' and p.proname in ('require_role', 'priority_rank', 'queue_label', 'tg_lab_results_guard',
              'tg_consultations_guard', 'lab_is_abnormal', 'refresh_drug_alerts', 'upsert_alert', 'refresh_all_alerts'))
        or (n.nspname = 'public' and p.proname in ('queue_add', 'queue_set_priority', 'visit_set_status', 'queue_call_next',
              'list_queue', 'list_patient_visits', 'visit_context', 'record_vitals', 'icd10_search', 'consultation_get',
              'consultation_save', 'patient_clinical_summary', 'lab_tests_list', 'lab_request_tests', 'lab_worklist',
              'lab_mark_sample', 'lab_enter_result', 'lab_correct_result', 'lab_cancel', 'lab_mark_reviewed',
              'server_lab_file_path', 'my_notifications', 'notification_mark_read', 'pharmacy_refresh_alerts',
              'drug_list', 'drug_batches_list', 'drug_save', 'stock_receive', 'stock_dispose_expired', 'prescribe',
              'pharmacy_queue', 'dispense', 'prescription_cancel', 'alerts_list', 'alert_acknowledge',
              'downtime_list', 'downtime_create', 'downtime_enter_visit', 'downtime_close', 'dashboard_counts'))
  loop
    execute format('alter function %s owner to muna_definer', f.sig);
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f.sig);
    if f.nspname = 'public' then
      if f.proname = 'server_lab_file_path' then
        execute format('grant execute on function %s to service_role', f.sig);
      else
        execute format('grant execute on function %s to authenticated', f.sig);
      end if;
    end if;
  end loop;
end
$$;

-- The daily job runs as postgres (table owner, so RLS does not apply to it).
grant execute on function private.refresh_all_alerts(), private.refresh_drug_alerts(uuid),
  private.upsert_alert(uuid, uuid, text, text, boolean), private.clinic_today(), private.clinic_timezone()
  to postgres;

-- FR-5.16: daily alert check at 07:00 Africa/Douala (06:00 UTC), if pg_cron is available.
do $$
begin
  begin
    create extension if not exists pg_cron;
  exception when others then
    raise notice 'pg_cron not available (%): run select private.refresh_all_alerts() daily another way', sqlerrm;
    return;
  end;
  begin
    perform cron.schedule('muna-daily-alerts', '0 6 * * *', 'select private.refresh_all_alerts()');
  exception when others then
    raise notice 'could not schedule the daily alert check: %', sqlerrm;
  end;
end
$$;

-- FR-4.7: private bucket for lab files (5 MB, JPG/PNG/PDF). No storage policies:
-- only the server (secret key) uploads and creates short-lived signed links.
do $$
begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('lab-results', 'lab-results', false, 5242880, array['image/jpeg', 'image/png', 'application/pdf'])
  on conflict (id) do update set public = false, file_size_limit = 5242880,
                                 allowed_mime_types = array['image/jpeg', 'image/png', 'application/pdf'];
exception when others then
  raise notice 'lab-results bucket not created here (%); the server creates it on first upload', sqlerrm;
end
$$;

revoke create on schema private from muna_definer;
revoke create on schema public  from muna_definer;

do $$
begin
  if pg_catalog.has_schema_privilege('muna_definer', 'public', 'CREATE')
     or pg_catalog.has_schema_privilege('muna_definer', 'private', 'CREATE') then
    raise exception 'muna_definer still has CREATE on a schema; aborting migration';
  end if;
  if exists (select 1 from pg_catalog.pg_class c
             where c.relowner = (select oid from pg_catalog.pg_roles where rolname = 'muna_definer')) then
    raise exception 'muna_definer owns a relation; aborting migration';
  end if;
end
$$;
