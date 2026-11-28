-- Fictional sales demonstration only. Execute ONLY via the authorised connector
-- project_id = njyxfjkzbprowhnuwcud (levytate-staging), never the shared project.
-- No Auth users, messages, legal acceptance, schema changes or existing-row edits.
-- A repeat invocation verifies the seed marker/identity cluster and makes no changes.
begin;
do $demo$
declare
  demo_org constant uuid := '3fde3629-5fc0-4588-81f4-d2858cd9a24c';
  catalogue_org constant uuid := '9ce90145-40f2-408f-ba45-0c056af1854c';
  seed_marker constant uuid := '048ac5c2-e803-4b72-bf28-c62077fbfd7a';
  seeded_at timestamptz := clock_timestamp();
  month_index integer;
  receipt_date date;
  spend_date date;
  workflow_steps constant jsonb := '[{"id":"employee-submission","type":"employee_submission","label":"Employee submission","responsibleRole":"Employee","allowDecline":false},{"id":"line-manager-review","type":"role_approval","label":"Line Manager review","responsibleRole":"Line Manager","allowDecline":true},{"id":"employer-final-approval","type":"role_approval","label":"Employer Admin final approval","responsibleRole":"Employer Admin","allowDecline":true},{"id":"provider-handoff","type":"provider_handoff","label":"Ready for provider","responsibleRole":"Provider Partner","allowDecline":false}]';
