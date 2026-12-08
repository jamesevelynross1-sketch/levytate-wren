-- A directory link identifies a People record, never a sign-in identity.
-- Keep these source IDs on the tenant-owned record so existing export, freeze
-- and offboarding controls apply to them along with the rest of the directory.
alter table public.levytate_employees add column hr_external_ids jsonb not null default '{}'
  check (jsonb_typeof(hr_external_ids)='object' and hr_external_ids-array['generic','hibob']='{}'::jsonb);
create unique index levytate_employees_generic_hr_id on public.levytate_employees(organisation_id,(hr_external_ids->>'generic')) where hr_external_ids ? 'generic';
create unique index levytate_employees_hibob_hr_id on public.levytate_employees(organisation_id,(hr_external_ids->>'hibob')) where hr_external_ids ? 'hibob';

create function public.levytate_hr_import_context(p_org uuid,p_subject uuid,p_source text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare directory jsonb; actor uuid;
begin
  if auth.role() is distinct from 'service_role' or p_source is null or p_source not in ('generic','hibob') then
    raise exception using errcode='PT403',message='Employer import permission required';
  end if;
  select u.id into actor from public.levytate_users u join public.levytate_organisations o on o.id=u.organisation_id
    where u.organisation_id=p_org and u.auth_subject=p_subject and u.active and u.auth_binding_status='bound' and o.status='Active'
    and u.role in ('Employer Admin','Apprenticeship Lead') for share of u,o;
  if actor is null then raise exception using errcode='PT403',message='Active employer People manager required'; end if;
  select jsonb_build_object(
    'employees',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'employeeNumber',e.employee_number,'name',e.name,'email',e.email,
      'jobTitle',e.job_title,'department',e.department,'site',e.site,'managerId',e.manager_id,'roleId',e.role_id,'platformRole',e.platform_role,
      'status',e.status,'startDate',e.start_date,'createdAt',e.created_at,'updatedAt',e.updated_at) order by e.id)
      from public.levytate_employees e where e.organisation_id=p_org),'[]'::jsonb),
    'roles',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'title',r.title,'status',r.status) order by r.id)
      from public.levytate_roles r where r.organisation_id=p_org),'[]'::jsonb),
    'links',coalesce((select jsonb_agg(jsonb_build_object('employee_id',l.id,'external_id',l.hr_external_ids->>p_source) order by l.id)
      from public.levytate_employees l where l.organisation_id=p_org and l.hr_external_ids ? p_source),'[]'::jsonb),
    'accounts',coalesce((select jsonb_agg(jsonb_build_object('email',lower(btrim(u.email)),'role',u.role) order by u.id)
      from public.levytate_users u where u.organisation_id=p_org),'[]'::jsonb),
    'openReviews',coalesce((select jsonb_agg(a.employee_id order by a.employee_id) from public.levytate_applications a
      where a.organisation_id=p_org and a.current_owner='Line Manager' and a.status in ('Submitted to Line Manager','Awaiting Manager Review')),'[]'::jsonb)
  ) into directory;
  return directory||jsonb_build_object('stamp',encode(sha256(convert_to(directory::text,'UTF8')),'hex'),'actor',actor);
end; $$;

