-- Fixtures are private to the disposable candidate transaction.
do $$
declare
  employer uuid;
  lead_id uuid;
  provider text;
  member uuid := gen_random_uuid();
  entry uuid := gen_random_uuid();
begin
  select id into strict employer from public.levytate_organisations where slug like 'release-%-a';
  select id into strict lead_id from public.levytate_users where organisation_id=employer and role='Apprenticeship Lead';
  select provider_id into strict provider from public.levytate_organisation_providers where organisation_id=employer and status='Active';
  insert into public.levytate_provider_memberships(id,provider_id,email,display_name,auth_subject,auth_binding_status,auth_bound_at,active,role)
    values(member,provider,'showcase.pilot@example.test','Fictional provider',gen_random_uuid(),'bound',now(),true,'Provider Admin');
  begin
    insert into public.levytate_provider_showcase_entries(id,provider_id,provider_membership_id,content) values(entry,provider,member,'{}');
    raise exception 'Pilot must start closed';
  exception when sqlstate 'PT403' then null; end;
  insert into public.levytate_provider_pilot_employer(organisation_id) values(employer);
  update public.levytate_organisation_capabilities set provider_delivery_enabled=true where organisation_id=employer;
  perform public.levytate_set_provider_delivery_grant(employer,lead_id,provider,true);
  set local role service_role;
  insert into public.levytate_provider_showcase_entries(id,provider_id,provider_membership_id,content) values(entry,provider,member,'{}');
  reset role;
  perform public.levytate_set_provider_delivery_grant(employer,lead_id,provider,false);
  set local role service_role;
  begin
    update public.levytate_provider_showcase_entries set revision=1 where id=entry;
    raise exception 'Revoked employer grant accepted an edit';
  exception when sqlstate 'PT403' then null; end;
  reset role;
end $$;
