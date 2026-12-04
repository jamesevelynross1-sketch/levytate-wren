-- STAGING ONLY: Provider collaboration demo v1; never run in Production without release approval.
-- Isolated authoring proposals and scoped handoff replies. No canonical programme
-- or learner lifecycle mutation is performed by either table.
create table if not exists public.levytate_provider_showcase_entries (
 id uuid primary key,
 provider_id text not null check (length(btrim(provider_id)) between 1 and 160),
 provider_membership_id uuid not null,
 linked_programme_id text,
 content jsonb not null check (jsonb_typeof(content)='object' and octet_length(content::text)<=18000),
 status text not null default 'draft' check (status in ('draft','submitted')),
 revision integer not null default 0 check (revision>=0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 submitted_at timestamptz,
 constraint showcase_membership_scope_fk foreign key (provider_membership_id,provider_id)
    references public.levytate_provider_memberships(id,provider_id) on delete restrict,
 constraint showcase_status_timestamp check ((status='draft' and submitted_at is null) or (status='submitted' and submitted_at is not null))
);
create index if not exists provider_showcase_lookup
 on public.levytate_provider_showcase_entries(provider_id,status,updated_at desc);

create table if not exists public.levytate_provider_handoff_responses (
 organisation_id uuid not null,
 provider_id text not null check (length(btrim(provider_id)) between 1 and 160),
 learner_record_id text not null,
 application_id text not null,
 provider_membership_id uuid not null,
 decision text not null check (decision in ('accepted_for_onboarding','more_information_required','declined')),
 note text not null check(length(btrim(note)) between 12 and 1200),
 revision integer not null default 1 check(revision>=1),
 responded_at timestamptz not null default now(),
 primary key (organisation_id,provider_id,learner_record_id),
 constraint provider_handoff_membership_fk foreign key (provider_membership_id,provider_id)
    references public.levytate_provider_memberships(id,provider_id) on delete restrict,
 constraint provider_handoff_learner_fk foreign key (organisation_id,learner_record_id)
    references public.levytate_learner_records(organisation_id,id) on delete restrict,
 constraint provider_handoff_app_fk foreign key (organisation_id,application_id)
    references public.levytate_applications(organisation_id,id) on delete restrict,
 constraint provider_handoff_grant_fk foreign key (organisation_id,provider_id)
    references public.levytate_provider_delivery_grants(organisation_id,provider_id) on delete restrict
);
create index if not exists provider_handoffs_recent
 on public.levytate_provider_handoff_responses(provider_id,organisation_id,responded_at desc);

alter table public.levytate_provider_showcase_entries enable row level security;
alter table public.levytate_provider_showcase_entries force row level security;
alter table public.levytate_provider_handoff_responses enable row level security;
alter table public.levytate_provider_handoff_responses force row level security;

revoke all on public.levytate_provider_showcase_entries from public,anon,authenticated;
revoke all on public.levytate_provider_handoff_responses from public,anon,authenticated;
grant select,insert,update on public.levytate_provider_showcase_entries to service_role;
grant select,insert,update on public.levytate_provider_handoff_responses to service_role;

create policy showcase_service_only on public.levytate_provider_showcase_entries
  for all to service_role using (true) with check (true);
create policy handoff_service_only on public.levytate_provider_handoff_responses
  for all to service_role using (true) with check (true);

create function public.levytate_validate_provider_showcase()
returns trigger language plpgsql security invoker
set search_path=pg_catalog,public as $validator$
declare m public.levytate_provider_memberships%rowtype;
begin
 select * into m from public.levytate_provider_memberships
 where id=new.provider_membership_id and provider_id=new.provider_id
   and active=true and role='Provider Admin'
   and auth_binding_status='bound' and auth_subject is not null;
 if not found then raise exception using errcode='PT403', message='Active verified Provider Admin required'; end if;
 if not exists(select 1 from public.levytate_providers p where p.provider_id=new.provider_id and p.status='Active') then
   raise exception using errcode='PT403',message='Provider catalogue identity unavailable';end if;
 if new.linked_programme_id is not null and not exists(
  select 1 from public.levytate_provider_programmes p
  where p.id=new.linked_programme_id and p.provider_id=new.provider_id and p.record_status='Active'
 ) then raise exception using errcode='PT403',message='Programme is outside the provider catalogue';end if;
 if tg_op='UPDATE' then
  if new.id is distinct from old.id or new.provider_id is distinct from old.provider_id
    or new.revision<>old.revision+1 then raise exception using errcode='PT409',message='Showcase revision or scope conflict';end if;
  new.updated_at=clock_timestamp();
 end if;
 if new.status='submitted' and new.submitted_at is null then new.submitted_at=clock_timestamp(); end if;
 if new.status='draft' then new.submitted_at=null; end if;
 return new;
end $validator$;
create trigger levytate_provider_showcase_guard before insert or update on public.levytate_provider_showcase_entries
for each row execute function public.levytate_validate_provider_showcase();

create function public.levytate_validate_provider_handoff()
returns trigger language plpgsql security invoker
set search_path=pg_catalog,public as $handoff$
declare m public.levytate_provider_memberships%rowtype;
begin
 select * into m from public.levytate_provider_memberships
 where id=new.provider_membership_id and provider_id=new.provider_id
   and active=true and auth_binding_status='bound' and auth_subject is not null;
 if not found then raise exception using errcode='PT403',message='Active provider membership required';end if;
 if not exists(select 1 from public.levytate_organisation_capabilities c
     where c.organisation_id=new.organisation_id and c.provider_delivery_enabled=true)
   or not exists(select 1 from public.levytate_provider_delivery_grants g
     where g.organisation_id=new.organisation_id and g.provider_id=new.provider_id and g.enabled=true)
   or not exists(select 1 from public.levytate_organisation_providers op
     where op.organisation_id=new.organisation_id and op.provider_id=new.provider_id and op.status='Active')
 then raise exception using errcode='PT403',message='Employer delivery sharing has not been granted';end if;
 if not exists(
  select 1 from public.levytate_learner_records l
  join public.levytate_applications a on a.organisation_id=l.organisation_id and a.id=l.application_id
  join public.levytate_organisation_programmes op on op.organisation_id=l.organisation_id
    and op.programme_id=l.programme_id and op.provider_id=l.provider_id and op.status='Active'
  where l.organisation_id=new.organisation_id and l.id=new.learner_record_id
   and l.application_id=new.application_id and l.provider_id=new.provider_id
   and l.record_status='Active' and l.lifecycle_status='pre_enrolment'
   and a.status='Approved for Enrolment'
 ) then raise exception using errcode='PT409',message='Only current assigned pre-enrolment handoffs can be acknowledged';end if;
 if tg_op='UPDATE' then
  if new.organisation_id is distinct from old.organisation_id
   or new.provider_id is distinct from old.provider_id
   or new.learner_record_id is distinct from old.learner_record_id
   or new.application_id is distinct from old.application_id
   or new.revision<>old.revision+1
   then raise exception using errcode='PT409',message='Handoff scope or revision changed';end if;
 end if;
 new.responded_at=clock_timestamp();
 return new;
end $handoff$;
create trigger levytate_provider_handoff_guard before insert or update on public.levytate_provider_handoff_responses
for each row execute function public.levytate_validate_provider_handoff();

revoke all on function public.levytate_validate_provider_showcase() from public,anon,authenticated;
revoke all on function public.levytate_validate_provider_handoff() from public,anon,authenticated;
