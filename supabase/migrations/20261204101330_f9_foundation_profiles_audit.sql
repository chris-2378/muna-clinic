-- =============================================================================
-- Muna Clinic · F9 foundation (migration 1)
--
-- Scope: extensions, the muna_definer role, the private schema and helpers,
-- the user_role enum, profiles, audit_logs (append-only), account provisioning
-- (including the one-time first-Admin bootstrap), set_my_language and
-- admin_list_audit_logs.
--
-- Design: docs/OPEN-QUESTIONS.md and the reviewed schema proposal (rev 5.1).
-- SRS refs: §9.2, §9.3, FR-9.1, FR-9.2, FR-9.4, FR-9.5, FR-9.7, L-1, NFR-2/3/4.
--
-- NOT in this migration (deferred, see the PR description):
--   * patients / Muna ID / visits / queue_entries  -> migration 2+
--   * service-role actor path (print, access_denied, admin_set_*) -> after the
--     service-role detection gate (G5-G12) has been proven
--
-- Conventions:
--   * Elevated (SECURITY DEFINER) functions are owned by muna_definer, which is
--     NOLOGIN and NOBYPASSRLS, so RLS still applies inside them.
--   * Every function sets search_path = '' and schema-qualifies non-catalog names.
--   * No application role (anon, authenticated, service_role, muna_definer) gets
--     DELETE or TRUNCATE on any table (NFR-4).
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Extensions (accent-insensitive search, FR-1.4; used from migration 2)
-- -----------------------------------------------------------------------------
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;


-- -----------------------------------------------------------------------------
-- 2. muna_definer: owner of elevated functions. Cannot log in, cannot bypass
--    RLS, owns no tables.
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'muna_definer') then
    create role muna_definer nologin nobypassrls nosuperuser nocreaterole nocreatedb noreplication;
  end if;
end
$$;

-- Refuse to continue if a pre-existing role has unsafe attributes.
do $$
declare
  r record;
begin
  select * into r from pg_catalog.pg_roles where rolname = 'muna_definer';
  if r.rolcanlogin or r.rolbypassrls or r.rolsuper or r.rolcreaterole
     or r.rolcreatedb or r.rolreplication then
    raise exception 'muna_definer exists with unsafe attributes; aborting migration';
  end if;
end
$$;

-- The migration role must be a member to transfer function ownership.
grant muna_definer to postgres;


-- -----------------------------------------------------------------------------
-- 3. private schema (never exposed through the Data API)
-- -----------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon, authenticated, service_role;
grant usage on schema private to muna_definer;
-- The Auth service fires private.handle_new_user(); it gets schema USAGE only,
-- no privileges on any object in it.
grant usage on schema private to supabase_auth_admin;

grant usage on schema extensions to muna_definer;
grant usage on schema public to muna_definer;

-- Temporary: ALTER ... OWNER TO requires the new owner to have CREATE on the
-- schema. Revoked again at the end of this migration (section 10).
grant create on schema private to muna_definer;
grant create on schema public to muna_definer;


-- -----------------------------------------------------------------------------
-- 4. Generic helpers
-- -----------------------------------------------------------------------------

-- Clinic timezone (Q3, approved: Africa/Douala). The only place in the database
-- that names it; the app's equivalent is src/lib/time.ts.
create function private.clinic_timezone()
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select 'Africa/Douala'::text
$$;

create function private.clinic_today()
returns date
language sql
stable
parallel safe
set search_path = ''
as $$
  select (now() at time zone private.clinic_timezone())::date
$$;

-- Lower-case, accent-free, single-spaced text; NULL when nothing is left.
-- STABLE, not IMMUTABLE: extensions.unaccent() is declared STABLE.
-- Combining marks (U+0300-U+036F) are stripped as well, so a "name" made only
-- of accents normalises to NULL and is rejected by validation.
create function private.normalize_text(p_value text)
returns text
language sql
stable
parallel safe
set search_path = ''
as $$
  select nullif(
    btrim(
      regexp_replace(
        regexp_replace(
          lower(extensions.unaccent('extensions.unaccent'::regdictionary, p_value)),
          '[' || chr(768) || '-' || chr(879) || ']', '', 'g'),  -- U+0300..U+036F combining marks
        '[[:space:]' || chr(160) || ']+', ' ', 'g')),  -- whitespace incl. U+00A0
    '')
