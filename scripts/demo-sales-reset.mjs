/** Generates one reviewed, fixed-scope SQL operation. Never connects to a DB.
 * Usage: node scripts/demo-sales-reset.mjs --expected-revision <verified integer>
 * Run the generated SQL ONLY against connector project njyxfjkzbprowhnuwcud.
 */
import { pathToFileURL } from "node:url";

export function salesDemoResetSql(expectedRevision) {
  if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || expectedRevision > 1_000_000) {
    throw new Error("A verified, non-negative application revision is required.");
  }
  return `-- Isolated staging only: connector project_id njyxfjkzbprowhnuwcud.
-- This restarts Taylor's fictional application journey; all audit records,
-- application history, answers and old command receipts remain available.
-- Workflow events are preserved in the reset audit before their instance is removed.
begin;
do $reset$
declare
  demo_org constant uuid := '3fde3629-5fc0-4588-81f4-d2858cd9a24c';
  demo_app constant text := 'sales-demo-taylor-application';
  expected_revision constant integer := ${expectedRevision};
  previous_app public.levytate_applications%rowtype;
  previous_workflow jsonb;
  reset_at timestamptz := clock_timestamp();
begin
  perform pg_advisory_xact_lock(hashtextextended('levytate-sales-demo-20261128',0));
  perform 1 from public.levytate_organisations where id=demo_org for update;
  if not exists(select 1 from public.levytate_organisations where id=demo_org
    and slug='levytate-northstar-sales-demo-20261128' and name='Northstar Manufacturing · Demo'
    and workspace_template='levytate-sales-demo-v1' and status='Active' and contact_email='admin.demo@levytate.test')
    or not exists(select 1 from public.levytate_audit_events where id='048ac5c2-e803-4b72-bf28-c62077fbfd7a'
      and organisation_id=demo_org and action='staging.sales_demo_seeded' and metadata->>'fixtureVersion'='2026-11-28-v1')
  then raise exception 'Exact fictional staging workspace not confirmed; reset refused'; end if;
  perform 1 from public.levytate_users where organisation_id=demo_org for update;
  perform 1 from public.levytate_employees where organisation_id=demo_org and id in ('sales-demo-manager','sales-demo-employee') for update;
  if (select count(*) from public.levytate_users where organisation_id=demo_org)<>3
    or (select count(*) from public.levytate_users where organisation_id=demo_org and active and auth_subject is null
      and access_level='beta_user' and ((id='d8404a8a-c854-4dd1-95d0-70c708a68820' and email='admin.demo@levytate.test' and role='Employer Admin')
        or (id='67802859-2b9a-4a7a-a25d-f4baba9e6aae' and email='manager.demo@levytate.test' and role='Line Manager')
        or (id='d61974a9-0fd0-45ff-a280-2f5b7dadccb5' and email='employee.demo@levytate.test' and role='Employee')))<>3
    or not exists(select 1 from public.levytate_employees where organisation_id=demo_org and id='sales-demo-employee'
      and email='employee.demo@levytate.test' and name='Taylor Reed' and platform_role='Employee'
      and manager_id='sales-demo-manager' and role_id='sales-demo-data-role' and status='Active')
    or not exists(select 1 from public.levytate_employees where organisation_id=demo_org and id='sales-demo-manager'
      and email='manager.demo@levytate.test' and name='Sam Carter' and platform_role='Line Manager' and status='Active')
  then raise exception 'Demo identities or reporting line changed; reset refused'; end if;
  select * into previous_app from public.levytate_applications where organisation_id=demo_org and id=demo_app for update;
  if not found or previous_app.revision<>expected_revision or previous_app.employee_id<>'sales-demo-employee'
    or previous_app.apprenticeship_standard_id<>'ST0118'
    or previous_app.status not in ('Draft','Submitted to Line Manager','Awaiting Manager Review','More information requested',
      'Approved by Line Manager','Submitted to Apprenticeship Lead','Awaiting Final Approval','Approved for Enrolment',
      'Declined by Line Manager','Declined by Apprenticeship Lead','Withdrawn')
  then raise exception 'Application changed since inspection; refresh before preparing a reset'; end if;
  if exists(select 1 from public.levytate_learner_records where organisation_id=demo_org
    and (employee_id='sales-demo-employee' or application_id=demo_app))
    or exists(select 1 from public.levytate_enrolments where organisation_id=demo_org
      and (employee_id='sales-demo-employee' or application_id=demo_app))
    or exists(select 1 from public.levytate_applications where organisation_id=demo_org
      and employee_id='sales-demo-employee' and id<>demo_app)
    or exists(select 1 from public.levytate_application_workflow_instances where organisation_id=demo_org and application_id=demo_app
      and workflow_version_id<>'3758afe2-6259-46bb-b96f-e21988db7e9e')
    or (select count(*) from public.levytate_application_workflow_events where organisation_id=demo_org and application_id=demo_app)>200
  then raise exception 'Downstream enrolment, extra application or unexpected workflow exists; preserve it for operator review'; end if;

  previous_workflow := jsonb_build_object(
    'instance',(select to_jsonb(i) from public.levytate_application_workflow_instances i where organisation_id=demo_org and application_id=demo_app),
    'events',(select coalesce(jsonb_agg(to_jsonb(e) order by created_at,id),'[]'::jsonb)
      from public.levytate_application_workflow_events e where organisation_id=demo_org and application_id=demo_app));
  insert into public.levytate_audit_events
    (organisation_id,actor_email,actor_role,entity_type,entity_id,action,summary,metadata,created_at)
  values (demo_org,'admin.demo@levytate.test','Employer Admin','sales_demo',demo_app,'staging.sales_demo_application_reset',
    'Restarted the fictional employee application for another presentation; prior workflow evidence retained in this audit.',
    jsonb_build_object('fictional',true,'previousApplication',to_jsonb(previous_app),'archivedWorkflow',previous_workflow,
      'previousRevision',previous_app.revision,'nextRevision',previous_app.revision+1),reset_at);
  delete from public.levytate_application_workflow_events where organisation_id=demo_org and application_id=demo_app;
  delete from public.levytate_application_workflow_instances where organisation_id=demo_org and application_id=demo_app;
  update public.levytate_applications set status='Draft',current_owner='Employee',manager_note='',information_return_owner=null,
    revision=revision+1,submitted_at=reset_at,updated_at=reset_at
    where organisation_id=demo_org and id=demo_app and revision=expected_revision;
  insert into public.levytate_application_history(organisation_id,id,application_id,status,owner,note,created_at)
  values (demo_org,'demo-reset-'||gen_random_uuid(),demo_app,'Draft','Employee',
    'Fictional demonstration restarted. Earlier decisions remain historical; this draft is the current state.',reset_at);
end;
$reset$;
commit;
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 4 || process.argv[2] !== "--expected-revision" || !/^(0|[1-9][0-9]{0,6})$/.test(process.argv[3] ?? "")) {
    console.error("Usage: node scripts/demo-sales-reset.mjs --expected-revision <verified integer>. Generates SQL only.");
    process.exitCode = 2;
  } else {
    try { process.stdout.write(salesDemoResetSql(Number(process.argv[3]))); }
    catch (error) { console.error(error.message); process.exitCode = 2; }
  }
}
