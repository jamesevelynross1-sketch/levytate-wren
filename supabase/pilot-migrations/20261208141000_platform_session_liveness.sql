-- The application checks the provider session on each privileged request.
-- Only the backend can call this function, which returns a boolean.
create function public.levytate_platform_session_active(p_subject uuid,p_session uuid)
returns boolean language sql stable security definer set search_path=pg_catalog as $$
  select exists (
    select 1 from auth.sessions s
    join auth.users u on u.id=s.user_id
    join auth.mfa_factors f on f.id=s.factor_id and f.user_id=u.id
    where s.id=p_session and s.user_id=p_subject and s.aal='aal2'
      and (s.not_after is null or s.not_after>now())
      and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now())
      and f.factor_type='totp' and f.status='verified'
  );
$$;
revoke all on function public.levytate_platform_session_active(uuid,uuid) from public,anon,authenticated;
grant execute on function public.levytate_platform_session_active(uuid,uuid) to service_role;
