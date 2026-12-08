-- Run against the isolated acceptance database after a new Lead completes setup.
-- All role and organisation changes roll back at the end of the test.
begin;
set local request.jwt.claim.role = 'service_role';
do $test$
declare
  lead_id uuid := 'LEAD_ID';
  own_org uuid;
  other_org uuid;
  denied_role text;
begin
  select organisation_id into strict own_org from public.levytate_users where id=lead_id;
  select id into strict other_org from public.levytate_organisations where slug='levytate-internal';
  begin
    perform public.levytate_workspace_command(other_org,lead_id,'saveProfile',other_org::text,0,'{}'::jsonb);
    raise exception 'Another organisation accepted a Lead profile change';
  exception when sqlstate 'PT403' then null;
  end;
  begin
    perform public.levytate_workspace_command(own_org,lead_id,'saveProfile',other_org::text,0,'{}'::jsonb);
    raise exception 'Lead changed another workspace target';
  exception when sqlstate 'PT403' then null;
  end;
  foreach denied_role in array array['Employee','Line Manager'] loop
    update public.levytate_users set role=denied_role where id=lead_id;
    begin
      perform public.levytate_workspace_command(own_org,lead_id,'saveProfile',own_org::text,0,'{}'::jsonb);
      raise exception 'Unexpected profile authority for %',denied_role;
    exception when sqlstate 'PT403' then null;
    end;
  end loop;
end;
$test$;
rollback;
