-- =============================================================================
-- Muna Clinic · migration 1 security checks (catalog + simulated requests)
--
-- Run against the TEST project only, after migration 1 is applied:
--   npx supabase db query --remote=<test-project-ref-or-url> -f supabase/tests/sql/001_foundation_checks.sql
--
-- Rollback-only: every test runs inside a subtransaction that is always rolled
-- back (sentinel exception), so no user, profile or audit row survives. Only a
-- session temp table of results exists, and it disappears with the session.
-- Requests are simulated the way PostgREST does it: SET ROLE + request.jwt.claims.
-- Output: one row per test (PASS / FAIL / SKIP) and a final summary row.
-- =============================================================================

create temp table muna_test_results (
  n      serial,
  test   text,
  result text,
  detail text
);

create function pg_temp.rec(p_test text, p_ok boolean, p_detail text default null)
returns void language sql as $$
  insert into pg_temp.muna_test_results (test, result, detail)
  values (p_test, case when p_ok then 'PASS' else 'FAIL' end, p_detail)
$$;

create function pg_temp.skip(p_test text, p_detail text)
returns void language sql as $$
  insert into pg_temp.muna_test_results (test, result, detail) values (p_test, 'SKIP', p_detail)
$$;

-- Run p_sql as p_role with JWT subject p_sub (NULL = no JWT). Returns
-- 'OK:<first column>' or 'ERR:<sqlstate>:<message>'. Unless p_keep, the
-- statement's effects are rolled back. Role and claims are always restored.
create function pg_temp.run_as(p_role text, p_sub uuid, p_sql text, p_keep boolean default false)
returns text language plpgsql as $$
declare
  v_out text;
begin
  begin
    perform set_config('request.jwt.claims',
      case when p_sub is null then '' else json_build_object('sub', p_sub, 'role', p_role)::text end, true);
    perform set_config('role', p_role, true);
    execute p_sql into v_out;
    if not p_keep then
      raise exception using errcode = 'MUT01', message = 'OK:' || coalesce(v_out, '<null>');
    end if;
    perform set_config('role', 'none', true);
    perform set_config('request.jwt.claims', '', true);
    return 'OK:' || coalesce(v_out, '<null>');
  exception
    when sqlstate 'MUT01' then return sqlerrm;
    when others then return 'ERR:' || sqlstate || ':' || sqlerrm;
  end;
end
$$;

-- Insert a fake auth user directly (as the migration role). Returns its id.
create function pg_temp.mk_user(p_app jsonb, p_user jsonb default '{}'::jsonb)
returns uuid language plpgsql as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated',
          'sqltest-' || v_id || '@muna.test', p_app, p_user, now(), now());
  return v_id;
end
$$;

-- An active admin for the current (rolled-back) subtransaction: an existing
-- one if present, otherwise a bootstrap admin created just for this test.
create function pg_temp.ensure_admin()
returns uuid language plpgsql as $$
declare
  v_id uuid;
begin
  select id into v_id from public.profiles where role = 'admin' and is_active limit 1;
  if v_id is null then
    if exists (select 1 from public.profiles where role = 'admin') then
      raise exception 'only inactive admins exist; cannot run provisioning tests';
    end if;
    v_id := pg_temp.mk_user('{"role":"admin","full_name":"SQL Test Admin"}');
  end if;
  return v_id;
end
$$;

create function pg_temp.mk_staff(p_role text, p_admin uuid)
returns uuid language sql as $$
  select pg_temp.mk_user(jsonb_build_object('role', p_role, 'full_name', 'SQL Test ' || p_role, 'created_by', p_admin))
$$;

-- -----------------------------------------------------------------------------
-- A. Role, ownership, search_path
-- -----------------------------------------------------------------------------
do $$
declare r record;
begin
  select * into r from pg_roles where rolname = 'muna_definer';
  perform pg_temp.rec('T01 muna_definer: NOLOGIN NOBYPASSRLS NOSUPERUSER NOCREATEROLE NOCREATEDB NOREPLICATION',
    r.rolname is not null and not r.rolcanlogin and not r.rolbypassrls and not r.rolsuper
      and not r.rolcreaterole and not r.rolcreatedb and not r.rolreplication,
    format('login=%s bypassrls=%s super=%s createrole=%s', r.rolcanlogin, r.rolbypassrls, r.rolsuper, r.rolcreaterole));