$$;

-- Digits only; NULL when no digit is left (e.g. "+-() ").
create function private.digits_only(p_value text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select nullif(regexp_replace(coalesce(p_value, ''), '[^0-9]', '', 'g'), '')
$$;


-- -----------------------------------------------------------------------------
-- 5. Roles and profiles (SRS §9.2, FR-9.2, FR-9.7, L-1)
-- -----------------------------------------------------------------------------
create type public.user_role as enum (
  'admin', 'receptionist', 'nurse', 'doctor', 'lab_tech', 'pharmacist', 'cashier'
);

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete restrict,
  full_name   text not null check (btrim(full_name) <> ''),
  role        public.user_role not null,
  language    text not null default 'en' check (language in ('en', 'fr')),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

comment on table public.profiles is
  'One row per staff account. Created only by private.handle_new_user(); never deleted (FR-9.7).';


-- -----------------------------------------------------------------------------
-- 6. Actor resolution
--
-- This migration resolves the actor from the verified request JWT only (the
-- same source as auth.uid(), read directly so muna_definer needs no rights in
-- the auth schema). The service-role branch (muna.actor_id) is deliberately
-- NOT implemented until the detection gate G5-G12 is proven; until then a
-- service-role request has no actor and every check fails closed.
-- -----------------------------------------------------------------------------
create function private.request_user_id()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_sub text;
begin
  v_sub := coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'sub'
  );
  if v_sub is null then
    return null;
  end if;
  return v_sub::uuid;
exception
  when invalid_text_representation then
    return null;
end
$$;

create function private.current_actor_id()
returns uuid
language sql
stable
set search_path = ''
as $$
  select private.request_user_id()
$$;

-- Role of the current actor, or NULL when the profile is missing or inactive.
-- SECURITY INVOKER: it only reads the caller's own row, which both
-- authenticated (own-row policy) and muna_definer (definer policy) may read.
-- Profiles policies never call it, so there is no recursion.
create function private.current_app_role()
returns public.user_role
language sql
stable
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = private.current_actor_id()
    and p.is_active
$$;


-- -----------------------------------------------------------------------------
-- 7. audit_logs (SRS §9.2, FR-9.4, FR-9.5; insert-only)
-- -----------------------------------------------------------------------------
create table public.audit_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references public.profiles (id) on delete restrict,
  action      text not null check (action in ('view', 'create', 'update', 'print', 'access_denied')),
  entity      text not null check (entity in ('patient', 'visit', 'queue_entry', 'profile')),
  entity_id   uuid,
  patient_id  uuid,  -- FK to public.patients is added by the patients migration
  details     jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  at          timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  -- Every row has an actor, except the single first-Admin bootstrap row:
  -- no actor existed before the first Admin (details.bootstrap = true).
  constraint audit_logs_actor_required check (
    user_id is not null
    or (action = 'create' and entity = 'profile' and details ->> 'bootstrap' = 'true')
  )
);

-- At most one bootstrap event can ever exist.
create unique index audit_logs_single_bootstrap
  on public.audit_logs ((details ->> 'bootstrap'))
  where details ->> 'bootstrap' = 'true';

create index audit_logs_patient_at on public.audit_logs (patient_id, at desc);
create index audit_logs_user_at    on public.audit_logs (user_id, at desc);
create index audit_logs_at         on public.audit_logs (at desc);

comment on table public.audit_logs is
  'Append-only access log. Application roles have no UPDATE/DELETE/TRUNCATE; '
  'triggers also reject them while installed.';

-- Reject UPDATE, DELETE and TRUNCATE for every role while installed. A table
-- owner or migration operator could disable/drop these triggers; that would be
-- a reviewed migration.
create function private.tg_audit_logs_block_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'AUDIT_LOG_IMMUTABLE'
    using errcode = '42501',
          detail = 'audit_logs rows cannot be updated, deleted or truncated';
end
$$;

create trigger audit_logs_block_update_delete
  before update or delete on public.audit_logs
  for each row execute function private.tg_audit_logs_block_changes();

create trigger audit_logs_block_truncate
  before truncate on public.audit_logs
  for each statement execute function private.tg_audit_logs_block_changes();

