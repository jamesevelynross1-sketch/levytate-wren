-- Extend only the employer profile branch of the audited, revision-checked command.
-- Reuse the installed body so other command families keep their release fixes.
do $migration$
declare
  command_definition text := pg_get_functiondef(
    'public.levytate_workspace_command(uuid,uuid,text,text,bigint,jsonb)'::regprocedure
  );
  old_guard constant text := $guard$if v_actor.role not in ('Platform Admin','Employer Admin') or p_entity_id<>p_organisation_id::text then raise exception using errcode='PT403',message='Workspace settings authority required';end if;$guard$;
  new_guard constant text := $guard$if p_entity_id <> p_organisation_id::text or not (
    v_actor.role in ('Platform Admin','Employer Admin')
    or (v_actor.role='Apprenticeship Lead' and exists (
      select 1 from public.levytate_organisations o where o.id=p_organisation_id
      and o.slug <> 'levytate-internal'
      and coalesce(o.workspace_template,'') not in ('levytate-prospect-sandbox','levytate-platform')
    ))
  ) then raise exception using errcode='PT403',message='Workspace settings authority required';end if;$guard$;
begin
  if array_length(string_to_array(command_definition,old_guard),1) <> 2 then
    raise exception 'Unexpected employer profile guard in levytate_workspace_command';
  end if;
  execute replace(command_definition, old_guard, new_guard);
end;
$migration$;