end $$;

do $$
declare v int;
begin
  select count(*) into v from pg_class where relowner = 'muna_definer'::regrole;
  perform pg_temp.rec('T02 muna_definer owns no relation', v = 0, v || ' owned');
end $$;

do $$
declare
  v_total int; v_bad_owner int; v_bad_path int; v_definers text;
begin
  with f as (
    select p.proname, pg_get_userbyid(p.proowner) as owner, p.prosecdef, p.proconfig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private'
       or (n.nspname = 'public' and p.proname in ('set_my_language', 'admin_list_audit_logs'))
  )
  select count(*),
         count(*) filter (where owner <> 'muna_definer'),
         count(*) filter (where not exists (select 1 from unnest(coalesce(proconfig, '{}')) c
                                            where c in ('search_path=""', 'search_path='))),
         string_agg(proname, ',' order by proname) filter (where prosecdef)
    into v_total, v_bad_owner, v_bad_path, v_definers
  from f;
  perform pg_temp.rec('T03 13 Muna functions, all owned by muna_definer', v_total = 13 and v_bad_owner = 0,
    format('total=%s not_muna_definer=%s', v_total, v_bad_owner));
  perform pg_temp.rec('T04 every Muna function sets search_path to empty', v_bad_path = 0, v_bad_path || ' without');
  perform pg_temp.rec('T05 SECURITY DEFINER set is exactly the 4 intended functions',
    v_definers = 'admin_list_audit_logs,handle_new_user,set_my_language,tg_profiles_audit_update', v_definers);
end $$;

do $$
declare v text;
begin
  select string_agg(r, ',') into v
  from unnest(array['authenticator', 'anon', 'authenticated', 'service_role']) r
  where exists (select 1 from pg_roles where rolname = r) and pg_has_role(r, 'muna_definer', 'MEMBER');
  perform pg_temp.rec('T06 no API role can assume muna_definer', v is null, coalesce(v, 'none'));
end $$;

-- -----------------------------------------------------------------------------
-- B. Privileges (database GRANTs, independent of RLS)
-- -----------------------------------------------------------------------------
do $$
declare
  v_bad text;
begin
  select string_agg(format('%s:%s:%s', r, t, p), ' ') into v_bad
  from unnest(array['anon', 'authenticated', 'service_role']) r,
       unnest(array['public.profiles', 'public.audit_logs']) t,
       unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) p
  where has_table_privilege(r, t, p)
    and not (r = 'authenticated' and t = 'public.profiles' and p = 'SELECT');
  perform pg_temp.rec('T07 table grants: only authenticated SELECT on profiles', v_bad is null, coalesce(v_bad, 'none extra'));
end $$;

do $$
declare v_bad text;
begin
  select string_agg(format('%s:%s:%s', r, t, p), ' ') into v_bad
  from unnest(array['anon', 'authenticated', 'service_role']) r,
       unnest(array['public.profiles', 'public.audit_logs']) t,
       unnest(array['INSERT', 'UPDATE']) p
  where has_any_column_privilege(r, t, p);
  perform pg_temp.rec('T08 no column-level INSERT/UPDATE for API roles', v_bad is null, coalesce(v_bad, 'none'));
end $$;

do $$
declare v int;
begin
  select count(*) into v
  from pg_class c, aclexplode(c.relacl) a
  where c.oid in ('public.profiles'::regclass, 'public.audit_logs'::regclass) and a.grantee = 0;
  perform pg_temp.rec('T09 PUBLIC has no table privileges', v = 0, v || ' PUBLIC grants');
end $$;

