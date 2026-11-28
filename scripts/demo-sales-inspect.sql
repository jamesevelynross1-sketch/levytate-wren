-- Read-only. Select project_id njyxfjkzbprowhnuwcud in the connector.
select jsonb_build_object(
  'workspace', (select jsonb_build_object('id',id,'name',name,'slug',slug,'template',workspace_template,'status',status)
    from public.levytate_organisations where id='3fde3629-5fc0-4588-81f4-d2858cd9a24c'),
  'accounts', (select jsonb_agg(jsonb_build_object('email',email,'role',role,'active',active,'authSubjectAbsent',auth_subject is null) order by role)
    from public.levytate_users where organisation_id='3fde3629-5fc0-4588-81f4-d2858cd9a24c'),
  'people', (select jsonb_agg(jsonb_build_object('id',id,'name',name,'email',email,'role',platform_role,'managerId',manager_id,'roleId',role_id) order by id)
    from public.levytate_employees where organisation_id='3fde3629-5fc0-4588-81f4-d2858cd9a24c'),
  'applications', (select jsonb_agg(jsonb_build_object('id',id,'employeeId',employee_id,'status',status,'owner',current_owner,'revision',revision) order by id)
    from public.levytate_applications where organisation_id='3fde3629-5fc0-4588-81f4-d2858cd9a24c'),
  'learners', (select jsonb_agg(jsonb_build_object('id',id,'employeeId',employee_id,'status',lifecycle_status,'fictional',demonstration_record) order by id)
    from public.levytate_learner_records where organisation_id='3fde3629-5fc0-4588-81f4-d2858cd9a24c'),
  'workflow', (select jsonb_build_object('versionId',v.id,'steps',v.steps,'enabled',c.application_workflows_enabled)
    from public.levytate_application_workflows w
    join public.levytate_application_workflow_versions v on v.id=w.published_version_id and v.organisation_id=w.organisation_id
    join public.levytate_organisation_capabilities c on c.organisation_id=w.organisation_id
    where w.organisation_id='3fde3629-5fc0-4588-81f4-d2858cd9a24c'),
  'workflowInstances', (select jsonb_agg(jsonb_build_object('applicationId',application_id,'step',current_step_id,'state',state,'lockVersion',lock_version))
    from public.levytate_application_workflow_instances where organisation_id='3fde3629-5fc0-4588-81f4-d2858cd9a24c'),
  'publishedProgrammeCount', (select count(*) from public.levytate_organisation_programmes s
    join public.levytate_provider_programmes p on p.id=s.programme_id and p.provider_id=s.provider_id
    join public.levytate_organisations catalogue on catalogue.id=p.organisation_id and catalogue.slug='levytate-internal'
    join public.levytate_providers provider on provider.organisation_id=p.organisation_id and provider.provider_id=p.provider_id
    join public.levytate_organisation_providers relationship on relationship.organisation_id=s.organisation_id and relationship.provider_id=s.provider_id
    where s.organisation_id='3fde3629-5fc0-4588-81f4-d2858cd9a24c' and s.status='Active' and relationship.status='Active'
      and p.status='Active' and p.record_status='Active' and p.verification_status='LevyTate reviewed'
      and provider.status='Active' and provider.verification_status='verified' and p.linked_standard_id='ST0118'),
  'financeTransactions', (select count(*) from public.levytate_finance_transactions where organisation_id='3fde3629-5fc0-4588-81f4-d2858cd9a24c'),
  'financeImports', (select jsonb_agg(jsonb_build_object('file',file_name,'rows',source_rows,'from',date_range_from,'to',date_range_to))
    from public.levytate_finance_imports where organisation_id='3fde3629-5fc0-4588-81f4-d2858cd9a24c'),
  'originalFinanceTransactions', (select count(*) from public.levytate_finance_transactions where organisation_id='ebd1d5a9-c394-4a0f-8c7f-cdac714e6cbf'),
  'seedMarker', (select metadata from public.levytate_audit_events where id='048ac5c2-e803-4b72-bf28-c62077fbfd7a')
) as demo_inspection;
