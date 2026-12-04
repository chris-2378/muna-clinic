-- =============================================================================
-- Migration 6: staff accounts (FR-9.1, FR-9.2, FR-9.7, SRS 10 /admin/users)
--
-- * profiles.is_super_admin: one protected owner account. It is set once, at
--   provisioning, from app_metadata.super_admin (only the secret key can write
--   app_metadata, and only while no super admin exists). Nobody can demote or
--   deactivate it.
-- * admin_list_staff(): every profile, Admin only (emails are added by the
--   server from Supabase Auth).
-- * admin_update_staff(): name, role, active flag. Admin only. Never on
--   yourself (no self-lockout), never on the super admin (except their own
--   name), and never removes the last active admin. Audited by the existing
--   profile trigger (role/is_active old and new values).
-- * Accounts are still CREATED only through Supabase Auth with
--   app_metadata = { role, full_name, created_by: <active admin> } (the
--   provisioning trigger validates it and writes the 'create' audit row). There
--   is no public sign-up (FR-9.1).
-- * audit_logs: more entity types for the clinical modules (migration 7);
--   server_record_access_denied accepts them.
-- =============================================================================

grant create on schema private to muna_definer;
grant create on schema public  to muna_definer;

-- -----------------------------------------------------------------------------
-- 1. Super admin flag
-- -----------------------------------------------------------------------------
alter table public.profiles add column is_super_admin boolean not null default false;
create unique index profiles_single_super_admin on public.profiles (is_super_admin) where is_super_admin;
alter table public.profiles add constraint profiles_super_admin_is_admin
  check (not is_super_admin or (role = 'admin' and is_active));

comment on column public.profiles.is_super_admin is
  'The clinic owner account: an admin that no one can demote or deactivate. Set once at provisioning.';

-- Provisioning: unchanged rules, plus the one-time super admin flag.
create or replace function private.handle_new_user()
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
  v_super       boolean := coalesce((v_meta ->> 'super_admin') = 'true', false);
  v_role        public.user_role;
  v_creator     uuid;
