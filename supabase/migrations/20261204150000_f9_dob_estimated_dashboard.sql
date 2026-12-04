-- =============================================================================
-- Migration 5: estimated date of birth + dashboard reads (integration with
-- Nemia's front-end, feat/mobile-dashboards-profile).
--
-- 1. patients.dob_is_estimated (front-end decision 2): when only an age is
--    known, the screen stores 1 January of the estimated birth year and sets
--    this flag. The database stores the flag; it does not compute the date.
--    Returned by search/get/duplicates, accepted by create/update (REQUIRED
--    parameter on both, so an update can never silently clear it), and listed
--    in the update audit row's changed_fields.
-- 2. patient_stats(): counts only (no patient data, not audited).
--    Roles that may search patients on screen: admin, receptionist, nurse, doctor.
-- 3. list_recent_patients(p_limit): newest registrations for the registration
--    desk (receptionist, admin). Not audited, like search (Q16).
--
-- Same pattern as migrations 1-4: SECURITY DEFINER, owner muna_definer,
-- search_path '', role checked inside, EXECUTE for authenticated only.
-- Functions whose arguments or result change are dropped and re-created.
-- =============================================================================

-- Ownership changes below need CREATE on the schemas (revoked again at the end).
grant create on schema private to muna_definer;
grant create on schema public  to muna_definer;

alter table public.patients
  add column dob_is_estimated boolean not null default false;

comment on column public.patients.dob_is_estimated is
  'True when date_of_birth is 1 January of an estimated year (age known, date unknown).';

-- -----------------------------------------------------------------------------
-- Audit trigger: also report dob_is_estimated as a changed field.
-- -----------------------------------------------------------------------------
create or replace function private.tg_patients_audit()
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

  foreach v_field in array array['full_name', 'sex', 'date_of_birth', 'dob_is_estimated', 'phone',
                                 'address', 'next_of_kin_name', 'next_of_kin_phone'] loop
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
alter function private.tg_patients_audit() owner to muna_definer;

-- -----------------------------------------------------------------------------
-- search_patients: + dob_is_estimated, address
-- -----------------------------------------------------------------------------
drop function public.search_patients(text);

create function public.search_patients(p_query text)
returns table (
  id                uuid,
  muna_id           text,
  full_name         text,
  sex               text,
  date_of_birth     date,
  dob_is_estimated  boolean,
  phone             text,
  address           text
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
  v_like := replace(replace(replace(v_name, '\', '\\'), '%', '\%'), '_', '\_');

  return query
    select p.id, p.muna_id, p.full_name, p.sex, p.date_of_birth, p.dob_is_estimated, p.phone, p.address
      from public.patients p
     where p.muna_id = v_id
        or (v_id ~ '^SP-[0-9-]+$' and p.muna_id like v_id || '%')
        or p.full_name_norm like '%' || v_like || '%'
        or (v_digits is not null and length(v_digits) >= 4 and p.phone_digits like '%' || v_digits || '%')
     order by (p.muna_id = v_id) desc, p.full_name_norm, p.date_of_birth
     limit 50;
end
$$;

-- -----------------------------------------------------------------------------
-- get_patient: + dob_is_estimated, created_by
-- -----------------------------------------------------------------------------
drop function public.get_patient(uuid);

create function public.get_patient(p_patient_id uuid)
returns table (
  id                 uuid,
  muna_id            text,
  full_name          text,
  sex                text,
  date_of_birth      date,
  dob_is_estimated   boolean,
  phone              text,
  address            text,
  next_of_kin_name   text,
  next_of_kin_phone  text,
  created_by         uuid,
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

  return query select r.id, r.muna_id, r.full_name, r.sex, r.date_of_birth, r.dob_is_estimated,
                      r.phone, r.address, r.next_of_kin_name, r.next_of_kin_phone,
                      r.created_by, r.created_at, r.updated_at;
end
$$;

-- -----------------------------------------------------------------------------
-- create_patient: + p_dob_is_estimated (required); duplicates carry the
-- fields the duplicate screen shows.
-- -----------------------------------------------------------------------------
drop function public.create_patient(text, text, date, text, text, text, text, uuid[]);

create function public.create_patient(
  p_full_name          text,
  p_sex                text,
  p_date_of_birth      date,
  p_dob_is_estimated   boolean,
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
  v_created  timestamptz;
begin
  v_role := private.require_app_role();
  if v_role not in ('receptionist', 'admin') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  v_actor := private.current_actor_id();

  perform private.validate_patient_input(p_full_name, p_sex, p_date_of_birth, p_phone, p_address,
                                         p_next_of_kin_name, p_next_of_kin_phone);
  if p_dob_is_estimated is null then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'dob_is_estimated';
  end if;
  v_name   := private.normalize_text(p_full_name);
  v_digits := private.digits_only(p_phone);

  perform pg_advisory_xact_lock(hashtext('muna.create_patient'));

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', p.id, 'muna_id', p.muna_id, 'full_name', p.full_name, 'sex', p.sex,
           'date_of_birth', p.date_of_birth, 'dob_is_estimated', p.dob_is_estimated,
           'phone', p.phone, 'address', p.address) order by p.muna_id), '[]'::jsonb),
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
  insert into public.patients (muna_id, full_name, sex, date_of_birth, dob_is_estimated, phone, address,
                               next_of_kin_name, next_of_kin_phone, created_by,
                               full_name_norm, phone_digits)
  values (v_muna_id, btrim(p_full_name), btrim(p_sex), p_date_of_birth, p_dob_is_estimated,
          btrim(p_phone), btrim(p_address),
          nullif(btrim(p_next_of_kin_name), ''), nullif(btrim(p_next_of_kin_phone), ''), v_actor,
          v_name, v_digits)
  returning id, created_at into v_id, v_created;

  return jsonb_build_object('status', 'created', 'id', v_id, 'muna_id', v_muna_id,
                            'created_at', v_created, 'created_by', v_actor);
end
$$;

-- -----------------------------------------------------------------------------
-- update_patient: + p_dob_is_estimated (required). Still no duplicate check (Q25).
-- -----------------------------------------------------------------------------
drop function public.update_patient(uuid, text, text, date, text, text, text, text);

create function public.update_patient(
  p_patient_id         uuid,
  p_full_name          text,
  p_sex                text,
  p_date_of_birth      date,
  p_dob_is_estimated   boolean,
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
  r      public.patients%rowtype;
begin
  v_role := private.require_app_role();
  if v_role not in ('receptionist', 'admin') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  perform private.validate_patient_input(p_full_name, p_sex, p_date_of_birth, p_phone, p_address,
                                         p_next_of_kin_name, p_next_of_kin_phone);
  if p_dob_is_estimated is null then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'dob_is_estimated';
  end if;

  update public.patients p
     set full_name         = btrim(p_full_name),
         sex               = btrim(p_sex),
         date_of_birth     = p_date_of_birth,
         dob_is_estimated  = p_dob_is_estimated,
         phone             = btrim(p_phone),
         address           = btrim(p_address),
         next_of_kin_name  = nullif(btrim(p_next_of_kin_name), ''),
         next_of_kin_phone = nullif(btrim(p_next_of_kin_phone), '')
   where p.id = p_patient_id
  returning p.* into r;

  if r.id is null then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  -- The edited record, so the screen needs no second read (which would add a 'view' row).
  return jsonb_build_object(
    'status', 'updated', 'id', r.id, 'muna_id', r.muna_id, 'full_name', r.full_name, 'sex', r.sex,
    'date_of_birth', r.date_of_birth, 'dob_is_estimated', r.dob_is_estimated, 'phone', r.phone,
    'address', r.address, 'next_of_kin_name', r.next_of_kin_name,
    'next_of_kin_phone', r.next_of_kin_phone, 'created_by', r.created_by,
    'created_at', r.created_at, 'updated_at', r.updated_at);
end
$$;

-- -----------------------------------------------------------------------------
-- Dashboard reads
-- -----------------------------------------------------------------------------
create function public.patient_stats()
returns table (total bigint, registered_today bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_role public.user_role;
begin
  v_role := private.require_app_role();
  if v_role not in ('admin', 'receptionist', 'nurse', 'doctor') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return query
    select count(*),
           count(*) filter (where (p.created_at at time zone private.clinic_timezone())::date
                                  = private.clinic_today())
      from public.patients p;
end
$$;

create function public.list_recent_patients(p_limit integer default 5)
returns table (
  id                uuid,
  muna_id           text,
  full_name         text,
  sex               text,
  date_of_birth     date,
  dob_is_estimated  boolean,
  phone             text,
  address           text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_role public.user_role;
begin
  v_role := private.require_app_role();
  if v_role not in ('admin', 'receptionist') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return query
    select p.id, p.muna_id, p.full_name, p.sex, p.date_of_birth, p.dob_is_estimated, p.phone, p.address
      from public.patients p
     order by p.created_at desc, p.muna_id desc
     limit least(greatest(coalesce(p_limit, 5), 1), 10);
end
$$;

-- -----------------------------------------------------------------------------
-- Ownership and privileges
-- -----------------------------------------------------------------------------
alter function public.search_patients(text) owner to muna_definer;
alter function public.get_patient(uuid) owner to muna_definer;
alter function public.create_patient(text, text, date, boolean, text, text, text, text, uuid[]) owner to muna_definer;
alter function public.update_patient(uuid, text, text, date, boolean, text, text, text, text) owner to muna_definer;
alter function public.patient_stats() owner to muna_definer;
alter function public.list_recent_patients(integer) owner to muna_definer;

revoke all on function public.search_patients(text) from public, anon, authenticated, service_role;
revoke all on function public.get_patient(uuid) from public, anon, authenticated, service_role;
revoke all on function public.create_patient(text, text, date, boolean, text, text, text, text, uuid[])
  from public, anon, authenticated, service_role;
revoke all on function public.update_patient(uuid, text, text, date, boolean, text, text, text, text)
  from public, anon, authenticated, service_role;
revoke all on function public.patient_stats() from public, anon, authenticated, service_role;
revoke all on function public.list_recent_patients(integer) from public, anon, authenticated, service_role;

grant execute on function public.search_patients(text) to authenticated;
grant execute on function public.get_patient(uuid) to authenticated;
grant execute on function public.create_patient(text, text, date, boolean, text, text, text, text, uuid[]) to authenticated;
grant execute on function public.update_patient(uuid, text, text, date, boolean, text, text, text, text) to authenticated;
grant execute on function public.patient_stats() to authenticated;
grant execute on function public.list_recent_patients(integer) to authenticated;

revoke create on schema private from muna_definer;
revoke create on schema public  from muna_definer;
