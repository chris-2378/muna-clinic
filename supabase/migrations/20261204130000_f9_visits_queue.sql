-- =============================================================================
-- Muna Clinic · F9 visits and queue (migration 3)
--
-- Scope: visits and queue_entries tables with their relationships and RLS, and
-- read functions for every active role (SRS §9.3: Queue and visits readable by
-- all roles). Reads are not audited (Q24).
--
-- Deliberately NOT implemented (unresolved, owner Eugene):
--   * visits.status (Q10), queue_entries.priority (Q11), queue_entries.status
--     and the FR-2.5 "one active entry per patient per day" index (Q12),
--     A-999 overflow (Q13).
--   * Write functions (add to queue, call next, ...) for F2 depend on Q12, so
--     no role can write visits or queue entries yet.
--   * visits.downtime_session_id is added with downtime_sessions (F8).
-- =============================================================================

grant create on schema private to muna_definer;
grant create on schema public  to muna_definer;


-- -----------------------------------------------------------------------------
-- 1. Tables (SRS §9.2)
-- -----------------------------------------------------------------------------
create table public.visits (
  id           uuid primary key default gen_random_uuid(),
  patient_id   uuid not null references public.patients (id) on delete restrict,
  visit_date   date not null default private.clinic_today(),
  source       text not null default 'live' check (source in ('live', 'paper')),
  occurred_at  timestamptz not null default now(),
  entered_at   timestamptz not null default now(),
  created_by   uuid not null references public.profiles (id) on delete restrict,
  created_at   timestamptz not null default now(),
  -- Target of the composite FK below: a queue entry's patient must be its visit's patient.
  constraint visits_id_patient_unique unique (id, patient_id)
);

create index visits_patient_date on public.visits (patient_id, visit_date desc);
create index visits_date         on public.visits (visit_date);

create table public.queue_entries (
  id          uuid primary key default gen_random_uuid(),
  visit_id    uuid not null,
  patient_id  uuid not null,
  queue_date  date not null,
  number      integer not null check (number between 1 and 999),  -- shown as A-NNN
  called_by   uuid references public.profiles (id) on delete restrict,
  called_at   timestamptz,
  created_at  timestamptz not null default now(),
  constraint queue_entries_visit_patient_fk
    foreign key (visit_id, patient_id) references public.visits (id, patient_id) on delete restrict,
  constraint queue_entries_date_number_unique unique (queue_date, number),
  constraint queue_entries_called_consistent check ((called_by is null) = (called_at is null))
);

create index queue_entries_patient_date on public.queue_entries (patient_id, queue_date);

-- visits.patient_id, created_by and created_at are immutable; queue entries
-- keep their visit, patient, date and number.
create function private.tg_visits_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.patient_id is distinct from old.patient_id
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'VALIDATION'
      using errcode = '22023', detail = 'visit id, patient_id, created_by and created_at cannot be changed';
  end if;
  return new;
end
$$;

create trigger visits_immutable
  before update on public.visits
  for each row execute function private.tg_visits_immutable();

create function private.tg_queue_entries_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.visit_id is distinct from old.visit_id
     or new.patient_id is distinct from old.patient_id
     or new.queue_date is distinct from old.queue_date
     or new.number is distinct from old.number
     or new.created_at is distinct from old.created_at then
    raise exception 'VALIDATION'
      using errcode = '22023', detail = 'queue entry identity, visit, patient, date and number cannot be changed';
  end if;
  return new;
end
$$;

create trigger queue_entries_immutable
  before update on public.queue_entries
  for each row execute function private.tg_queue_entries_immutable();


-- -----------------------------------------------------------------------------
-- 2. Read functions (all active roles; not audited, Q24)
-- -----------------------------------------------------------------------------

-- Visit history for the patient record page, newest first.
create function public.list_patient_visits(p_patient_id uuid)
returns table (
  id           uuid,
  visit_date   date,
  source       text,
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
    select v.id, v.visit_date, v.source, v.occurred_at, v.created_at
      from public.visits v
     where v.patient_id = p_patient_id
     order by v.visit_date desc, v.occurred_at desc
     limit 200;
end
$$;

-- The queue for one clinic day (default: today), in number order.
create function public.list_queue(p_date date default null)
returns table (
  id             uuid,
  queue_label    text,
  number         integer,
  queue_date     date,
  visit_id       uuid,
  patient_id     uuid,
  muna_id        text,
  full_name      text,
  called_at      timestamptz,
  created_at     timestamptz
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
    select q.id, 'A-' || lpad(q.number::text, 3, '0'), q.number, q.queue_date, q.visit_id,
           q.patient_id, p.muna_id, p.full_name, q.called_at, q.created_at
      from public.queue_entries q
      join public.patients p on p.id = q.patient_id
     where q.queue_date = coalesce(p_date, private.clinic_today())
     order by q.number;
end
$$;


-- -----------------------------------------------------------------------------
-- 3. Ownership, privileges, RLS
-- -----------------------------------------------------------------------------
alter function private.tg_visits_immutable()        owner to muna_definer;
alter function private.tg_queue_entries_immutable() owner to muna_definer;
alter function public.list_patient_visits(uuid)     owner to muna_definer;
alter function public.list_queue(date)              owner to muna_definer;

revoke all on all functions in schema private from public, anon, authenticated, service_role;
revoke all on function public.list_patient_visits(uuid) from public, anon, authenticated, service_role;
revoke all on function public.list_queue(date) from public, anon, authenticated, service_role;
grant execute on function public.list_patient_visits(uuid) to authenticated;
grant execute on function public.list_queue(date) to authenticated;

revoke all on table public.visits        from public, anon, authenticated, service_role;
revoke all on table public.queue_entries from public, anon, authenticated, service_role;

-- Read only for now; write grants arrive with the F2 functions (Q12).
grant select on table public.visits        to muna_definer;
grant select on table public.queue_entries to muna_definer;

alter table public.visits        enable row level security;
alter table public.queue_entries enable row level security;

create policy visits_definer_select
  on public.visits for select to muna_definer
  using ((select private.current_app_role()) is not null);
create policy queue_entries_definer_select
  on public.queue_entries for select to muna_definer
  using ((select private.current_app_role()) is not null);

revoke create on schema private from muna_definer;
revoke create on schema public  from muna_definer;

do $$
begin
  if exists (select 1 from pg_catalog.pg_class c
             where c.relowner = (select oid from pg_catalog.pg_roles where rolname = 'muna_definer')) then
    raise exception 'muna_definer owns a relation; aborting migration';
  end if;
  if pg_catalog.has_schema_privilege('muna_definer', 'public', 'CREATE')
     or pg_catalog.has_schema_privilege('muna_definer', 'private', 'CREATE') then
    raise exception 'muna_definer still has CREATE on a schema; aborting migration';
  end if;
end
$$;