do $$
begin
  perform pg_temp.rec('T10 muna_definer grants: profiles SELECT/INSERT + UPDATE(language) only; audit SELECT/INSERT only',
        has_table_privilege('muna_definer', 'public.profiles', 'SELECT')
    and has_table_privilege('muna_definer', 'public.profiles', 'INSERT')
    and has_column_privilege('muna_definer', 'public.profiles', 'language', 'UPDATE')
    and not has_column_privilege('muna_definer', 'public.profiles', 'role', 'UPDATE')
    and not has_column_privilege('muna_definer', 'public.profiles', 'is_active', 'UPDATE')
    and not has_table_privilege('muna_definer', 'public.profiles', 'DELETE')
    and not has_table_privilege('muna_definer', 'public.profiles', 'TRUNCATE')
    and has_table_privilege('muna_definer', 'public.audit_logs', 'SELECT')
    and has_table_privilege('muna_definer', 'public.audit_logs', 'INSERT')
    and not has_table_privilege('muna_definer', 'public.audit_logs', 'UPDATE')
    and not has_table_privilege('muna_definer', 'public.audit_logs', 'DELETE')
    and not has_table_privilege('muna_definer', 'public.audit_logs', 'TRUNCATE'));
end $$;

do $$
declare v_bad text;
begin
  select string_agg(format('%s:%s', r, p.proname), ' ') into v_bad
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace,
       unnest(array['anon', 'authenticated', 'service_role']) r
  where (n.nspname = 'private' or (n.nspname = 'public' and p.proname in ('set_my_language', 'admin_list_audit_logs')))
    and has_function_privilege(r, p.oid, 'EXECUTE')
    and not (r = 'authenticated' and n.nspname = 'public');
  perform pg_temp.rec('T11 EXECUTE: only authenticated, only on the 2 public functions', v_bad is null, coalesce(v_bad, 'none extra'));
end $$;

do $$
declare v int;
begin
  select count(*) into v
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace, aclexplode(p.proacl) a
  where (n.nspname = 'private' or (n.nspname = 'public' and p.proname in ('set_my_language', 'admin_list_audit_logs')))
    and a.grantee = 0;
  perform pg_temp.rec('T12 PUBLIC has no EXECUTE on any Muna function', v = 0, v || ' PUBLIC grants');
end $$;

do $$
begin
  perform pg_temp.rec('T13 private schema: no USAGE for anon/authenticated/service_role',
    not has_schema_privilege('anon', 'private', 'USAGE')
    and not has_schema_privilege('authenticated', 'private', 'USAGE')
    and not has_schema_privilege('service_role', 'private', 'USAGE')
    and has_schema_privilege('muna_definer', 'private', 'USAGE'));
  perform pg_temp.rec('T14 no leftover CREATE for muna_definer',
    not has_schema_privilege('muna_definer', 'public', 'CREATE')
    and not has_schema_privilege('muna_definer', 'private', 'CREATE'));
  perform pg_temp.rec('T15 RLS enabled on profiles and audit_logs',
    (select bool_and(relrowsecurity) from pg_class
     where oid in ('public.profiles'::regclass, 'public.audit_logs'::regclass)));
end $$;

-- -----------------------------------------------------------------------------
-- C. Helpers
-- -----------------------------------------------------------------------------
do $$
declare
  v1 text := private.normalize_text('  Ngwà   Mirabel ');
  v2 text := private.normalize_text(' ' || chr(9) || ' ' || chr(160) || ' ');
  v3 text := private.normalize_text(chr(769) || chr(769));
  v4 text := private.normalize_text('ÉLODIE' || chr(160) || 'Ngwà');
begin
  perform pg_temp.rec('T16 normalize_text: accents/case/spaces; blank and accent-only -> NULL',
    v1 = 'ngwa mirabel' and v2 is null and v3 is null and v4 = 'elodie ngwa',
    format('[%s] [%s] [%s] [%s]', v1, v2, v3, v4));
  perform pg_temp.rec('T17 digits_only: punctuation-only -> NULL; spaces removed',
    private.digits_only('+-() ') is null and private.digits_only('677 000 111') = '677000111'
    and private.digits_only(null) is null);
