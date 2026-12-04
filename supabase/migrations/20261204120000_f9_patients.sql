-- =============================================================================
-- Muna Clinic · F9 patients (migration 2)
--
-- Scope: patients, the Muna ID counter and generator (FR-1.2), patient audit
-- triggers (create/update, FR-9.4, FR-1.6), and the controlled API functions
-- search_patients, get_patient, create_patient, update_patient (Option A:
-- patients are reachable only through these functions; authenticated has no
-- table privileges).
--
-- Approved decisions applied: Q14 (reject after 99,999 per year), Q16 (opening
-- a record is a view; search results and duplicate lists are not), Q17 (update
-- audit records changed field names only), Q20 (exact match after accent/case/
-- space normalisation for name + DOB, or phone digits; +237 equivalence open),
-- Q23 (all 7 roles search), Q25 (no duplicate check on edit), Q26 (exact match
-- ids must be confirmed).
-- Unresolved and NOT implemented: Q2 dob_estimated, Q4 sex values (sex stays
-- free text, required, no value check).
--
-- Error contract (message = code; detail = developer detail, never patient data):
--   UNAUTHENTICATED 28000 · FORBIDDEN 42501 · VALIDATION 22023 (detail = field)
--   NOT_FOUND P0002 · MUNA_ID_YEAR_LIMIT_REACHED 54000
-- =============================================================================

grant create on schema private to muna_definer;
grant create on schema public  to muna_definer;


-- -----------------------------------------------------------------------------
-- 1. Muna ID counter (FR-1.2: SP-YYYY-NNNNN, sequential per year, never reused)
--
-- A row per clinic year. The increment happens in the registering transaction,
-- so a rolled-back registration does not consume a number and a committed one
-- can never be issued again.
-- -----------------------------------------------------------------------------
create table private.muna_id_counters (
  year        integer primary key check (year between 2000 and 9999),
  last_value  integer not null check (last_value between 1 and 99999)
);

create function private.next_muna_id()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_year  integer := extract(year from private.clinic_today())::integer;
  v_value integer;
begin
  insert into private.muna_id_counters as c (year, last_value)
  values (v_year, 1)
  on conflict (year) do update
     set last_value = c.last_value + 1
   where c.last_value < 99999
  returning c.last_value into v_value;

  if v_value is null then
    raise exception 'MUNA_ID_YEAR_LIMIT_REACHED'
      using errcode = '54000', detail = 'no Muna IDs left for this year';
  end if;
  return 'SP-' || v_year::text || '-' || lpad(v_value::text, 5, '0');
end
$$;


-- -----------------------------------------------------------------------------
-- 2. patients (SRS §9.2)
-- -----------------------------------------------------------------------------
create table public.patients (
  id                 uuid primary key default gen_random_uuid(),
  muna_id            text not null unique check (muna_id ~ '^SP-[0-9]{4}-[0-9]{5}$'),
  full_name          text not null check (btrim(full_name) <> ''),
  sex                text not null check (btrim(sex) <> ''),  -- values: Q4 open
  date_of_birth      date not null,
  phone              text not null check (btrim(phone) <> ''),
  address            text not null check (btrim(address) <> ''),
  next_of_kin_name   text,
  next_of_kin_phone  text,
  created_by         uuid not null references public.profiles (id) on delete restrict,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  -- Maintained by trigger (unaccent is STABLE, so these cannot be generated columns).
  full_name_norm     text not null,
  phone_digits       text not null
);

comment on table public.patients is
  'Patient demographics. Reached only through search_patients, get_patient, '
  'create_patient and update_patient; never deleted.';

create index patients_full_name_norm_trgm on public.patients using gin (full_name_norm extensions.gin_trgm_ops);
create index patients_phone_digits_trgm   on public.patients using gin (phone_digits extensions.gin_trgm_ops);
create index patients_name_dob            on public.patients (full_name_norm, date_of_birth);
create index patients_phone_digits        on public.patients (phone_digits);

alter table public.audit_logs
  add constraint audit_logs_patient_fk
  foreign key (patient_id) references public.patients (id) on delete restrict;

