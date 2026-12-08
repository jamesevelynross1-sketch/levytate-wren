-- Privileged memberships are operator-designated. Client APIs cannot create,
-- promote, rebind or modify one, including clients running older app builds.
create function public.levytate_guard_platform_membership()
returns trigger language plpgsql security invoker set search_path=pg_catalog as $$
begin
  if tg_op <> 'INSERT' then
    if old.role='Platform Admin' and current_user in ('service_role','authenticated','anon','authenticator') then
      raise exception using errcode='42501',message='Platform identity is managed separately';
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  if new.role='Platform Admin' then
    if current_user in ('service_role','authenticated','anon','authenticator')
      or new.access_level <> 'beta_admin'
      or not exists(select 1 from public.levytate_organisations o where o.id=new.organisation_id
        and o.slug='levytate-internal' and o.workspace_template<>'levytate-client-v1') then
      raise exception using errcode='42501',message='Internal platform designation required';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.levytate_guard_platform_membership() from public,anon,authenticated;
create trigger levytate_guard_platform_membership before insert or update or delete on public.levytate_users
for each row execute function public.levytate_guard_platform_membership();

alter table public.levytate_organisations add constraint levytate_internal_is_not_client
  check (slug <> 'levytate-internal' or workspace_template <> 'levytate-client-v1');

-- PostgREST supplies the verified end-user JWT. The caller cannot choose an
-- email, subject, role, employer or target membership through this RPC.
create schema levytate_identity;
revoke all on schema levytate_identity from public,anon,authenticated;
grant usage on schema levytate_identity to authenticated;
create function levytate_identity.verify_platform_administrator() returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare
  subject uuid := auth.uid();
  confirmed_email text;
  member public.levytate_users%rowtype;
begin
  if auth.role() is distinct from 'authenticated' or auth.jwt()->>'aal' is distinct from 'aal2' or subject is null then
    raise exception using errcode='42501',message='Verified second factor required';
  end if;
  select lower(u.email) into strict confirmed_email from auth.users u
    where u.id=subject and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
      and lower(u.email)=lower(auth.jwt()->>'email')
      and exists(select 1 from auth.mfa_factors f where f.user_id=subject and f.factor_type='totp' and f.status='verified');
  select m.* into strict member from public.levytate_users m
    join public.levytate_organisations o on o.id=m.organisation_id
    where lower(m.email)=confirmed_email and m.role='Platform Admin' and m.access_level='beta_admin'
      and m.active and o.status='Active' and o.slug='levytate-internal' and o.workspace_template<>'levytate-client-v1'
      and ((m.auth_subject is null and m.auth_binding_status='pending') or (m.auth_subject=subject and m.auth_binding_status='bound'))
    for update of m;
  update public.levytate_users set auth_subject=subject,auth_binding_status='bound',
    auth_bound_at=coalesce(auth_bound_at,now()),last_authentication_at=now(),last_login_at=now(),updated_at=now()
    where id=member.id;
  insert into public.levytate_audit_events(organisation_id,actor_email,actor_role,entity_type,entity_id,action,summary,metadata)
    values(member.organisation_id,member.email,member.role,'authentication',member.id::text,'platform.mfa_verified',
      'Platform administrator verified with a second factor.',jsonb_build_object('firstBinding',member.auth_subject is null));
  return jsonb_build_object('id',member.id,'organisation_id',member.organisation_id,'email',member.email,
    'role',member.role,'access_level',member.access_level,'active',true,'auth_subject',subject,'auth_binding_status','bound');
exception when no_data_found or too_many_rows then
  raise exception using errcode='42501',message='Current platform designation required';
end $$;
revoke all on function levytate_identity.verify_platform_administrator() from public,anon,authenticated,service_role;
grant execute on function levytate_identity.verify_platform_administrator() to authenticated;

create function public.levytate_verify_platform_administrator() returns jsonb
language sql security invoker set search_path=pg_catalog as $$
  select levytate_identity.verify_platform_administrator();
$$;
revoke all on function public.levytate_verify_platform_administrator() from public,anon,authenticated,service_role;
grant execute on function public.levytate_verify_platform_administrator() to authenticated;