end $$;

-- -----------------------------------------------------------------------------
-- D. Provisioning (auth.users trigger)
-- -----------------------------------------------------------------------------
do $$
declare v_res text; v_id uuid;
begin
  begin
    v_id := pg_temp.mk_user('{"provider":"email"}');
    raise exception using errcode = 'MUT01',
      message = 'OK:' || (select count(*) from public.profiles where id = v_id);
  exception
    when sqlstate 'MUT01' then v_res := sqlerrm;
    when others then v_res := 'ERR:' || sqlstate || ':' || sqlerrm;
  end;
  if v_res like 'ERR:42501%' then
    perform pg_temp.skip('T18 user without app_metadata.role: created, no profile',
      'migration role cannot insert into auth.users here; covered by the API script');
  else
    perform pg_temp.rec('T18 user without app_metadata.role: created, no profile', v_res = 'OK:0', v_res);
  end if;
end $$;

do $$
declare v_res text; v_admin uuid; v_rows int; v_second text;
begin
  begin
    if exists (select 1 from public.profiles where role = 'admin') then
      begin
        perform pg_temp.mk_user('{"role":"admin","full_name":"Second Bootstrap"}');
        v_second := 'created';
      exception when others then v_second := sqlerrm;
      end;
      raise exception using errcode = 'MUT01', message = 'EXISTING|' || v_second;
    end if;
    v_admin := pg_temp.mk_user('{"role":"admin","full_name":"Bootstrap Admin"}');
    select count(*) into v_rows from public.audit_logs
     where entity_id = v_admin and user_id is null and details ->> 'bootstrap' = 'true';
    begin
      perform pg_temp.mk_user('{"role":"admin","full_name":"Second Bootstrap"}');
      v_second := 'created';
    exception when others then v_second := sqlerrm;
    end;
    raise exception using errcode = 'MUT01', message = format('FRESH|%s|%s', v_rows, v_second);
  exception
    when sqlstate 'MUT01' then v_res := sqlerrm;
    when others then v_res := 'ERR:' || sqlstate || ':' || sqlerrm;
  end;
  perform pg_temp.rec('T19 bootstrap: one actor-less row; a second bootstrap is refused',
    v_res in ('FRESH|1|PROFILE_PROVISIONING_FAILED', 'EXISTING|PROFILE_PROVISIONING_FAILED'), v_res);
end $$;

do $$
declare v_res text; v_admin uuid; v_u uuid;
begin
  begin
    v_admin := pg_temp.ensure_admin();
    v_u := pg_temp.mk_user(
      jsonb_build_object('role', 'receptionist', 'full_name', 'Test Reception', 'created_by', v_admin),
      '{"role":"admin"}');
    raise exception using errcode = 'MUT01', message = format('%s|%s|%s',
      (select role from public.profiles where id = v_u),
      (select count(*) from public.audit_logs where entity_id = v_u),
      (select count(*) from public.audit_logs where entity_id = v_u and user_id = v_admin and action = 'create'));
  exception
    when sqlstate 'MUT01' then v_res := sqlerrm;
    when others then v_res := 'ERR:' || sqlstate || ':' || sqlerrm;
  end;
  perform pg_temp.rec('T20 ordinary account: role from app_metadata (user_metadata ignored); 1 audit row by the creating admin',
    v_res = 'receptionist|1|1', v_res);
end $$;

