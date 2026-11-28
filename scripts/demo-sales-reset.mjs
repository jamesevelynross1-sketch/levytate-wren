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
-- This reopens Taylor's fictional application for another presentation.
-- All workflow instances/events, audit records, application history, answers
-- and command receipts remain in place. A pinned journey uses the genuine
-- employee Respond and resubmit path; it is not converted to a new Draft.
begin;
do $reset$
declare
  demo_org constant uuid := '3fde3629-5fc0-4588-81f4-d2858cd9a24c';
  demo_app constant text := 'sales-demo-taylor-application';
  expected_revision constant integer := ${expectedRevision};
  previous_app public.levytate_applications%rowtype;
  previous_instance public.levytate_application_workflow_instances%rowtype;
  previous_workflow jsonb;
  restart_status text;
  restart_note text;
  reset_at timestamptz := clock_timestamp();
begin
  perform pg_advisory_xact_lock(hashtextextended('levytate-sales-demo-20261128',0));
  -- Application commands take this lock before their membership/tenant rows.
  -- Wait for any in-flight decision before inspecting and reopening the story.
  perform pg_advisory_xact_lock(hashtextextended('levytate-catalogue-integrity',0));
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
  select * into previous_instance from public.levytate_application_workflow_instances
    where organisation_id=demo_org and application_id=demo_app for update;
  if exists(select 1 from public.levytate_learner_records where organisation_id=demo_org
    and (employee_id='sales-demo-employee' or application_id=demo_app))
    or exists(select 1 from public.levytate_enrolments where organisation_id=demo_org
      and (employee_id='sales-demo-employee' or application_id=demo_app))
    or exists(select 1 from public.levytate_applications where organisation_id=demo_org
      and employee_id='sales-demo-employee' and id<>demo_app)
    or (previous_instance.id is not null and (previous_instance.workflow_version_id<>'3758afe2-6259-46bb-b96f-e21988db7e9e'
      or previous_instance.lock_version>=1000000))
    or (select count(*) from public.levytate_application_workflow_events where organisation_id=demo_org and application_id=demo_app)>200
  then raise exception 'Downstream enrolment, extra application or unexpected workflow exists; preserve it for operator review'; end if;
  if not exists(select 1 from public.levytate_application_workflow_versions v
    join public.levytate_application_workflows w on w.id=v.workflow_id and w.organisation_id=v.organisation_id
    join public.levytate_organisation_capabilities c on c.organisation_id=v.organisation_id and c.application_workflows_enabled
    where v.organisation_id=demo_org and v.id='3758afe2-6259-46bb-b96f-e21988db7e9e'
      and w.id='ce76203b-0575-4f0f-96b0-ebbf6d9c6fa0' and w.published_version_id=v.id and v.status='published'
      and jsonb_array_length(v.steps)=4
      and v.steps->0->>'id'='employee-submission' and v.steps->0->>'type'='employee_submission' and v.steps->0->>'responsibleRole'='Employee'
      and v.steps->1->>'id'='line-manager-review' and v.steps->1->>'type'='role_approval' and v.steps->1->>'responsibleRole'='Line Manager'
      and v.steps->2->>'id'='employer-final-approval' and v.steps->2->>'type'='role_approval' and v.steps->2->>'responsibleRole'='Employer Admin'
      and v.steps->3->>'id'='provider-handoff' and v.steps->3->>'type'='provider_handoff' and v.steps->3->>'responsibleRole'='Provider Partner')
  then raise exception 'Published demonstration workflow changed; restart refused'; end if;

  restart_status := case when previous_instance.id is null then 'Draft' else 'More information requested' end;
  restart_note := case when previous_instance.id is null
    then 'Fictional demonstration draft reopened by the demo operator. Earlier history remains available.'
    else 'Fictional demonstration reopened by the demo operator for another presentation. Review the saved answers and select Respond and resubmit to restart Line Manager and Employer Admin review. Earlier decisions remain historical.' end;

  previous_workflow := jsonb_build_object(
    'instance',case when previous_instance.id is null then null else to_jsonb(previous_instance) end,
    'events',(select coalesce(jsonb_agg(to_jsonb(e) order by created_at,id),'[]'::jsonb)
      from public.levytate_application_workflow_events e where organisation_id=demo_org and application_id=demo_app));
  insert into public.levytate_audit_events
    (organisation_id,actor_email,actor_role,entity_type,entity_id,action,summary,metadata,created_at)
  values (demo_org,'admin.demo@levytate.test','Employer Admin','sales_demo',demo_app,'staging.sales_demo_application_reset',
    'Reopened the fictional employee application for another presentation; all original workflow evidence remains in place.',
    jsonb_build_object('fictional',true,'previousApplication',to_jsonb(previous_app),'workflowSnapshot',previous_workflow,
      'restartMode',case when previous_instance.id is null then 'unsubmitted_draft' else 'preserved_workflow_resubmission' end,
      'nextStatus',restart_status,'nextOwner','Employee',
      'previousRevision',previous_app.revision,'nextRevision',previous_app.revision+1,
      'previousWorkflowLockVersion',previous_instance.lock_version,
      'nextWorkflowLockVersion',case when previous_instance.id is null then null else previous_instance.lock_version+1 end),reset_at);
  if previous_instance.id is not null then
    -- Do not delete append-only events, change the pinned version, or fabricate
    -- an approval/request event. The operator action is recorded in the audit.
    -- The existing resubmit command requires needs_information + return_step_id
    -- and the new lock version; it then appends a genuine employee resubmit event.
    update public.levytate_application_workflow_instances
      set state='needs_information',current_step_id='line-manager-review',return_step_id='line-manager-review',
        lock_version=lock_version+1,last_progressed_at=reset_at,updated_at=reset_at
      where organisation_id=demo_org and application_id=demo_app and id=previous_instance.id
        and workflow_version_id=previous_instance.workflow_version_id and lock_version=previous_instance.lock_version;
    if not found then raise exception 'Workflow changed during restart; no changes retained'; end if;
  end if;
  update public.levytate_applications set status=restart_status,current_owner='Employee',
    manager_note=case when previous_instance.id is null then '' else restart_note end,
    information_return_owner=case when previous_instance.id is null then null else 'Line Manager' end,
    revision=revision+1,updated_at=reset_at
    where organisation_id=demo_org and id=demo_app and revision=expected_revision;
  if not found then raise exception 'Application changed during restart; no changes retained'; end if;
  insert into public.levytate_application_history(organisation_id,id,application_id,status,owner,note,created_at)
  values (demo_org,'demo-reset-'||gen_random_uuid(),demo_app,restart_status,'Employee',restart_note,reset_at);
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