create function public.levytate_apply_hr_import(p_org uuid,p_subject uuid,p_source text,p_stamp text,p_import_id uuid,p_hash text,p_changes jsonb)
returns integer language plpgsql security definer set search_path=pg_catalog,public as $$
declare ctx jsonb; actor public.levytate_users%rowtype; receipt public.levytate_people_import_receipts%rowtype; item jsonb; e jsonb; old public.levytate_employees%rowtype; n integer;
begin
  if p_import_id is null or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or jsonb_typeof(p_changes) is distinct from 'array' then
    raise exception using errcode='PT422',message='Invalid HR import'; end if;
  n:=jsonb_array_length(p_changes);
  if n not between 1 and 500 then raise exception using errcode='PT422',message='Invalid HR import size'; end if;
  perform pg_advisory_xact_lock(hashtextextended('levytate-people:'||p_org::text,0));
  ctx:=public.levytate_hr_import_context(p_org,p_subject,p_source);
  select * into actor from public.levytate_users where id=(ctx->>'actor')::uuid;
  select * into receipt from public.levytate_people_import_receipts where organisation_id=p_org and import_id=p_import_id;
  if found then
    if receipt.actor_user_id<>actor.id or receipt.payload_hash<>p_hash then raise exception using errcode='PT409',message='Different HR import'; end if;
    return receipt.imported_count;
  end if;
  if ctx->>'stamp' is distinct from p_stamp then raise exception using errcode='PT409',message='Directory changed during review'; end if;
  for item in select value from jsonb_array_elements(p_changes) loop
    e:=item->'after';
    if not (e ?& array['id','employeeNumber','name','email','jobTitle','department','site','managerId','roleId','platformRole','status','startDate'])
      or e->>'status' is distinct from 'Active' or coalesce(e->>'email','') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
      or nullif(e->>'name','') is null or nullif(e->>'jobTitle','') is null or nullif(e->>'department','') is null then
      raise exception using errcode='PT422',message='Invalid employee'; end if;
    select * into old from public.levytate_employees where organisation_id=p_org and id=e->>'id';
    if found then
      if old.status<>'Active' or lower(btrim(old.email))<>e->>'email' or
        (old.platform_role<>e->>'platformRole' and not (old.platform_role='Employee' and e->>'platformRole'='Line Manager')) then
        raise exception using errcode='PT422',message='Review this identity or role separately'; end if;
      if old.platform_role<>e->>'platformRole' and exists(select 1 from public.levytate_users u where u.organisation_id=p_org and lower(btrim(u.email))=e->>'email') then
        raise exception using errcode='PT422',message='Account role requires separate verification'; end if;
      if nullif(item->>'external','') is not null and old.hr_external_ids ? p_source and old.hr_external_ids->>p_source <> item->>'external' then
        raise exception using errcode='PT409',message='HR identity conflict'; end if;
      update public.levytate_employees set hr_external_ids=old.hr_external_ids || case when nullif(item->>'external','') is null then '{}'::jsonb else jsonb_build_object(p_source,item->>'external') end,
        employee_number=e->>'employeeNumber',name=e->>'name',job_title=e->>'jobTitle',
        department=e->>'department',site=e->>'site',manager_id=e->>'managerId',role_id=e->>'roleId',platform_role=e->>'platformRole',updated_at=now()
        where organisation_id=p_org and id=old.id;
    else
      if exists(select 1 from public.levytate_users u where u.organisation_id=p_org and lower(btrim(u.email))=e->>'email' and u.role<>e->>'platformRole') then
        raise exception using errcode='PT422',message='Account role requires separate verification'; end if;
      if e->>'platformRole' not in ('Employee','Line Manager') then raise exception using errcode='PT422',message='Invalid directory role'; end if;
      insert into public.levytate_employees(organisation_id,id,employee_number,name,email,job_title,department,site,manager_id,role_id,platform_role,status,start_date,hr_external_ids)
      values(p_org,e->>'id',e->>'employeeNumber',e->>'name',e->>'email',e->>'jobTitle',e->>'department',e->>'site',e->>'managerId',e->>'roleId',e->>'platformRole','Active',(e->>'startDate')::date,
        case when nullif(item->>'external','') is null then '{}'::jsonb else jsonb_build_object(p_source,item->>'external') end);
    end if;
  end loop;
  insert into public.levytate_people_import_receipts(organisation_id,import_id,actor_user_id,payload_hash,imported_count) values(p_org,p_import_id,actor.id,p_hash,n);
  insert into public.levytate_audit_events(id,organisation_id,actor_email,actor_role,entity_type,entity_id,action,summary,metadata)
    values(gen_random_uuid(),p_org,actor.email,actor.role,'people_import',p_import_id::text,'people.hr_imported','HR directory import confirmed.',
      jsonb_build_object('source',p_source,'changedRecords',n,'payloadHash',p_hash));
  return n;
end; $$;
revoke all on function public.levytate_hr_import_context(uuid,uuid,text),public.levytate_apply_hr_import(uuid,uuid,text,text,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.levytate_hr_import_context(uuid,uuid,text),public.levytate_apply_hr_import(uuid,uuid,text,text,uuid,text,jsonb) to service_role;