do $$
declare v_res text; v_admin uuid; v_u uuid; a text; b text;
begin
  begin
    v_admin := pg_temp.ensure_admin();
    v_u := pg_temp.mk_user('{"provider":"email"}');
    update auth.users
       set raw_app_meta_data = raw_app_meta_data
           || jsonb_build_object('role', 'nurse', 'full_name', 'Test Nurse', 'created_by', v_admin)
     where id = v_u;
    a := (select role::text from public.profiles where id = v_u) || '/' ||
         (select count(*) from public.audit_logs where entity_id = v_u);
    update auth.users
       set raw_app_meta_data = raw_app_meta_data || '{"role":"admin"}'
     where id = v_u;
    b := (select role::text from public.profiles where id = v_u) || '/' ||
         (select count(*) from public.audit_logs where entity_id = v_u);
    raise exception using errcode = 'MUT01', message = a || '|' || b;
  exception
    when sqlstate 'MUT01' then v_res := sqlerrm;
    when others then v_res := 'ERR:' || sqlstate || ':' || sqlerrm;
  end;
  perform pg_temp.rec('T21 role supplied by a later app_metadata UPDATE provisions once; later changes ignored',
    v_res = 'nurse/1|nurse/1', v_res);
end $$;

do $$
declare
  v_admin uuid; v_rec uuid; r1 text; r2 text; r3 text; r4 text; r5 text;
  function_result text;
begin
  begin
    v_admin := pg_temp.ensure_admin();
    v_rec := pg_temp.mk_staff('receptionist', v_admin);
    begin perform pg_temp.mk_user('{"role":"superuser","full_name":"X","created_by":"' || v_admin || '"}'); r1 := 'created';
    exception when others then r1 := sqlerrm; end;
    begin perform pg_temp.mk_user(jsonb_build_object('role', 'nurse', 'full_name', '   ', 'created_by', v_admin)); r2 := 'created';
    exception when others then r2 := sqlerrm; end;
    begin perform pg_temp.mk_user(jsonb_build_object('role', 'nurse', 'full_name', 'X', 'created_by', v_rec)); r3 := 'created';
    exception when others then r3 := sqlerrm; end;
    begin perform pg_temp.mk_user('{"role":"nurse","full_name":"X","created_by":"not-a-uuid"}'); r4 := 'created';
    exception when others then r4 := sqlerrm; end;
    -- deactivate the admin (actor = the admin) and try to use it as creator
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin)::text, true);
    update public.profiles set is_active = false where id = v_admin;
    perform set_config('request.jwt.claims', '', true);
    begin perform pg_temp.mk_staff('nurse', v_admin); r5 := 'created';
    exception when others then r5 := sqlerrm; end;
    raise exception using errcode = 'MUT01', message = concat_ws('|', r1, r2, r3, r4, r5);
  exception
    when sqlstate 'MUT01' then function_result := sqlerrm;
    when others then function_result := 'ERR:' || sqlstate || ':' || sqlerrm;
  end;
  perform pg_temp.rec('T22 provisioning refuses: invalid role, blank name, non-admin creator, bad id, inactive admin creator',
    function_result = 'PROFILE_PROVISIONING_FAILED|PROFILE_PROVISIONING_FAILED|PROFILE_PROVISIONING_FAILED|PROFILE_PROVISIONING_FAILED|PROFILE_PROVISIONING_FAILED',
    function_result);
end $$;

-- -----------------------------------------------------------------------------
-- E. RLS and functions as simulated API requests
-- -----------------------------------------------------------------------------
do $$
declare
  v_admin uuid; v_rec uuid; v_res text;
  s1 text; s2 text; s3 text; s4 text; s5 text; s6 text; s7 text; s8 text; s9 text; s10 text;
