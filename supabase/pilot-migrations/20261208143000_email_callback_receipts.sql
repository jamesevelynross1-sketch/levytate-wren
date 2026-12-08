-- Bind a hosted email redirect once to the browser which confirms the handoff.
-- The receipt contains no email address, token or provider payload.
create table levytate_identity.email_callback_receipts (
  session_id uuid primary key references auth.sessions(id) on delete cascade,
  browser_hash text not null check (length(browser_hash)=64)
);
alter table levytate_identity.email_callback_receipts enable row level security;
revoke all on levytate_identity.email_callback_receipts from public,anon,authenticated,service_role;

create function public.levytate_claim_email_callback(p_session uuid,p_subject uuid,p_browser_hash text)
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare result boolean;
begin
  if p_browser_hash is null or p_browser_hash !~ '^[0-9a-f]{64}$' then return false; end if;
  insert into levytate_identity.email_callback_receipts as receipt(session_id,browser_hash)
  select s.id,p_browser_hash from auth.sessions s
  join auth.users u on u.id=s.user_id
  where s.id=p_session and s.user_id=p_subject and u.email_confirmed_at is not null
    and (u.banned_until is null or u.banned_until<=now())
    and (s.not_after is null or s.not_after>now())
    and s.created_at>=now()-interval '15 minutes'
    and exists(select 1 from auth.mfa_amr_claims a where a.session_id=s.id and a.authentication_method='otp')
  on conflict(session_id) do update set browser_hash=excluded.browser_hash
    where receipt.browser_hash=excluded.browser_hash
  returning true into result;
  return coalesce(result,false);
end $$;
revoke all on function public.levytate_claim_email_callback(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.levytate_claim_email_callback(uuid,uuid,text) to service_role;
