-- What a client wrote is closed to admins until the client opens it, for 7 days at most.
-- Every look is kept, and the client can see it. Matches /privacy.

alter table public.projects add column shared_until timestamptz;
comment on column public.projects.shared_until is 'Until when admins may read this project';

alter table public.admin_actions
  drop constraint admin_actions_action_check,
  add constraint admin_actions_action_check
    check (action in ('reopen_discovery', 'resend_document', 'open_project'));

-- The same list as before, without anything the client wrote but the project's name.
-- Searching must not reveal the rest either.
drop view public.admin_projects;
create view public.admin_projects with (security_invoker = true) as
select p.id, p.name, s.email, p.created_at, p.updated_at,
  case when p.shared_until > now() then p.shared_until end as shared_until,
  case
    when p.steps_done < 3 then 'setup'
    when d.state is null then 'ready'
    when d.state = 'thinking' then 'in_progress'
    when d.state = 'approved' and exists (
      select 1 from public.payments y where y.project_id = p.id and y.status = 'paid') then 'paid'
    when d.state = 'approved' and exists (
      select 1 from public.documents o where o.project_id = p.id) then 'documented'
    else d.state
  end as stage,
  coalesce(d.question_count, 0) as questions,
  coalesce(d.max_questions, 0) as max_questions,
  (select coalesce(sum(a.cost_usd), 0) from public.ai_calls a where a.project_id = p.id) as ai_cost,
  concat_ws(' ', p.name, s.email) as search
from public.projects p
join public.discovery_starts s on s.id = p.start_id
left join public.discovery_sessions d on d.project_id = p.id;
revoke all on public.admin_projects from anon, authenticated, service_role;
grant select on public.admin_projects to service_role;

-- The client opens or closes a project to the team. Asking again starts the 7 days again.
create function public.set_team_access(p_project uuid, p_user uuid, p_open boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.projects p
     set shared_until = case when p_open then now() + interval '7 days' end
   where p.id = p_project and p.owner_id = p_user;
  return found;
end;
$$;

-- Asked before anything is shown to an admin. True only while the client allows it, and
-- then the look is on record. Moving between the pages of a project is one look.
create function public.admin_open_project(p_project uuid, p_admin uuid, p_email text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.projects p
    where p.id = p_project and p.shared_until > now() for update;
  if not found then
    return false;
  end if;
  if not exists (
    select 1 from public.admin_actions a
     where a.project_id = p_project and a.admin_id = p_admin and a.action = 'open_project'
       and a.created_at > now() - interval '10 minutes'
  ) then
    insert into public.admin_actions (admin_id, admin_email, action, project_id)
      values (p_admin, p_email, 'open_project', p_project);
  end if;
  return true;
end;
$$;

revoke execute on function
  public.set_team_access(uuid, uuid, boolean), public.admin_open_project(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function
  public.set_team_access(uuid, uuid, boolean), public.admin_open_project(uuid, uuid, text)
  to service_role;
