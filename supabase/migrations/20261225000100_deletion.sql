-- How long we keep things. Matches /privacy, so change both together.
-- A project goes one month after it was last used, and never without an email two weeks
-- before. projects.updated_at is when it was last used: opening it counts.

-- The newest warning. Using the project after it makes it void.
create table public.deletion_notices (
  project_id uuid primary key references public.projects (id) on delete cascade,
  sent_at timestamptz not null default now()
);
alter table public.deletion_notices enable row level security;
revoke all on public.deletion_notices from anon, authenticated, service_role;
grant select, insert, update on public.deletion_notices to service_role;

-- Projects whose owner has to be warned now.
create function public.notices_due(p_limit int) returns table (id uuid, name text, email text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, s.email
    from public.projects p
    join public.discovery_starts s on s.id = p.start_id
    left join public.deletion_notices n on n.project_id = p.id
   where p.updated_at < now() - interval '16 days'
     and (n.sent_at is null or n.sent_at <= p.updated_at)
   order by p.updated_at
   limit p_limit;
$$;

-- Everything about these projects goes, except the bare record of a payment.
create function private.remove_projects(p_projects uuid[]) returns void
language plpgsql set search_path = '' as $$
declare
  v_starts uuid[];
begin
  select array_agg(p.start_id) into v_starts from public.projects p where p.id = any (p_projects);
  update public.payments y set project_id = null, document_id = null, checkout_url = null
   where y.project_id = any (p_projects);
  delete from public.projects p where p.id = any (p_projects);
  delete from public.discovery_starts s where s.id = any (v_starts);
end;
$$;
revoke execute on function private.remove_projects(uuid[]) from public;

-- The client deletes one project.
create function public.delete_project(p_project uuid, p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.projects p where p.id = p_project and p.owner_id = p_user for update;
  if not found then
    return false;
  end if;
  perform private.remove_projects(array[p_project]);
  return true;
end;
$$;

-- Runs every day. Returns how many of each it deleted.
create function public.delete_unused() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_projects uuid[];
  v_starts int;
  v_enquiries int;
begin
  -- Locked first, so a project that is opened right now stays.
  select array_agg(x.id) into v_projects from (
    select p.id from public.projects p
      join public.deletion_notices n on n.project_id = p.id
     where p.updated_at < now() - interval '30 days'
       and n.sent_at > p.updated_at
       and n.sent_at <= now() - interval '14 days'
       for update of p
  ) x;
  if v_projects is not null then
    perform private.remove_projects(v_projects);
  end if;

  -- Ideas whose link was never opened. The address was never confirmed, so nobody is warned.
  delete from public.discovery_starts s
   where s.confirmed_at is null and s.created_at < now() - interval '30 days';
  get diagnostics v_starts = row_count;
  delete from public.enquiries e where e.created_at < now() - interval '30 days';
  get diagnostics v_enquiries = row_count;
  delete from public.sign_in_requests r where r.created_at < now() - interval '1 day';

  return jsonb_build_object('projects', coalesce(cardinality(v_projects), 0),
    'starts', v_starts, 'enquiries', v_enquiries);
end;
$$;

-- Accounts with nothing left in them that nobody signed in to for a month.
create function public.empty_accounts(p_limit int) returns table (id uuid, email text)
language sql stable security definer set search_path = '' as $$
  select u.id, lower(u.email)
    from auth.users u
   where greatest(u.created_at, u.last_sign_in_at) < now() - interval '30 days'
     and not exists (select 1 from public.projects p where p.owner_id = u.id)
     and not exists (select 1 from public.discovery_starts s
       where s.user_id = u.id or s.email = lower(u.email))
   order by u.created_at
   limit p_limit;
$$;

revoke execute on function
  public.notices_due(int), public.delete_project(uuid, uuid),
  public.delete_unused(), public.empty_accounts(int)
  from public, anon, authenticated;
grant execute on function
  public.notices_due(int), public.delete_project(uuid, uuid),
  public.delete_unused(), public.empty_accounts(int)
  to service_role;