begin
  begin
    v_admin := pg_temp.ensure_admin();
    v_rec := pg_temp.mk_staff('receptionist', v_admin);

    s1 := pg_temp.run_as('authenticated', v_rec, 'select count(*)::text || '':'' || bool_and(id = auth.uid())::text from public.profiles');
    s2 := pg_temp.run_as('authenticated', v_rec, 'select count(*)::text from public.audit_logs');
    s3 := pg_temp.run_as('authenticated', v_rec,
      'insert into public.audit_logs (user_id, action, entity) values (auth.uid(), ''view'', ''patient'') returning id::text');
    s4 := pg_temp.run_as('authenticated', v_rec, 'update public.profiles set role = ''admin'' where id = auth.uid() returning id::text');
    s5 := pg_temp.run_as('authenticated', v_rec, 'select count(*)::text from public.admin_list_audit_logs()');
    s6 := pg_temp.run_as('authenticated', v_rec, 'select public.set_my_language(''fr'')::text', true);
    s7 := (select count(*)::text from public.audit_logs where entity_id = v_rec and action = 'update');
    s8 := pg_temp.run_as('authenticated', v_rec, 'select public.set_my_language(''fr'')::text', true);
    s9 := (select count(*)::text || ':' || max(details ->> 'changed_fields') from public.audit_logs
            where entity_id = v_rec and action = 'update');
    s10 := pg_temp.run_as('authenticated', v_rec, 'select public.set_my_language(''de'')::text');
    raise exception using errcode = 'MUT01', message = concat_ws(' || ', s1, s2, s3, s4, s5, s6, s7, s8, s9, s10);
  exception
    when sqlstate 'MUT01' then v_res := sqlerrm;
    when others then v_res := 'ERR:' || sqlstate || ':' || sqlerrm;
  end;
  perform pg_temp.rec('T23 receptionist: sees only own profile', split_part(v_res, ' || ', 1) = 'OK:1:true', split_part(v_res, ' || ', 1));
  perform pg_temp.rec('T24 receptionist: SELECT audit_logs denied', split_part(v_res, ' || ', 2) like 'ERR:42501:permission denied%', split_part(v_res, ' || ', 2));
  perform pg_temp.rec('T25 receptionist: INSERT audit_logs denied', split_part(v_res, ' || ', 3) like 'ERR:42501:permission denied%', split_part(v_res, ' || ', 3));
  perform pg_temp.rec('T26 receptionist: UPDATE own role denied', split_part(v_res, ' || ', 4) like 'ERR:42501:permission denied%', split_part(v_res, ' || ', 4));
  perform pg_temp.rec('T27 receptionist: admin_list_audit_logs -> FORBIDDEN', split_part(v_res, ' || ', 5) = 'ERR:42501:FORBIDDEN', split_part(v_res, ' || ', 5));
  perform pg_temp.rec('T28 set_my_language: one audit row; unchanged value adds none',
    split_part(v_res, ' || ', 6) like 'OK:%' and split_part(v_res, ' || ', 7) = '1'
    and split_part(v_res, ' || ', 8) like 'OK:%' and split_part(v_res, ' || ', 9) = '1:["language"]',
    concat_ws(' ; ', split_part(v_res, ' || ', 6), split_part(v_res, ' || ', 7), split_part(v_res, ' || ', 9)));
  perform pg_temp.rec('T29 set_my_language rejects unsupported language', split_part(v_res, ' || ', 10) = 'ERR:22023:VALIDATION', split_part(v_res, ' || ', 10));
end $$;

do $$
declare v_admin uuid; v_res text; a text; b text;
begin
  begin
    v_admin := pg_temp.ensure_admin();
    perform private.write_audit(v_admin, 'view', 'patient', gen_random_uuid(), null, '{}');
    a := pg_temp.run_as('authenticated', v_admin, 'select (count(*) > 0)::text from public.admin_list_audit_logs()');
    b := pg_temp.run_as('authenticated', v_admin, 'select count(*)::text from public.profiles');
    raise exception using errcode = 'MUT01', message = a || '|' || b;
  exception
    when sqlstate 'MUT01' then v_res := sqlerrm;
    when others then v_res := 'ERR:' || sqlstate || ':' || sqlerrm;
  end;
  perform pg_temp.rec('T30 admin: admin_list_audit_logs works; still sees only own profile', v_res = 'OK:true|OK:1', v_res);
end $$;