begin
  perform pg_advisory_xact_lock(hashtextextended('levytate-sales-demo-20261128',0));
  -- Exact pre-existing staging sentinels, plus the connector project selection,
  -- prevent accidental use against an empty database or another known project.
  if (select count(*) from public.levytate_organisations where id in (
    '942d5139-62ec-4265-9ce9-6f2263e1d6af',
    '9ce90145-40f2-408f-ba45-0c056af1854c',
    'ebd1d5a9-c394-4a0f-8c7f-cdac714e6cbf',
    '4569468a-077b-4ac4-ac5b-40eb766ca8cd')) <> 4
    or not exists(select 1 from public.levytate_organisations where id=catalogue_org and slug='levytate-internal' and status='Active')
  then raise exception 'Expected isolated staging database not confirmed; nothing changed'; end if;

  if exists(select 1 from public.levytate_organisations where id=demo_org) then
    if not exists(select 1 from public.levytate_organisations where id=demo_org
      and slug='levytate-northstar-sales-demo-20261128' and workspace_template='levytate-sales-demo-v1'
      and name='Northstar Manufacturing · Demo' and status='Active')
      or not exists(select 1 from public.levytate_audit_events where id=seed_marker and organisation_id=demo_org
        and action='staging.sales_demo_seeded' and metadata->>'fixtureVersion'='2026-11-28-v1')
      or (select count(*) from public.levytate_users where organisation_id=demo_org)<>3
      or (select count(*) from public.levytate_users where organisation_id=demo_org and active and access_level='beta_user'
        and auth_subject is null and ((id='d8404a8a-c854-4dd1-95d0-70c708a68820' and email='admin.demo@levytate.test' and role='Employer Admin')
          or (id='67802859-2b9a-4a7a-a25d-f4baba9e6aae' and email='manager.demo@levytate.test' and role='Line Manager')
          or (id='d61974a9-0fd0-45ff-a280-2f5b7dadccb5' and email='employee.demo@levytate.test' and role='Employee')))<>3
    then raise exception 'Existing demo differs from the reviewed identity cluster; no reset performed'; end if;
    raise notice 'Exact demo seed already exists. Existing presentation progress preserved.';
    return;
  end if;

  if exists(select 1 from public.levytate_organisations where slug='levytate-northstar-sales-demo-20261128')
    or exists(select 1 from public.levytate_users where lower(email) in ('admin.demo@levytate.test','manager.demo@levytate.test','employee.demo@levytate.test'))
    or exists(select 1 from public.levytate_early_access_requests where lower(email) in ('admin.demo@levytate.test','manager.demo@levytate.test','employee.demo@levytate.test'))
    or exists(select 1 from public.levytate_providers where provider_id='sales-demo-northstar-provider')
    or exists(select 1 from public.levytate_provider_programmes where id='sales-demo-data-analyst')
  then raise exception 'A demo identifier already belongs to existing data; nothing changed'; end if;
  if not exists(select 1 from public.levytate_apprenticeship_standards
    where id='ST0118' and title='Data analyst' and status='Approved for delivery' and level=4 and funding_band=15000)
  then raise exception 'Previously verified staging Data analyst reference is unavailable; nothing changed'; end if;
  if not public.levytate_validate_application_workflow_steps(workflow_steps)
  then raise exception 'Demo workflow failed the existing bounded workflow validator'; end if;

  insert into public.levytate_organisations
    (id,name,slug,workspace_name,primary_contact,contact_email,default_site,sites,departments,priorities,status,workspace_template)
  values (demo_org,'Northstar Manufacturing · Demo','levytate-northstar-sales-demo-20261128',
    'Northstar Manufacturing · Demo','Alex Morgan','admin.demo@levytate.test','Leeds Operations Centre',
    '["Leeds Operations Centre","Manchester Service Centre"]','["Business Intelligence","Operations","People and Development"]',
    '[{"id":"demo-data-priority","name":"Improve data capability","importance":"High","detail":"Use production and service data to make faster, better evidenced decisions."},{"id":"demo-productivity-priority","name":"Increase productivity","importance":"High","detail":"Reduce manual reporting and give managers reliable operational insight."}]',
    'Active','levytate-sales-demo-v1');

  insert into public.levytate_users(id,organisation_id,email,display_name,role,access_level,active,auth_binding_status,invitation_status) values
    ('d8404a8a-c854-4dd1-95d0-70c708a68820',demo_org,'admin.demo@levytate.test','Alex Morgan','Employer Admin','beta_user',true,'not_prepared','not_requested'),
    ('67802859-2b9a-4a7a-a25d-f4baba9e6aae',demo_org,'manager.demo@levytate.test','Sam Carter','Line Manager','beta_user',true,'not_prepared','not_requested'),
    ('d61974a9-0fd0-45ff-a280-2f5b7dadccb5',demo_org,'employee.demo@levytate.test','Taylor Reed','Employee','beta_user',true,'not_prepared','not_requested');

  -- These are fictional internal access grants, not marketing consent or terms.
  insert into public.levytate_early_access_requests
    (organisation,contact_name,email,employee_count,biggest_challenge,consent,status,source,approved_at,notes,history)
  select 'Northstar Manufacturing · Demo',display_name,email,'Fictional demonstration only',
    'Connected admin, manager and employee sales demonstration',false,'Approved','levytate-sales-demo-v1',seeded_at,
    '[{"type":"demo_marker","value":"levytate-sales-demo-v1; no real prospect or consent"}]',
    jsonb_build_array(jsonb_build_object('at',seeded_at,'status','Approved','note','Fictional demo access prepared at the owner request. No email sent.'))
  from public.levytate_users where organisation_id=demo_org;

  insert into public.levytate_roles(organisation_id,id,title,department,business_area,career_level,skills_tags,progression,status) values
    (demo_org,'sales-demo-data-role','Data and Reporting Analyst','Business Intelligence','Operations','Experienced',
      '["Data analysis","Reporting","Problem solving"]','["Senior Data Analyst","Business Intelligence Lead"]','Active'),
    (demo_org,'sales-demo-manager-role','Business Intelligence Manager','Business Intelligence','Operations','Manager',
      '["Team leadership","Data strategy","Coaching"]','["Head of Business Intelligence"]','Active');
  insert into public.levytate_role_pathway_mappings
    (organisation_id,id,role_id,apprenticeship_standard_id,recommendation_type,priority,business_rationale,funding_route,delivery_preference)
  values (demo_org,'sales-demo-data-mapping','sales-demo-data-role','ST0118','Primary',1,
    'Develop the analysis and data communication skills used in production reporting and service improvement.',
    'Potentially levy-funded','Blended');

  insert into public.levytate_employees
    (organisation_id,id,employee_number,name,email,job_title,role_id,manager_id,department,site,platform_role,status,start_date) values
    (demo_org,'sales-demo-manager','DEMO-001','Sam Carter','manager.demo@levytate.test','Business Intelligence Manager','sales-demo-manager-role','','Business Intelligence','Leeds Operations Centre','Line Manager','Active','2022-04-11'),
    (demo_org,'sales-demo-employee','DEMO-002','Taylor Reed','employee.demo@levytate.test','Data and Reporting Analyst','sales-demo-data-role','sales-demo-manager','Business Intelligence','Leeds Operations Centre','Employee','Active','2024-06-03'),
    (demo_org,'sales-demo-jamie','DEMO-003','Jamie Ellis','jamie.demo@levytate.test','Operations Reporting Analyst','sales-demo-data-role','sales-demo-manager','Business Intelligence','Manchester Service Centre','Employee','Active','2023-09-04'),
    (demo_org,'sales-demo-riley','DEMO-004','Riley Bennett','riley.demo@levytate.test','Data and Reporting Analyst','sales-demo-data-role','sales-demo-manager','Business Intelligence','Leeds Operations Centre','Employee','Active','2023-02-06');

  insert into public.levytate_employee_development_profiles
    (organisation_id,employee_id,stage,responsibilities,current_skills,business_functions,current_capabilities,future_capabilities,preferred_standard_id)
  values (demo_org,'sales-demo-employee','role_context',
    '["Prepare weekly production reports","Investigate service performance","Explain trends to operational managers"]',
    '["Excel","Data cleaning","Stakeholder communication"]','["Operations","Business Intelligence"]',
    '["Manual reporting","Basic dashboards"]','["Advanced data analysis","Reliable automated reports","Confident data storytelling"]','ST0118');

  -- Application integrity requires catalogue assets in levytate-internal.
  -- The names/descriptions explicitly identify a simulated provider; the status
  -- is test fixture state for the real discovery workflow, not an endorsement.
  insert into public.levytate_providers
    (organisation_id,provider_id,provider_name,provider_type,sectors,industries,delivery_models,regions,specialisms,status,source_urls,notes,last_verified,verification_status)
  values (catalogue_org,'sales-demo-northstar-provider','Northstar Learning Partner (fictional demo)',
    'Independent training provider','["Digital"]','["Manufacturing","Business services"]','["Blended"]','["England"]','["Data analysis"]',
    'Active','["https://demo.levytate.test/fictional-provider"]',
    'FICTIONAL DEMONSTRATION RECORD. Provider identity, availability and verification are simulated for the isolated sales demo; no real provider partnership or due diligence is represented.',
    current_date,'verified');
  insert into public.levytate_provider_programmes
    (organisation_id,id,provider_id,apprenticeship_standard_id,programme_name,short_description,full_description,status,verification_status,
      target_industries,target_job_roles,business_problems_solved,skills_developed,expected_outcomes,delivery_models,delivery_mode,regions,duration,
      commercial_notes,linked_standard_id,linked_standard_ids,linked_standard_name,level,route,funding_band,official_url,source_url,notes,funding_route,record_status)
  values (catalogue_org,'sales-demo-data-analyst','sales-demo-northstar-provider','ST0118','Data Analyst · Demonstration programme',
    'A fictional provider programme showing how employees build practical data analysis skills through their work.',
    'Demonstration only. The linked Data analyst apprenticeship standard is a published reference; this provider offer, cohort and delivery arrangements are fictional. Explore role fit, prepare an application and demonstrate the employer approval journey.',
    'Active','LevyTate reviewed','["Manufacturing","Business services"]','["Data and Reporting Analyst","Operations Reporting Analyst"]',
    '["Manual reporting","Inconsistent operational insight"]','["Data preparation","Analysis","Data visualisation","Communicating evidence"]',
    '["More reliable reports","Stronger evidence for operational decisions"]','["Blended"]','Blended','["England"]','24 months',
    'Demo only: no provider quote, purchase, enrolment or funding commitment. Provider availability and eligibility need confirmation in a real employer journey.',
    'ST0118','["ST0118"]','Data analyst',4,'Digital',15000,
    'https://skillsengland.education.gov.uk/apprenticeships/st0118-v1-1','https://demo.levytate.test/fictional-data-programme',
    'FICTIONAL DEMONSTRATION PROGRAMME. Review status is simulated to exercise published programme discovery.',
    'Potentially funded through levy/co-investment','Active');
  insert into public.levytate_organisation_providers(organisation_id,provider_id,status,selected_by)
    values (demo_org,'sales-demo-northstar-provider','Active','Fictional demo preparation');
  insert into public.levytate_organisation_programmes(organisation_id,programme_id,provider_id,status,selected_by)
    values (demo_org,'sales-demo-data-analyst','sales-demo-northstar-provider','Active','Fictional demo preparation');
  insert into public.levytate_provider_relationships
    (organisation_id,id,category,preferred_provider_id,apprenticeship_standard_ids,programme_ids,status,notes,review_date,last_used_date)
  values (demo_org,'sales-demo-data-relationship','Data','sales-demo-northstar-provider','["ST0118"]',
    '["sales-demo-data-analyst"]','Preferred','Fictional provider relationship for demonstration only.',current_date+90,current_date);

  -- Existing configurable workflow capability, enabled for this new demo only.
  -- Employer Admin owns its final decision; the default real-employer/legacy
  -- Apprenticeship Lead flow is unchanged. Production cannot enable this feature.
  insert into public.levytate_organisation_capabilities
    (organisation_id,application_workflows_enabled,enabled_by,enabled_at)
  values (demo_org,true,'d8404a8a-c854-4dd1-95d0-70c708a68820',seeded_at);
  insert into public.levytate_application_workflows(id,organisation_id,name,created_at)
  values ('ce76203b-0575-4f0f-96b0-ebbf6d9c6fa0',demo_org,'Fictional three-role demonstration workflow',seeded_at-interval '7 days');
  insert into public.levytate_application_workflow_versions
    (id,organisation_id,workflow_id,version_number,status,steps,created_by,created_at,published_at)
  values ('3758afe2-6259-46bb-b96f-e21988db7e9e',demo_org,'ce76203b-0575-4f0f-96b0-ebbf6d9c6fa0',1,'published',workflow_steps,
    'd8404a8a-c854-4dd1-95d0-70c708a68820',seeded_at-interval '7 days',seeded_at-interval '7 days');
  update public.levytate_application_workflows set published_version_id='3758afe2-6259-46bb-b96f-e21988db7e9e'
    where id='ce76203b-0575-4f0f-96b0-ebbf6d9c6fa0' and organisation_id=demo_org;

  insert into public.levytate_applications
    (organisation_id,id,employee_id,apprenticeship_standard_id,status,current_owner,reason,career_goal,support_required,manager_note,submitted_at) values
    (demo_org,'sales-demo-taylor-application','sales-demo-employee','ST0118','Draft','Employee',
      'I prepare weekly production and service reports. I want to improve how I clean, analyse and explain our data so managers can act on reliable evidence.',
      'Progress into a senior data analyst role and lead a reporting improvement project for our operations team.',
      'A protected weekly learning block, access to an appropriate workplace data project and a regular check-in with Sam. For this demonstration I am considering a March 2027 start, subject to provider and eligibility checks.',
      '',seeded_at),
    (demo_org,'sales-demo-jamie-application','sales-demo-jamie','ST0118','Awaiting Manager Review','Line Manager',
      'Build stronger analysis skills so our Manchester service team can spot delays earlier and improve reporting quality.',
      'Become an operations insight specialist and take ownership of our service performance dashboard.',
      'Agree protected learning time and identify a practical service improvement project.','',seeded_at-interval '2 days'),
    (demo_org,'sales-demo-riley-application','sales-demo-riley','ST0118','Approved for Enrolment','Provider Partner',
      'Develop data analysis capability for the production improvement team.',
      'Apply advanced analysis to operational quality and capacity decisions.',
      'Protected learning time and monthly manager support.','Fictional historic approval for the enrolled learner example.',seeded_at-interval '140 days');
  -- Taylor's draft acquires this version through the real submit command.
  -- Jamie is a prepared, already-submitted manager queue example.
  insert into public.levytate_application_workflow_instances
    (id,organisation_id,application_id,workflow_version_id,current_step_id,state,lock_version,last_progressed_at,created_at)
  values ('8034f8eb-eb80-4ff5-a1e7-fef688b948fc',demo_org,'sales-demo-jamie-application','3758afe2-6259-46bb-b96f-e21988db7e9e',
    'line-manager-review','active',1,seeded_at-interval '2 days',seeded_at-interval '2 days');
  insert into public.levytate_application_history(organisation_id,id,application_id,status,owner,note,created_at) values
    (demo_org,'sales-demo-taylor-draft','sales-demo-taylor-application','Draft','Employee','Fictional presentation starting point: prepared draft, not yet submitted.',seeded_at),
    (demo_org,'sales-demo-jamie-submit','sales-demo-jamie-application','Awaiting Manager Review','Line Manager','Fictional submitted application ready for manager review.',seeded_at-interval '2 days'),
    (demo_org,'sales-demo-riley-manager-approved','sales-demo-riley-application','Awaiting Final Approval','Apprenticeship Lead','Fictional historic manager approval.',seeded_at-interval '142 days'),
    (demo_org,'sales-demo-riley-final-approved','sales-demo-riley-application','Approved for Enrolment','Provider Partner','Fictional historic final approval. Current learner stage is enrolled.',seeded_at-interval '140 days');

  insert into public.levytate_enrolments
    (organisation_id,id,application_id,employee_id,provider_id,apprenticeship_standard_id,status,start_date,notes)
  values (demo_org,'sales-demo-riley-enrolment','sales-demo-riley-application','sales-demo-riley','sales-demo-northstar-provider',
    'ST0118','Live learner',current_date-120,'Fictional demonstration enrolment. No provider or learner has been contacted.');
  insert into public.levytate_learner_records
    (organisation_id,id,employee_id,application_id,programme_id,provider_id,enrolment_id,lifecycle_status,employment_route,
      expected_start_date,actual_start_date,expected_end_date,created_by,updated_by,demonstration_record)
  values (demo_org,'sales-demo-riley-learner','sales-demo-riley','sales-demo-riley-application','sales-demo-data-analyst',
    'sales-demo-northstar-provider','sales-demo-riley-enrolment','enrolled','existing_employee_upskill',
    current_date-120,current_date-120,current_date+610,'Fictional demo preparation','Fictional demo preparation',true);
  insert into public.levytate_learner_eligibility_declarations
    (organisation_id,id,learner_record_id,declaration_type,declaration_wording,declaration_version,confirmed,confirmed_by_employee,confirmed_at,
      expected_england_working_hours_percentage,verified_by,verified_at,verification_status,notes)
  values (demo_org,'sales-demo-riley-eligibility','sales-demo-riley-learner','england_working_hours',
    'FICTIONAL DEMO: simulated England working-hours declaration for the example learner.','demo-only-v1',true,
    'sales-demo-riley',seeded_at-interval '130 days',100,'Fictional demo preparation',seeded_at-interval '129 days','employer_verified',
    'Simulated fixture state only; no real person has made this declaration.');
  insert into public.levytate_learner_pre_enrolment_checks
    (organisation_id,id,learner_record_id,probation_status,probation_notes,hr_approval_status,hr_approval_notes,guides_sent,guides_notes)
  values (demo_org,'sales-demo-riley-checks','sales-demo-riley-learner','not_required','Fictional established employee.',
    'approved','Simulated example approval, not a real HR decision.',true,'Simulated guide delivery in this fictional example; no message was sent.');
  insert into public.levytate_learner_progress_updates
    (organisation_id,id,learner_record_id,update_date,target_progress_percentage,actual_progress_percentage,variance_percentage,
      progress_source,source_reference,updated_by,summary,support_action)
  values (demo_org,'sales-demo-riley-progress','sales-demo-riley-learner',current_date-7,25,22,-3,'other','Fictional sales demo',
    'Fictional demo preparation','Riley has completed the first reporting project and is preparing evidence for the next review.',
    'Agree time to finish the dashboard evidence and review progress at the next one-to-one.');
  insert into public.levytate_learner_reviews
    (organisation_id,id,learner_record_id,review_type,review_date,next_review_date,reviewer_name,reviewer_user_id,summary,actions,support_required,status)
  values (demo_org,'sales-demo-riley-check-in','sales-demo-riley-learner','manager_check_in',current_date-10,current_date+10,
    'Sam Carter','67802859-2b9a-4a7a-a25d-f4baba9e6aae','Fictional check-in: learning is relevant to the workplace reporting project.',
    '["Protect the weekly learning block","Review the next dashboard evidence milestone"]','Continue regular manager support.','completed');
  insert into public.levytate_learner_lifecycle_events
    (organisation_id,id,learner_record_id,event_type,new_status,event_date,actor_name,source,summary,metadata)
  values (demo_org,'sales-demo-riley-enrolled-event','sales-demo-riley-learner','enrolled','enrolled',seeded_at-interval '120 days',
    'Fictional demo preparation','sales_demo','Fictional learner example started the Data Analyst programme.','{"fictional":true}');

  -- Six months of hand-authored sample DAS activity. No existing employer
  -- finance is copied. £120,000 opening sample + £72,000 receipts - £54,000 spend
  -- = £138,000 at the final sample transaction, 26 November 2026.
  insert into public.levytate_finance_imports
    (organisation_id,id,file_name,source_rows,new_transactions,duplicate_rows,review_rows,date_range_from,date_range_to,imported_by)
  values (demo_org,'sales-demo-finance-import','fictional-demo-das-jun-nov-2026.csv',12,12,0,0,'2026-06-25','2026-11-26','Fictional demo preparation');
  for month_index in 0..5 loop
    receipt_date := (date '2026-06-25' + make_interval(months=>month_index))::date;
    spend_date := receipt_date+1;
    insert into public.levytate_finance_transactions
      (organisation_id,fingerprint,transaction_id,transaction_date,description,category,amount_pence,reported_balance_pence,
        payroll_month,source_row,import_id)
    values (demo_org,encode(sha256(convert_to('sales-demo-20261128-receipt-'||month_index,'UTF8')),'hex'),
      'DEMO-RECEIPT-'||(month_index+1),receipt_date,'Fictional demo levy receipt','levy_in',1200000,
      12000000+month_index*300000+1200000,to_char(receipt_date,'YYYY-MM'),month_index*2+1,'sales-demo-finance-import');
    insert into public.levytate_finance_transactions
      (organisation_id,fingerprint,transaction_id,transaction_date,description,category,amount_pence,reported_balance_pence,
        provider_name,programme_name,source_row,import_id)
    values (demo_org,encode(sha256(convert_to('sales-demo-20261128-spend-'||month_index,'UTF8')),'hex'),
      'DEMO-SPEND-'||(month_index+1),spend_date,'Fictional demo apprenticeship spend','apprenticeship_spend',-900000,
      12000000+(month_index+1)*300000,'Fictional demo provider portfolio','Fictional portfolio of apprenticeship commitments',
      month_index*2+2,'sales-demo-finance-import');
  end loop;
  insert into public.levytate_finance_versions(organisation_id,revision) values(demo_org,1);

  insert into public.levytate_audit_events(id,organisation_id,actor_email,actor_role,entity_type,entity_id,action,summary,metadata)
  values (seed_marker,demo_org,'admin.demo@levytate.test','Employer Admin','sales_demo',demo_org::text,'staging.sales_demo_seeded',
    'Prepared one fictional three-role sales demonstration workspace.',
    '{"fixtureVersion":"2026-11-28-v1","fictional":true,"scope":"isolated_staging_only","emailsSent":0,"authUsersCreated":0,"existingEmployerDataChanged":false,"financeSource":"hand_authored_fictional_sample","workflow":"Employee -> Line Manager -> Employer Admin -> Provider handoff"}');
end;
$demo$;
commit;