-- Normalised columns, immutable columns, updated_at.
create function private.tg_patients_normalize()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id
       or new.muna_id is distinct from old.muna_id
       or new.created_by is distinct from old.created_by
       or new.created_at is distinct from old.created_at then
      raise exception 'VALIDATION'
        using errcode = '22023', detail = 'id, muna_id, created_by and created_at cannot be changed';
    end if;
    new.updated_at := now();
  end if;

  new.full_name_norm := private.normalize_text(new.full_name);
  new.phone_digits   := private.digits_only(new.phone);
  if new.full_name_norm is null then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'full_name';
  end if;
  if new.phone_digits is null then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'phone';
  end if;
  return new;
end
$$;

create trigger patients_normalize
  before insert or update on public.patients
  for each row execute function private.tg_patients_normalize();

-- One audit row per create and per real update (field names only, Q17).
create function private.tg_patients_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor   uuid := private.current_actor_id();
  v_changed text[] := '{}';
  v_field   text;
begin
  if v_actor is null then
    raise exception 'UNAUTHENTICATED'
      using errcode = '28000', detail = 'patient changes require an identified actor';
  end if;

  if tg_op = 'INSERT' then
    perform private.write_audit(
      v_actor, 'create', 'patient', new.id, new.id,
      jsonb_build_object('muna_id', new.muna_id));
    return null;
  end if;

  foreach v_field in array array['full_name', 'sex', 'date_of_birth', 'phone', 'address',
                                 'next_of_kin_name', 'next_of_kin_phone'] loop
    if (to_jsonb(new) -> v_field) is distinct from (to_jsonb(old) -> v_field) then
      v_changed := v_changed || v_field;
    end if;
  end loop;

  if cardinality(v_changed) = 0 then
    return null;
  end if;
  perform private.write_audit(
    v_actor, 'update', 'patient', new.id, new.id,
    jsonb_build_object('changed_fields', to_jsonb(v_changed)));
  return null;
end
$$;

create trigger patients_audit
  after insert or update on public.patients
  for each row execute function private.tg_patients_audit();


-- -----------------------------------------------------------------------------
-- 3. Shared checks
-- -----------------------------------------------------------------------------

-- Active role of the caller, or UNAUTHENTICATED.
create function private.require_app_role()
returns public.user_role
language plpgsql
stable
set search_path = ''
as $$
declare
  v_role public.user_role;
begin
  if private.current_actor_id() is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  v_role := private.current_app_role();
  if v_role is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  return v_role;
end
$$;

-- Validates patient input; raises VALIDATION with the field name as detail.
create function private.validate_patient_input(
  p_full_name text, p_sex text, p_date_of_birth date, p_phone text, p_address text,
  p_next_of_kin_name text, p_next_of_kin_phone text
)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if private.normalize_text(p_full_name) is null or length(p_full_name) > 200 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'full_name';
  end if;
  if p_sex is null or btrim(p_sex) = '' or length(p_sex) > 50 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'sex';
  end if;
  if p_date_of_birth is null or p_date_of_birth < date '1900-01-01'
     or p_date_of_birth > private.clinic_today() then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'date_of_birth';
  end if;
  if private.digits_only(p_phone) is null or length(p_phone) > 40 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'phone';
  end if;
  if p_address is null or btrim(p_address) = '' or length(p_address) > 300 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'address';
  end if;
  if p_next_of_kin_name is not null and length(p_next_of_kin_name) > 200 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'next_of_kin_name';
  end if;
  if nullif(btrim(p_next_of_kin_phone), '') is not null
     and (private.digits_only(p_next_of_kin_phone) is null or length(p_next_of_kin_phone) > 40) then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'next_of_kin_phone';
  end if;
end
$$;


-- -----------------------------------------------------------------------------
-- 4. API functions (callable by authenticated)
-- -----------------------------------------------------------------------------