do $$
declare a text; b text; c text; d text; e text;
begin
  a := pg_temp.run_as('anon', null, 'select count(*)::text from public.profiles');
  b := pg_temp.run_as('anon', null, 'select public.set_my_language(''fr'')::text');
  c := pg_temp.run_as('service_role', null, 'select count(*)::text from public.profiles');
  d := pg_temp.run_as('service_role', null, 'select count(*)::text from public.audit_logs');
  e := pg_temp.run_as('service_role', null, 'select count(*)::text from public.admin_list_audit_logs()');
  perform pg_temp.rec('T31 anon: profiles and functions denied', a like 'ERR:42501%' and b like 'ERR:42501%', a || ' / ' || b);
  perform pg_temp.rec('T32 service_role: profiles, audit_logs and functions denied',
    c like 'ERR:42501%' and d like 'ERR:42501%' and e like 'ERR:42501%', c || ' / ' || d || ' / ' || e);
end $$;

do $$
declare v_admin uuid; v_rec uuid; v_res text; a text; b text; c text;
begin
  begin
    v_admin := pg_temp.ensure_admin();
    v_rec := pg_temp.mk_staff('receptionist', v_admin);
    perform private.write_audit(v_admin, 'view', 'patient', gen_random_uuid(), null, '{}');
    a := pg_temp.run_as('muna_definer', null, 'select count(*)::text from public.audit_logs');
    b := pg_temp.run_as('muna_definer', v_rec, 'select count(*)::text from public.audit_logs');
    c := pg_temp.run_as('muna_definer', v_admin, 'select (count(*) > 0)::text from public.audit_logs');
    raise exception using errcode = 'MUT01', message = concat_ws('|', a, b, c);
  exception
    when sqlstate 'MUT01' then v_res := sqlerrm;
    when others then v_res := 'ERR:' || sqlstate || ':' || sqlerrm;
  end;
  perform pg_temp.rec('T33 RLS applies to muna_definer: no actor 0 rows, non-admin 0 rows, admin sees rows',
    v_res = 'OK:0|OK:0|OK:true', v_res);
end $$;

do $$
declare v_admin uuid; v_res text; a text; b text;
begin
  begin
    v_admin := pg_temp.ensure_admin();
    a := pg_temp.run_as('muna_definer', null,
      'insert into public.profiles (id, full_name, role) values (gen_random_uuid(), ''X'', ''admin'') returning id::text');
    b := pg_temp.run_as('muna_definer', v_admin,
      'update public.profiles set role = ''nurse'' where id = auth.uid() returning id::text');
    raise exception using errcode = 'MUT01', message = a || '|' || b;
  exception
    when sqlstate 'MUT01' then v_res := sqlerrm;
    when others then v_res := 'ERR:' || sqlstate || ':' || sqlerrm;
  end;
  perform pg_temp.rec('T34 muna_definer cannot fabricate a profile without an auth user, nor change a role',
    split_part(v_res, '|', 1) like 'ERR:23503%' and split_part(v_res, '|', 2) like 'ERR:42501%', v_res);
end $$;

-- -----------------------------------------------------------------------------
-- F. Audit immutability, actor rules, bootstrap uniqueness, inactive users
-- -----------------------------------------------------------------------------
do $$
declare v_admin uuid; v_res text; a text; b text; c text;
begin
  begin
    v_admin := pg_temp.ensure_admin();
    perform private.write_audit(v_admin, 'view', 'patient', gen_random_uuid(), null, '{}');
    begin update public.audit_logs set action = 'print'; a := 'updated'; exception when others then a := sqlerrm; end;
    begin delete from public.audit_logs; b := 'deleted'; exception when others then b := sqlerrm; end;
    begin truncate public.audit_logs; c := 'truncated'; exception when others then c := sqlerrm; end;
    raise exception using errcode = 'MUT01', message = concat_ws('|', a, b, c);
  exception
    when sqlstate 'MUT01' then v_res := sqlerrm;
    when others then v_res := 'ERR:' || sqlstate || ':' || sqlerrm;
  end;
  perform pg_temp.rec('T35 audit_logs: UPDATE/DELETE/TRUNCATE rejected by triggers even for the table owner',
    v_res = 'AUDIT_LOG_IMMUTABLE|AUDIT_LOG_IMMUTABLE|AUDIT_LOG_IMMUTABLE', v_res);
end $$;