-- Single insert path, called only from muna_definer-owned code.
create function private.write_audit(
  p_user_id    uuid,
  p_action     text,
  p_entity     text,
  p_entity_id  uuid,
  p_patient_id uuid,
  p_details    jsonb
)
returns void
language sql
volatile
set search_path = ''
as $$
  insert into public.audit_logs (user_id, action, entity, entity_id, patient_id, details)
  values (p_user_id, p_action, p_entity, p_entity_id, p_patient_id, coalesce(p_details, '{}'::jsonb))
$$;


-- -----------------------------------------------------------------------------
-- 8. Profile audit trigger and account provisioning
-- -----------------------------------------------------------------------------

-- One audit row per real profile change (role, is_active, language values;
-- full_name as a field name only). Fails closed without an actor.
create function private.tg_profiles_audit_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor   uuid := private.current_actor_id();
  v_changed text[] := '{}';
  v_changes jsonb := '{}'::jsonb;
begin
  if new.id is distinct from old.id or new.created_at is distinct from old.created_at then
    raise exception 'VALIDATION'
      using errcode = '22023', detail = 'profiles.id and created_at cannot be changed';
  end if;

  if new.role is distinct from old.role then
    v_changed := v_changed || 'role'::text;
    v_changes := v_changes || jsonb_build_object('role', jsonb_build_object('old', old.role, 'new', new.role));
  end if;
  if new.is_active is distinct from old.is_active then
    v_changed := v_changed || 'is_active'::text;
    v_changes := v_changes || jsonb_build_object('is_active', jsonb_build_object('old', old.is_active, 'new', new.is_active));
  end if;
  if new.language is distinct from old.language then
    v_changed := v_changed || 'language'::text;
    v_changes := v_changes || jsonb_build_object('language', jsonb_build_object('old', old.language, 'new', new.language));
  end if;
  if new.full_name is distinct from old.full_name then
    v_changed := v_changed || 'full_name'::text;
  end if;

  if cardinality(v_changed) = 0 then
    return null;  -- no real change: no audit row
  end if;
  if v_actor is null then
    raise exception 'UNAUTHENTICATED'
      using errcode = '28000', detail = 'profile changes require an identified actor';
  end if;

  perform private.write_audit(
    v_actor, 'update', 'profile', new.id, null,
    jsonb_build_object('changed_fields', to_jsonb(v_changed), 'changes', v_changes)
  );
  return null;
end
$$;

create trigger profiles_audit_update
  after update on public.profiles
  for each row execute function private.tg_profiles_audit_update();

-- Creates the staff profile and its audit row (FR-9.1), once, in the same
-- transaction as the auth.users change that first supplies a role.
--
-- Fires on INSERT and on UPDATE OF raw_app_meta_data, because the Auth admin
-- API may insert the user first and merge app_metadata in a second statement
-- of the same transaction (review finding C1). Rules:
--   * A profile already exists  -> do nothing. app_metadata never changes a
--     profile after provisioning; role/is_active change only through audited
--     Admin functions.
--   * No role in app_metadata    -> do nothing. A user without a profile has no
--     app role, so every function and policy denies it (fail closed).
--   * Role present               -> validate and provision, or raise, which
--     rolls back the whole Auth operation.
-- Reads app_metadata only (users cannot change it); user_metadata is ignored.
-- The app must never authorise from app_metadata: it is copied into JWTs and
-- goes stale. Authorisation always reads public.profiles.
--
--   Ordinary account: app_metadata = { role, full_name, created_by }.
--     created_by must be an ACTIVE admin; the audit actor is that admin.
--   First-Admin bootstrap: created_by absent, role = 'admin', and no admin
--     profile exists yet. No actor exists, so user_id is NULL and
--     details.bootstrap = true marks this one-time event.
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta        jsonb := coalesce(new.raw_app_meta_data, '{}'::jsonb);
  v_role_text   text := v_meta ->> 'role';
  v_full_name   text := btrim(coalesce(v_meta ->> 'full_name', ''));
  v_creator_txt text := nullif(v_meta ->> 'created_by', '');
  v_role        public.user_role;
  v_creator     uuid;