begin
  if v_role_text is null then
    return new;  -- not (yet) provisioned
  end if;

  perform pg_advisory_xact_lock(hashtext('muna.provision_user'));

  if exists (select 1 from public.profiles p where p.id = new.id) then
    return new;  -- already provisioned; app_metadata changes are ignored
  end if;

  if not (v_role_text = any (enum_range(null::public.user_role)::text[])) then
    raise exception 'PROFILE_PROVISIONING_FAILED'
      using errcode = '22023', detail = 'app_metadata.role is not a valid role';
  end if;
  v_role := v_role_text::public.user_role;

  if v_full_name = '' or length(v_full_name) > 120 then
    raise exception 'PROFILE_PROVISIONING_FAILED'
      using errcode = '22023', detail = 'app_metadata.full_name is required';
  end if;

  if v_super and (v_role <> 'admin' or exists (select 1 from public.profiles p where p.is_super_admin)) then
    raise exception 'PROFILE_PROVISIONING_FAILED'
      using errcode = '42501', detail = 'super admin must be an admin, and there can be only one';
  end if;

  if v_creator_txt is null then
    if v_role <> 'admin' or exists (select 1 from public.profiles p where p.role = 'admin') then
      raise exception 'PROFILE_PROVISIONING_FAILED'
        using errcode = '42501', detail = 'app_metadata.created_by (an active admin) is required';
    end if;

    insert into public.profiles (id, full_name, role, is_super_admin) values (new.id, v_full_name, v_role, v_super);
    perform private.write_audit(
      null, 'create', 'profile', new.id, null,
      jsonb_build_object('bootstrap', true, 'role', v_role, 'super_admin', v_super)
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

  insert into public.profiles (id, full_name, role, is_super_admin) values (new.id, v_full_name, v_role, v_super);
  perform private.write_audit(
    v_creator, 'create', 'profile', new.id, null,
    jsonb_build_object('role', v_role, 'super_admin', v_super)
  );
  return new;
end
$$;

-- is_super_admin can never change after provisioning.
create function private.tg_profiles_protect()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_super_admin is distinct from old.is_super_admin then
    raise exception 'FORBIDDEN' using errcode = '42501', detail = 'is_super_admin cannot be changed';
  end if;
  return new;
end
$$;

create trigger profiles_protect
  before update on public.profiles
  for each row execute function private.tg_profiles_protect();

-- -----------------------------------------------------------------------------
-- 2. Admin functions
-- -----------------------------------------------------------------------------
create function private.require_admin()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_actor uuid := private.current_actor_id();
begin
  if v_actor is null or private.current_app_role() is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  if private.current_app_role() <> 'admin' then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  return v_actor;
end
$$;

create function public.admin_list_staff()
returns table (
  id              uuid,
  full_name       text,
  role            public.user_role,
  language        text,
  is_active       boolean,
  is_super_admin  boolean,
  created_at      timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  perform private.require_admin();
  return query
    select p.id, p.full_name, p.role, p.language, p.is_active, p.is_super_admin, p.created_at
      from public.profiles p
     order by p.is_active desc, p.full_name;
end
$$;

create function public.admin_update_staff(
  p_user_id   uuid,
  p_full_name text,
  p_role      public.user_role,
  p_is_active boolean
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor  uuid;
  r        public.profiles%rowtype;
  v_name   text := btrim(coalesce(p_full_name, ''));
begin
  v_actor := private.require_admin();
  if v_name = '' or length(v_name) > 120 then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'full_name';
  end if;
  if p_role is null or p_is_active is null then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'role';
  end if;

  perform pg_advisory_xact_lock(hashtext('muna.admin_update_staff'));
  select * into r from public.profiles p where p.id = p_user_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;

  -- No self-lockout, and the owner account cannot be demoted or deactivated.
  if (r.id = v_actor or r.is_super_admin) and (p_role <> r.role or p_is_active <> r.is_active) then
    raise exception 'FORBIDDEN' using errcode = '42501', detail = 'protected_account';
  end if;
  -- The super admin's name is changed only by the super admin.
  if r.is_super_admin and r.id <> v_actor and v_name <> r.full_name then
    raise exception 'FORBIDDEN' using errcode = '42501', detail = 'protected_account';
  end if;
  -- Never leave the clinic without an active admin (H2).
  if r.role = 'admin' and r.is_active and (p_role <> 'admin' or not p_is_active)
     and not exists (select 1 from public.profiles p
                      where p.role = 'admin' and p.is_active and p.id <> r.id) then
    raise exception 'FORBIDDEN' using errcode = '42501', detail = 'last_admin';
  end if;

  update public.profiles p
     set full_name = v_name, role = p_role, is_active = p_is_active
   where p.id = r.id;
end
$$;

-- -----------------------------------------------------------------------------
-- 3. Access log: entity types for the clinical modules
-- -----------------------------------------------------------------------------
alter table public.audit_logs drop constraint audit_logs_entity_check;
alter table public.audit_logs add constraint audit_logs_entity_check check (entity in (
  'patient', 'visit', 'queue_entry', 'profile', 'vitals', 'consultation', 'lab_request',
  'lab_result', 'prescription', 'dispensation', 'drug', 'drug_batch', 'alert', 'downtime_session'
));

create or replace function public.server_record_access_denied(p_actor_id uuid, p_route text, p_entity text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.bind_server_actor(p_actor_id);
  if p_route is null or length(p_route) > 200 or p_route !~ '^/[A-Za-z0-9/_\[\]-]*$' then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'route';
  end if;
  if p_entity is null or p_entity not in ('patient', 'visit', 'queue_entry', 'profile', 'vitals',
       'consultation', 'lab_request', 'lab_result', 'prescription', 'dispensation', 'drug',
       'drug_batch', 'alert', 'downtime_session') then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'entity';
  end if;
  perform private.write_audit(p_actor_id, 'access_denied', p_entity, null, null,
                              jsonb_build_object('route', p_route));
end
$$;

-- -----------------------------------------------------------------------------
-- 3b. Staff profile details (SRS v1.1 profile page): the user edits only their
-- own; name, email, role and active flag stay Admin-only. Audited with field
-- names only (no values).
-- -----------------------------------------------------------------------------
alter table public.profiles
  add column phone                   text check (phone ~ '^\+237[62][0-9]{8}$'),
  add column title                   text check (length(title) <= 100),
  add column registration_number     text check (length(registration_number) <= 60),
  add column emergency_contact_name  text check (length(emergency_contact_name) <= 100),
  add column emergency_contact_phone text check (emergency_contact_phone ~ '^\+237[62][0-9]{8}$'),
  add column photo                   text check (length(photo) <= 400000
                                                 and photo ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$'),
  add column details_updated_at      timestamptz;

create function public.update_my_profile(
  p_phone                   text,
  p_title                   text,
  p_registration_number     text,
  p_emergency_contact_name  text,
  p_emergency_contact_phone text
)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor   uuid;
  v_role    public.user_role;
  r         public.profiles%rowtype;
  v_reg     text := nullif(btrim(coalesce(p_registration_number, '')), '');
  v_changed text[] := '{}';
  v_now     timestamptz := now();
begin
  perform private.require_app_role();
  v_actor := private.current_actor_id();
  v_role := private.current_app_role();
  if v_role not in ('doctor', 'nurse', 'lab_tech', 'pharmacist') then
    v_reg := null;  -- registration numbers are for clinical roles only
  end if;
  select * into r from public.profiles p where p.id = v_actor for update;

  if r.phone is distinct from nullif(btrim(coalesce(p_phone, '')), '') then v_changed := v_changed || 'phone'::text; end if;
  if r.title is distinct from nullif(btrim(coalesce(p_title, '')), '') then v_changed := v_changed || 'title'::text; end if;
  if r.registration_number is distinct from v_reg then v_changed := v_changed || 'registration_number'::text; end if;
  if r.emergency_contact_name is distinct from nullif(btrim(coalesce(p_emergency_contact_name, '')), '') then
    v_changed := v_changed || 'emergency_contact_name'::text;
  end if;
  if r.emergency_contact_phone is distinct from nullif(btrim(coalesce(p_emergency_contact_phone, '')), '') then
    v_changed := v_changed || 'emergency_contact_phone'::text;
  end if;
  if cardinality(v_changed) = 0 then
    return r.details_updated_at;
  end if;

  begin
    update public.profiles p
       set phone = nullif(btrim(coalesce(p_phone, '')), ''),
           title = nullif(btrim(coalesce(p_title, '')), ''),
           registration_number = v_reg,
           emergency_contact_name = nullif(btrim(coalesce(p_emergency_contact_name, '')), ''),
           emergency_contact_phone = nullif(btrim(coalesce(p_emergency_contact_phone, '')), ''),
           details_updated_at = v_now
     where p.id = v_actor;
  exception when check_violation then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'profile';
  end;
  perform private.write_audit(v_actor, 'update', 'profile', v_actor, null,
                              jsonb_build_object('changed_fields', to_jsonb(v_changed)));
  return v_now;
end
$$;

-- p_photo: a small data URL (the screen resizes to 320 x 320), or null to remove.
create function public.set_my_photo(p_photo text)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_now   timestamptz := now();
begin
  perform private.require_app_role();
  v_actor := private.current_actor_id();
  begin
    update public.profiles p set photo = p_photo, details_updated_at = v_now where p.id = v_actor;
  exception when check_violation then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'photo';
  end;
  perform private.write_audit(v_actor, 'update', 'profile', v_actor, null,
                              jsonb_build_object('changed_fields', jsonb_build_array('photo'),
                                                 'removed', p_photo is null));
  return v_now;
end
$$;

-- -----------------------------------------------------------------------------
-- 4. Ownership, privileges, RLS
-- -----------------------------------------------------------------------------
alter function public.update_my_profile(text, text, text, text, text) owner to muna_definer;
alter function public.set_my_photo(text) owner to muna_definer;
revoke all on function public.update_my_profile(text, text, text, text, text) from public, anon, authenticated, service_role;
revoke all on function public.set_my_photo(text) from public, anon, authenticated, service_role;
grant execute on function public.update_my_profile(text, text, text, text, text) to authenticated;
grant execute on function public.set_my_photo(text) to authenticated;
grant update (phone, title, registration_number, emergency_contact_name, emergency_contact_phone, photo, details_updated_at)
  on table public.profiles to muna_definer;

alter function private.handle_new_user()             owner to muna_definer;
alter function private.tg_profiles_protect()         owner to muna_definer;
alter function private.require_admin()               owner to muna_definer;
alter function public.admin_list_staff()             owner to muna_definer;
alter function public.admin_update_staff(uuid, text, public.user_role, boolean) owner to muna_definer;
alter function public.server_record_access_denied(uuid, text, text) owner to muna_definer;

revoke all on all functions in schema private from public, anon, authenticated, service_role;
revoke all on function public.admin_list_staff() from public, anon, authenticated, service_role;
revoke all on function public.admin_update_staff(uuid, text, public.user_role, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_list_staff() to authenticated;
grant execute on function public.admin_update_staff(uuid, text, public.user_role, boolean) to authenticated;
-- server_record_access_denied keeps its grant (service_role only): CREATE OR REPLACE keeps privileges.

-- The admin function may change name, role and active flag; RLS limits it to admins.
grant update (full_name, role, is_active) on table public.profiles to muna_definer;
create policy profiles_definer_update_admin
  on public.profiles for update to muna_definer
  using ((select private.current_app_role()) = 'admin')
  with check ((select private.current_app_role()) = 'admin');

revoke create on schema private from muna_definer;
revoke create on schema public  from muna_definer;

do $$
begin
  if pg_catalog.has_schema_privilege('muna_definer', 'public', 'CREATE')
     or pg_catalog.has_schema_privilege('muna_definer', 'private', 'CREATE') then
    raise exception 'muna_definer still has CREATE on a schema; aborting migration';
  end if;
end
$$;
