-- Optional pilot layer, applied after the reviewed provider candidates.
-- An operator selects one employer after acceptance. Empty denies every write.
create table public.levytate_provider_pilot_employer (
  singleton boolean primary key default true check (singleton),
  organisation_id uuid not null unique references public.levytate_organisations(id)
);
alter table public.levytate_provider_pilot_employer enable row level security;
revoke all on public.levytate_provider_pilot_employer from public, anon, authenticated, service_role;
grant select on public.levytate_provider_pilot_employer to service_role;
create policy pilot_employer_read on public.levytate_provider_pilot_employer for select to service_role using (true);

create function public.levytate_guard_pilot_provider_collaboration() returns trigger
language plpgsql security invoker set search_path = pg_catalog as $$
declare
  pilot_id uuid;
  catalogue_id uuid;
begin
  select p.organisation_id into pilot_id from public.levytate_provider_pilot_employer p;
  if pilot_id is null then raise exception using errcode='PT403', message='Provider pilot is closed'; end if;
  if tg_table_name = 'levytate_provider_handoff_responses' then
    if new.organisation_id <> pilot_id then raise exception using errcode='PT403', message='Employer outside pilot'; end if;
  end if;
  perform 1 from public.levytate_organisation_capabilities c
    join public.levytate_organisation_providers p on p.organisation_id=c.organisation_id
    join public.levytate_provider_delivery_grants g on (g.organisation_id,g.provider_id)=(p.organisation_id,p.provider_id)
    join public.levytate_provider_memberships m on m.provider_id=p.provider_id
    where c.organisation_id=pilot_id and c.provider_delivery_enabled and p.provider_id=new.provider_id
      and p.status='Active' and g.enabled and m.id=new.provider_membership_id
      and m.active and m.auth_binding_status='bound' and m.auth_subject is not null
    for share of c,p,g,m;
  if not found then raise exception using errcode='PT403', message='Current pilot employer grant required'; end if;

  if tg_table_name = 'levytate_provider_showcase_entries' then
    select o.id into catalogue_id from public.levytate_organisations o
      join public.levytate_providers p on p.organisation_id=o.id
      where o.slug='levytate-internal' and o.status='Active'
        and p.provider_id=new.provider_id and p.status='Active';
    if catalogue_id is null then raise exception using errcode='PT403', message='Active catalogue provider required'; end if;
    if new.linked_programme_id is not null and not exists (
      select 1 from public.levytate_provider_programmes p where p.organisation_id=catalogue_id
        and p.id=new.linked_programme_id and p.provider_id=new.provider_id and p.record_status='Active'
        and p.linked_standard_id=new.content->>'standardId'
    ) then raise exception using errcode='PT403', message='Programme outside active provider catalogue'; end if;
  end if;
  return new;
end $$;
revoke all on function public.levytate_guard_pilot_provider_collaboration() from public,anon,authenticated;
create trigger pilot_provider_showcase_scope before insert or update on public.levytate_provider_showcase_entries
  for each row execute function public.levytate_guard_pilot_provider_collaboration();
create trigger pilot_provider_handoff_scope before insert or update on public.levytate_provider_handoff_responses
  for each row execute function public.levytate_guard_pilot_provider_collaboration();