begin
  if v_role_text is null then
    return new;  -- not (yet) provisioned
  end if;

  -- Serialise provisioning: prevents double profiles and racing bootstraps.
  perform pg_advisory_xact_lock(hashtext('muna.provision_user'));

  if exists (select 1 from public.profiles p where p.id = new.id) then
    return new;  -- already provisioned; app_metadata changes are ignored
  end if;

  if not (v_role_text = any (enum_range(null::public.user_role)::text[])) then
    raise exception 'PROFILE_PROVISIONING_FAILED'
      using errcode = '22023', detail = 'app_metadata.role is not a valid role';
  end if;
  v_role := v_role_text::public.user_role;

  if v_full_name = '' then
    raise exception 'PROFILE_PROVISIONING_FAILED'
      using errcode = '22023', detail = 'app_metadata.full_name is required';
  end if;

  if v_creator_txt is null then
    if v_role <> 'admin' or exists (select 1 from public.profiles p where p.role = 'admin') then
      raise exception 'PROFILE_PROVISIONING_FAILED'
        using errcode = '42501', detail = 'app_metadata.created_by (an active admin) is required';
    end if;

    insert into public.profiles (id, full_name, role) values (new.id, v_full_name, v_role);
    perform private.write_audit(
      null, 'create', 'profile', new.id, null,
      jsonb_build_object('bootstrap', true, 'role', v_role)
    );
    return new;
  end if;

  begin
    v_creator := v_creator_txt::uuid;
  exception
    when invalid_text_representation then
      raise exception 'PROFILE_PROVISIONING_FAILED'
        using errcode = '22023', detail = 'app_metadata.created_by is not a valid id';
  end;

  if not exists (
    select 1 from public.profiles p
    where p.id = v_creator and p.role = 'admin' and p.is_active
  ) then
    raise exception 'PROFILE_PROVISIONING_FAILED'
      using errcode = '42501', detail = 'app_metadata.created_by is not an active admin';
  end if;

  insert into public.profiles (id, full_name, role) values (new.id, v_full_name, v_role);
  perform private.write_audit(
    v_creator, 'create', 'profile', new.id, null,
    jsonb_build_object('role', v_role)
  );
  return new;
end
$$;

create trigger muna_on_auth_user_provision
  after insert or update of raw_app_meta_data on auth.users
  for each row execute function private.handle_new_user();


-- -----------------------------------------------------------------------------
-- 9. API functions (callable by authenticated)
-- -----------------------------------------------------------------------------

