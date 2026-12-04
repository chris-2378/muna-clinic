-- =============================================================================
-- Muna Clinic · F9 server-side audit events (migration 4)
--
-- Scope: the server-only pathway for events the browser must not be able to
-- write (rev 3 decision): patient card PRINT (FR-9.4, Q18: Receptionist and
-- Admin) and ACCESS_DENIED security events (Q5, W2; no patient data).
--
-- Pathway: a Server Action verifies the user's session, then calls these
-- functions with the secret (service-role) key, passing the verified user id
-- as p_actor_id. service_role still has NO table privileges (Q28): only
-- EXECUTE on these two functions.
--
-- Actor resolution: private.current_actor_id() now returns muna.actor_id when,
-- and only when, the request is a service-role request. The function sets
-- muna.actor_id transaction-locally after validating p_actor_id. Detection
-- requires BOTH the verified JWT role claim and the active database role to be
-- service_role; anything else falls back to the JWT subject, and an
-- unrecognised request has no actor (fails closed). No postgres-owned fallback.
--
-- VERIFICATION PENDING: the detection behaviour (gate G5-G12) is postponed by
-- the project owner until the checklist is implemented. See docs/CHECKLIST.md.
-- =============================================================================

grant create on schema private to muna_definer;
grant create on schema public  to muna_definer;


-- -----------------------------------------------------------------------------
-- 1. Service-role detection and actor resolution
-- -----------------------------------------------------------------------------
create function private.request_is_service_role()
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  v_claim_role text;
begin
  begin
    v_claim_role := (nullif(current_setting('request.jwt.claims', true), '')::jsonb) ->> 'role';
  exception
    when others then
      return false;
  end;
  return coalesce(v_claim_role = 'service_role', false)
     and coalesce(current_setting('role', true) = 'service_role', false);
end
$$;

create or replace function private.current_actor_id()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_actor text;
begin
  if private.request_is_service_role() then
    v_actor := nullif(current_setting('muna.actor_id', true), '');
    if v_actor is null then
      return null;
    end if;
    return v_actor::uuid;
  end if;
  return private.request_user_id();
exception
  when invalid_text_representation then
    return null;
end
$$;

-- Validates the actor named by the server and binds it to this transaction.
-- Returns the actor's active role.
create function private.bind_server_actor(p_actor_id uuid)
returns public.user_role
language plpgsql
volatile
set search_path = ''
as $$
begin
  if not private.request_is_service_role() then
    raise exception 'FORBIDDEN' using errcode = '42501', detail = 'server-only function';
  end if;
  if p_actor_id is null then
    raise exception 'UNAUTHENTICATED' using errcode = '28000';
  end if;
  perform set_config('muna.actor_id', p_actor_id::text, true);
  return private.require_app_role();  -- active profile required
end
$$;


-- -----------------------------------------------------------------------------
-- 2. Server-only functions
-- -----------------------------------------------------------------------------

-- FR-1.3 / FR-9.4: one 'print' row per printed patient card. Returns the card
-- data (clinic name is added by the app).
create function public.server_record_patient_print(p_actor_id uuid, p_patient_id uuid)
returns table (
  id         uuid,
  muna_id    text,
  full_name  text
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_role public.user_role;
  r      record;
begin
  v_role := private.bind_server_actor(p_actor_id);
  if v_role not in ('receptionist', 'admin') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select p.id, p.muna_id, p.full_name into r from public.patients p where p.id = p_patient_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;

  perform private.write_audit(p_actor_id, 'print', 'patient', r.id, r.id, '{}'::jsonb);
  return query select r.id, r.muna_id, r.full_name;
end
$$;

-- Q5 / W2: a denied page or action. Records who, which route pattern and
-- which kind of entity; never a patient id or patient data.
create function public.server_record_access_denied(p_actor_id uuid, p_route text, p_entity text)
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
  if p_entity is null or p_entity not in ('patient', 'visit', 'queue_entry', 'profile') then
    raise exception 'VALIDATION' using errcode = '22023', detail = 'entity';
  end if;
  perform private.write_audit(p_actor_id, 'access_denied', p_entity, null, null,
                              jsonb_build_object('route', p_route));
end
$$;


-- -----------------------------------------------------------------------------
-- 3. Ownership and privileges
-- -----------------------------------------------------------------------------
alter function private.request_is_service_role()   owner to muna_definer;
alter function private.current_actor_id()          owner to muna_definer;
alter function private.bind_server_actor(uuid)     owner to muna_definer;
alter function public.server_record_patient_print(uuid, uuid) owner to muna_definer;
alter function public.server_record_access_denied(uuid, text, text) owner to muna_definer;

revoke all on all functions in schema private from public, anon, authenticated, service_role;
revoke all on function public.server_record_patient_print(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.server_record_access_denied(uuid, text, text) from public, anon, authenticated, service_role;

-- The only privileges service_role has in the Muna schema (Q28).
grant execute on function public.server_record_patient_print(uuid, uuid) to service_role;
grant execute on function public.server_record_access_denied(uuid, text, text) to service_role;

revoke create on schema private from muna_definer;
revoke create on schema public  from muna_definer;

do $$
begin
  if pg_catalog.has_schema_privilege('muna_definer', 'public', 'CREATE')
     or pg_catalog.has_schema_privilege('muna_definer', 'private', 'CREATE') then
    raise exception 'muna_definer still has CREATE on a schema; aborting migration';
  end if;
  -- service_role must have no privilege on any Muna table.
  if exists (
    select 1
      from unnest(array['public.profiles', 'public.audit_logs', 'public.patients',
                        'public.visits', 'public.queue_entries']) t,
           unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
     where pg_catalog.has_table_privilege('service_role', t, p)
  ) then
    raise exception 'service_role has a table privilege; aborting migration';
  end if;
end
$$;