do $$
declare v_admin uuid; v_res text;
begin
  begin
    v_admin := pg_temp.ensure_admin();
    perform set_config('request.jwt.claims', '', true);
    update public.profiles set language = case when language = 'en' then 'fr' else 'en' end where id = v_admin;
    raise exception using errcode = 'MUT01', message = 'updated';
  exception
    when sqlstate 'MUT01' then v_res := sqlerrm;
    when others then v_res := sqlerrm;
  end;
  perform pg_temp.rec('T36 profile change without an actor is refused', v_res = 'UNAUTHENTICATED', v_res);
end $$;

do $$
declare v_res text;
begin
  begin
    insert into public.audit_logs (user_id, action, entity, details)
    values (null, 'create', 'profile', '{"bootstrap": true}'),
           (null, 'create', 'profile', '{"bootstrap": true}');
    raise exception using errcode = 'MUT01', message = 'inserted';  -- never keep rows
  exception when unique_violation then v_res := 'unique_violation';
            when sqlstate 'MUT01' then v_res := sqlerrm;
            when others then v_res := sqlstate || ':' || sqlerrm;
  end;
  perform pg_temp.rec('T37 at most one bootstrap audit row', v_res = 'unique_violation', v_res);
end $$;

do $$
declare v_res text;
begin
  begin
    insert into public.audit_logs (user_id, action, entity) values (null, 'view', 'patient');
    raise exception using errcode = 'MUT01', message = 'inserted';  -- never keep rows
  exception when check_violation then v_res := 'check_violation';
            when sqlstate 'MUT01' then v_res := sqlerrm;
            when others then v_res := sqlstate || ':' || sqlerrm;
  end;
  perform pg_temp.rec('T38 actor-less audit rows other than bootstrap are refused', v_res = 'check_violation', v_res);
end $$;

do $$
declare v_admin uuid; v_rec uuid; v_res text; a text; b text;
begin
  begin
    v_admin := pg_temp.ensure_admin();
    v_rec := pg_temp.mk_staff('receptionist', v_admin);
    a := pg_temp.run_as('authenticated', v_rec, 'select (private.request_user_id() = auth.uid())::text');
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin)::text, true);
    update public.profiles set is_active = false where id = v_rec;
    perform set_config('request.jwt.claims', '', true);
    b := pg_temp.run_as('authenticated', v_rec, 'select public.set_my_language(''fr'')::text');
    raise exception using errcode = 'MUT01', message = a || '|' || b;
  exception
    when sqlstate 'MUT01' then v_res := sqlerrm;
    when others then v_res := 'ERR:' || sqlstate || ':' || sqlerrm;
  end;
  -- request_user_id is not executable by authenticated (T11), so (a) is
  -- expected to be a permission error; the equality is checked as owner below.
  perform pg_temp.rec('T39 inactive user: set_my_language -> UNAUTHENTICATED',
    split_part(v_res, '|', 2) = 'ERR:28000:UNAUTHENTICATED', v_res);
end $$;

do $$
declare v_res text; v_id uuid := gen_random_uuid();
begin
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', v_id, 'role', 'authenticated')::text, true);
    raise exception using errcode = 'MUT01',
      message = (private.request_user_id() = auth.uid() and auth.uid() = v_id)::text;
  exception
    when sqlstate 'MUT01' then v_res := sqlerrm;
    when others then v_res := 'ERR:' || sqlstate || ':' || sqlerrm;
  end;
  perform pg_temp.rec('T40 private.request_user_id() equals auth.uid()', v_res = 'true', v_res);
end $$;

-- -----------------------------------------------------------------------------
-- Results
-- -----------------------------------------------------------------------------
select test, result, detail from pg_temp.muna_test_results
union all
select '== SUMMARY ==',
       format('%s pass / %s fail / %s skip',
              count(*) filter (where result = 'PASS'),
              count(*) filter (where result = 'FAIL'),
              count(*) filter (where result = 'SKIP')),
       null
from pg_temp.muna_test_results
order by 1;
