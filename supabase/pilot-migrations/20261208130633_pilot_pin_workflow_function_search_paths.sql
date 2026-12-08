-- Pin lookup to built-in PostgreSQL functions and operators. These four
-- invoker functions refer only to their arguments, trigger rows and built-ins.
alter function public.levytate_protect_application_workflow_instance_identity() set search_path = pg_catalog;
alter function public.levytate_protect_application_workflow_version() set search_path = pg_catalog;
alter function public.levytate_validate_application_workflow_steps(jsonb) set search_path = pg_catalog;
alter function public.set_current_timestamp_updated_at() set search_path = pg_catalog;