-- FR-1.4: by name (partial, accent-insensitive), phone digits, or Muna ID.
-- All 7 roles (Q23). Not audited (Q16). At most 50 rows.
create function public.search_patients(p_query text)
returns table (
  id             uuid,
  muna_id        text,
  full_name      text,
  sex            text,
  date_of_birth  date,
  phone          text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_name   text := private.normalize_text(p_query);
  v_digits text := private.digits_only(p_query);
  v_id     text := upper(btrim(coalesce(p_query, '')));
  v_like   text;
begin
  perform private.require_app_role();
  if v_name is null or length(v_name) < 2 or length(p_query) > 100 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'query';
  end if;
  -- User text is matched literally: escape the LIKE wildcards.
  v_like := replace(replace(replace(v_name, '\', '\\'), '%', '\%'), '_', '\_');

  return query
    select p.id, p.muna_id, p.full_name, p.sex, p.date_of_birth, p.phone
      from public.patients p
     where p.muna_id = v_id
        or (v_id ~ '^SP-[0-9-]+$' and p.muna_id like v_id || '%')
        or p.full_name_norm like '%' || v_like || '%'
        or (v_digits is not null and length(v_digits) >= 4 and p.phone_digits like '%' || v_digits || '%')
     order by (p.muna_id = v_id) desc, p.full_name_norm, p.date_of_birth
     limit 50;
end
$$;

-- Opens a patient record: one 'view' audit row after a successful read (Q16).
-- NOT_FOUND is identical for a missing or an inaccessible patient.
create function public.get_patient(p_patient_id uuid)
returns table (
  id                 uuid,
  muna_id            text,
  full_name          text,
  sex                text,
  date_of_birth      date,
  phone              text,
  address            text,
  next_of_kin_name   text,
  next_of_kin_phone  text,
  created_at         timestamptz,
  updated_at         timestamptz
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_actor uuid;
  r       public.patients%rowtype;
begin
  perform private.require_app_role();
  v_actor := private.current_actor_id();

  select * into r from public.patients p where p.id = p_patient_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;

  perform private.write_audit(v_actor, 'view', 'patient', r.id, r.id, '{}'::jsonb);

  return query select r.id, r.muna_id, r.full_name, r.sex, r.date_of_birth, r.phone, r.address,
                      r.next_of_kin_name, r.next_of_kin_phone, r.created_at, r.updated_at;
end
$$;

-- FR-1.1, FR-1.2, FR-1.5. Receptionist and Admin.
-- Returns {"status":"duplicates","matches":[...]} without saving when possible
-- duplicates exist and p_confirm_match_ids is not exactly that set of ids, or
-- {"status":"created","id":...,"muna_id":...}. The audit row is written by the
-- patients_audit trigger.
create function public.create_patient(
  p_full_name          text,
  p_sex                text,
  p_date_of_birth      date,
  p_phone              text,
  p_address            text,
  p_next_of_kin_name   text default null,
  p_next_of_kin_phone  text default null,
  p_confirm_match_ids  uuid[] default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_role     public.user_role;
  v_actor    uuid;
  v_name     text;
  v_digits   text;
  v_matches  jsonb;
  v_ids      uuid[];
  v_id       uuid;
  v_muna_id  text;
begin
  v_role := private.require_app_role();
  if v_role not in ('receptionist', 'admin') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  v_actor := private.current_actor_id();

  perform private.validate_patient_input(p_full_name, p_sex, p_date_of_birth, p_phone, p_address,
                                         p_next_of_kin_name, p_next_of_kin_phone);
  v_name   := private.normalize_text(p_full_name);
  v_digits := private.digits_only(p_phone);

  -- Serialise registrations so two concurrent saves cannot both miss each other.
  perform pg_advisory_xact_lock(hashtext('muna.create_patient'));

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id, 'muna_id', p.muna_id, 'full_name', p.full_name,
           'date_of_birth', p.date_of_birth, 'phone', p.phone) order by p.muna_id), '[]'::jsonb),
         coalesce(array_agg(p.id order by p.id), '{}')
    into v_matches, v_ids
    from public.patients p
   where (p.full_name_norm = v_name and p.date_of_birth = p_date_of_birth)
      or p.phone_digits = v_digits;

  if cardinality(v_ids) > 0 then
    if p_confirm_match_ids is null
       or not (v_ids <@ p_confirm_match_ids and p_confirm_match_ids <@ v_ids) then
      return jsonb_build_object('status', 'duplicates', 'matches', v_matches);
    end if;
  end if;

  v_muna_id := private.next_muna_id();
  insert into public.patients (muna_id, full_name, sex, date_of_birth, phone, address,
                               next_of_kin_name, next_of_kin_phone, created_by,
                               full_name_norm, phone_digits)
  values (v_muna_id, btrim(p_full_name), btrim(p_sex), p_date_of_birth, btrim(p_phone), btrim(p_address),
          nullif(btrim(p_next_of_kin_name), ''), nullif(btrim(p_next_of_kin_phone), ''), v_actor,
          v_name, v_digits)
  returning id into v_id;

  return jsonb_build_object('status', 'created', 'id', v_id, 'muna_id', v_muna_id);
end
$$;

-- FR-1.6. Receptionist and Admin. Replaces all editable fields; no duplicate
-- check (Q25). One audit row with changed field names (trigger), none if
-- nothing changed.
create function public.update_patient(
  p_patient_id         uuid,
  p_full_name          text,
  p_sex                text,
  p_date_of_birth      date,
  p_phone              text,
  p_address            text,
  p_next_of_kin_name   text default null,
  p_next_of_kin_phone  text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_role public.user_role;
  v_id   uuid;
begin
  v_role := private.require_app_role();
  if v_role not in ('receptionist', 'admin') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  perform private.validate_patient_input(p_full_name, p_sex, p_date_of_birth, p_phone, p_address,
                                         p_next_of_kin_name, p_next_of_kin_phone);

  update public.patients p
     set full_name         = btrim(p_full_name),
         sex               = btrim(p_sex),
         date_of_birth     = p_date_of_birth,
         phone             = btrim(p_phone),
         address           = btrim(p_address),
         next_of_kin_name  = nullif(btrim(p_next_of_kin_name), ''),
         next_of_kin_phone = nullif(btrim(p_next_of_kin_phone), '')
   where p.id = p_patient_id
  returning p.id into v_id;

  if v_id is null then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  return jsonb_build_object('status', 'updated', 'id', v_id);
end
$$;


-- -----------------------------------------------------------------------------
-- 5. Ownership, privileges, RLS
-- -----------------------------------------------------------------------------
alter function private.next_muna_id()                 owner to muna_definer;
alter function private.tg_patients_normalize()        owner to muna_definer;
alter function private.tg_patients_audit()            owner to muna_definer;
alter function private.require_app_role()             owner to muna_definer;
alter function private.validate_patient_input(text, text, date, text, text, text, text) owner to muna_definer;
alter function public.search_patients(text)           owner to muna_definer;
alter function public.get_patient(uuid)               owner to muna_definer;
alter function public.create_patient(text, text, date, text, text, text, text, uuid[]) owner to muna_definer;
alter function public.update_patient(uuid, text, text, date, text, text, text, text) owner to muna_definer;

revoke all on all functions in schema private from public, anon, authenticated, service_role;
revoke all on function public.search_patients(text) from public, anon, authenticated, service_role;
revoke all on function public.get_patient(uuid) from public, anon, authenticated, service_role;
revoke all on function public.create_patient(text, text, date, text, text, text, text, uuid[])
  from public, anon, authenticated, service_role;
revoke all on function public.update_patient(uuid, text, text, date, text, text, text, text)
  from public, anon, authenticated, service_role;

grant execute on function public.search_patients(text) to authenticated;
grant execute on function public.get_patient(uuid) to authenticated;
grant execute on function public.create_patient(text, text, date, text, text, text, text, uuid[]) to authenticated;
grant execute on function public.update_patient(uuid, text, text, date, text, text, text, text) to authenticated;

revoke all on table public.patients from public, anon, authenticated, service_role;
revoke all on table private.muna_id_counters from public, anon, authenticated, service_role;

grant select, insert on table public.patients to muna_definer;
grant update (full_name, sex, date_of_birth, phone, address, next_of_kin_name, next_of_kin_phone,
              full_name_norm, phone_digits, updated_at)
  on table public.patients to muna_definer;
grant select, insert, update on table private.muna_id_counters to muna_definer;

alter table public.patients enable row level security;
alter table private.muna_id_counters enable row level security;

-- Second layer behind the functions' own checks (SRS §9.3: every active role
-- reads demographics; Reception and Admin write).
create policy patients_definer_select
  on public.patients for select to muna_definer
  using ((select private.current_app_role()) is not null);
create policy patients_definer_insert
  on public.patients for insert to muna_definer
  with check ((select private.current_app_role()) in ('receptionist', 'admin')
              and created_by = (select private.current_actor_id()));
create policy patients_definer_update
  on public.patients for update to muna_definer
  using ((select private.current_app_role()) in ('receptionist', 'admin'))
  with check ((select private.current_app_role()) in ('receptionist', 'admin'));

create policy muna_id_counters_definer
  on private.muna_id_counters for all to muna_definer
  using ((select private.current_app_role()) in ('receptionist', 'admin'))
  with check ((select private.current_app_role()) in ('receptionist', 'admin'));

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
