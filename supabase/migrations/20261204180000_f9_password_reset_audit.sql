-- =============================================================================
-- Migration 8: Admin password reset is authorised and audited by the database
-- (FR-9.1, FR-9.4). The server calls this AS THE ADMIN first; only when it
-- succeeds does it set the new temporary password with the secret key.
--   - only an active Admin;
--   - not your own account (use "Change password" on your profile);
--   - the super admin's password only by the super admin (so never here).
-- =============================================================================

grant create on schema public to muna_definer;

create function public.admin_authorize_password_reset(p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  t       public.profiles%rowtype;
begin
  v_actor := private.require_admin();
  select * into t from public.profiles p where p.id = p_user_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  if t.id = v_actor or t.is_super_admin then
    raise exception 'FORBIDDEN' using errcode = '42501', detail = 'protected_account';
  end if;
  perform private.write_audit(v_actor, 'update', 'profile', t.id, null,
                              jsonb_build_object('password_reset', true));
end
$$;

alter function public.admin_authorize_password_reset(uuid) owner to muna_definer;
revoke all on function public.admin_authorize_password_reset(uuid) from public, anon, authenticated, service_role;
grant execute on function public.admin_authorize_password_reset(uuid) to authenticated;

revoke create on schema public from muna_definer;

do $$
begin
  if pg_catalog.has_schema_privilege('muna_definer', 'public', 'CREATE') then
    raise exception 'muna_definer still has CREATE on public; aborting migration';
  end if;
end
$$;