-- L-1: the signed-in user changes their own language. Audited by the profile
-- trigger (one row, none if unchanged).
create function public.set_my_language(p_language text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.current_actor_id();
begin
  if v_actor is null or private.current_app_role() is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if p_language is null or p_language not in ('en', 'fr') then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'language must be en or fr';
  end if;

  update public.profiles
     set language = p_language
   where id = v_actor
     and language is distinct from p_language;
end
$$;

-- FR-9.5: only the Admin views the access log, filtered by user, patient and
-- date. Joins staff names (profiles are otherwise own-row only, Q19).
create function public.admin_list_audit_logs(
  p_user_id    uuid default null,
  p_patient_id uuid default null,
  p_from       timestamptz default null,
  p_to         timestamptz default null,
  p_limit      integer default 100,
  p_offset     integer default 0
)
returns table (
  id             uuid,
  at             timestamptz,
  user_id        uuid,
  user_full_name text,
  action         text,
  entity         text,
  entity_id      uuid,
  patient_id     uuid,
  details        jsonb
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
  if private.current_actor_id() is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  v_role := private.current_app_role();
  if v_role is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if v_role <> 'admin' then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 500 or p_offset is null or p_offset < 0 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'limit must be 1-500 and offset >= 0';
  end if;

  return query
    select a.id, a.at, a.user_id, p.full_name, a.action, a.entity, a.entity_id, a.patient_id, a.details
      from public.audit_logs a
      left join public.profiles p on p.id = a.user_id
     where (p_user_id is null or a.user_id = p_user_id)
       and (p_patient_id is null or a.patient_id = p_patient_id)
       and (p_from is null or a.at >= p_from)
       and (p_to is null or a.at < p_to)
     order by a.at desc, a.id
     limit p_limit offset p_offset;
end
$$;


-- -----------------------------------------------------------------------------
-- 10. Ownership, table privileges, RLS policies, function grants
-- -----------------------------------------------------------------------------

-- 10a. All Muna functions are owned by muna_definer.
alter function private.clinic_timezone()                owner to muna_definer;
alter function private.clinic_today()                   owner to muna_definer;
alter function private.normalize_text(text)             owner to muna_definer;
alter function private.digits_only(text)                owner to muna_definer;
alter function private.request_user_id()                owner to muna_definer;
alter function private.current_actor_id()               owner to muna_definer;
alter function private.current_app_role()               owner to muna_definer;
alter function private.tg_audit_logs_block_changes()    owner to muna_definer;
alter function private.write_audit(uuid, text, text, uuid, uuid, jsonb) owner to muna_definer;
alter function private.tg_profiles_audit_update()       owner to muna_definer;
alter function private.handle_new_user()               owner to muna_definer;
alter function public.set_my_language(text)             owner to muna_definer;
alter function public.admin_list_audit_logs(uuid, uuid, timestamptz, timestamptz, integer, integer) owner to muna_definer;

-- 10b. Function EXECUTE: nothing by default (PostgreSQL grants PUBLIC; Supabase
-- adds anon/authenticated/service_role defaults in public).
revoke all on all functions in schema private from public, anon, authenticated, service_role;
revoke all on function public.set_my_language(text)
  from public, anon, authenticated, service_role;
revoke all on function public.admin_list_audit_logs(uuid, uuid, timestamptz, timestamptz, integer, integer)
  from public, anon, authenticated, service_role;

grant execute on function public.set_my_language(text) to authenticated;
grant execute on function public.admin_list_audit_logs(uuid, uuid, timestamptz, timestamptz, integer, integer)
  to authenticated;
-- muna_definer owns every function above, so it can already execute them.

-- 10c. Tables: start from nothing, then grant the minimum.
revoke all on table public.profiles   from public, anon, authenticated, service_role;
revoke all on table public.audit_logs from public, anon, authenticated, service_role;

grant select on table public.profiles to authenticated;
grant select, insert on table public.profiles to muna_definer;
grant update (language) on table public.profiles to muna_definer;

grant select, insert on table public.audit_logs to muna_definer;
-- authenticated and service_role: no privileges on audit_logs (Q28).

-- 10d. RLS.
alter table public.profiles   enable row level security;
alter table public.audit_logs enable row level security;

-- profiles: a signed-in user reads only their own row (Q19).
create policy profiles_select_own
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

-- profiles: muna_definer-owned code (role lookup, provisioning, language).
create policy profiles_definer_select
  on public.profiles for select to muna_definer
  using (true);
create policy profiles_definer_insert
  on public.profiles for insert to muna_definer
  with check (true);
create policy profiles_definer_update_own
  on public.profiles for update to muna_definer
  using (id = (select private.current_actor_id()))
  with check (id = (select private.current_actor_id()));

-- audit_logs: muna_definer-owned code may insert; only an active Admin actor
-- may read (second layer behind admin_list_audit_logs' own check).
create policy audit_logs_definer_insert
  on public.audit_logs for insert to muna_definer
  with check (true);
create policy audit_logs_definer_select_admin
  on public.audit_logs for select to muna_definer
  using ((select private.current_app_role()) = 'admin');

-- 10e. Drop the temporary CREATE rights (ownership is kept).
revoke create on schema private from muna_definer;
revoke create on schema public  from muna_definer;

-- 10f. Safety assertions: abort the whole migration if any of these fail.
do $$
declare
  v_api_role text;
begin
  -- No API-facing role may become muna_definer (it would run as the owner of
  -- every elevated function). A JWT with role "muna_definer" must be refused.
  foreach v_api_role in array array['authenticator', 'anon', 'authenticated', 'service_role'] loop
    if exists (select 1 from pg_catalog.pg_roles where rolname = v_api_role)
       and pg_catalog.pg_has_role(v_api_role, 'muna_definer', 'MEMBER') then
      raise exception 'role % can assume muna_definer; aborting migration', v_api_role;
    end if;
  end loop;

  -- muna_definer must own no table (otherwise RLS would not apply to it).
  if exists (select 1 from pg_catalog.pg_class c
             where c.relowner = (select oid from pg_catalog.pg_roles where rolname = 'muna_definer')) then
    raise exception 'muna_definer owns a relation; aborting migration';
  end if;

  -- No temporary CREATE right may survive.
  if pg_catalog.has_schema_privilege('muna_definer', 'public', 'CREATE')
     or pg_catalog.has_schema_privilege('muna_definer', 'private', 'CREATE') then
    raise exception 'muna_definer still has CREATE on a schema; aborting migration';
  end if;
end
$$;
