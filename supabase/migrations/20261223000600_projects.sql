-- A project begins when someone opens the private link for their idea.
-- The idea itself stays in discovery_starts, which nobody can change.
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  start_id uuid not null unique references public.discovery_starts (id),
  name text check (char_length(trim(name)) between 1 and 100),
  type text check (type in ('website', 'mobile_app', 'web_app', 'not_sure')),
  company text check (char_length(company) <= 100),
  client_role text check (char_length(client_role) <= 100),
  -- How many setup steps are saved. 3 means setup is finished.
  steps_done smallint not null default 0 check (steps_done between 0 and 3),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint steps_have_answers check (
    (steps_done < 1 or name is not null) and (steps_done < 2 or type is not null)
  )
);

create index projects_owner on public.projects (owner_id, updated_at desc);

create trigger projects_updated before update on public.projects
  for each row execute function private.set_updated_at();

alter table public.projects enable row level security;

create policy "people read their own projects" on public.projects
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "people update their own projects" on public.projects
  for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

grant select on public.projects to authenticated;
grant update (name, type, company, client_role, steps_done) on public.projects to authenticated;
grant select, insert on public.projects to service_role;

-- Ties a start to the account that proved it owns the address, and returns its
-- project. Safe to repeat. Returns null when the start belongs to someone else.
create function public.open_start(p_start uuid, p_user uuid, p_email text) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_id uuid;
begin
  update public.discovery_starts s
     set confirmed_at = coalesce(s.confirmed_at, now()), user_id = p_user
   where s.id = p_start and s.email = p_email
     and (s.user_id is null or s.user_id = p_user);
  if not found then
    return null;
  end if;

  insert into public.projects (owner_id, start_id) values (p_user, p_start)
  on conflict (start_id) do nothing;
  select p.id into v_id from public.projects p where p.start_id = p_start;
  return v_id;
end;
$$;
grant execute on function public.open_start(uuid, uuid, text) to service_role;

-- Counts sign-in emails so nobody can flood an inbox. Kept for a day.
create table public.sign_in_requests (
  id bigint generated always as identity primary key,
  email text not null,
  ip_hash text not null,
  created_at timestamptz not null default now()
);
create index sign_in_requests_created on public.sign_in_requests (created_at);
alter table public.sign_in_requests enable row level security;
grant select, insert, delete on public.sign_in_requests to service_role;

-- Limits per hour: 5 for an address, 20 for a connection, 300 overall.
create function public.allow_sign_in_email(p_email text, p_ip_hash text) returns boolean
language plpgsql set search_path = '' as $$
declare
  v_email int;
  v_ip int;
  v_all int;
begin
  perform pg_advisory_xact_lock(hashtext('sign_in_requests'));
  delete from public.sign_in_requests r where r.created_at < now() - interval '1 day';

  select count(*) filter (where r.email = p_email),
         count(*) filter (where r.ip_hash = p_ip_hash),
         count(*)
    into v_email, v_ip, v_all
    from public.sign_in_requests r
   where r.created_at > now() - interval '1 hour';
  if v_email >= 5 or v_ip >= 20 or v_all >= 300 then
    return false;
  end if;

  insert into public.sign_in_requests (email, ip_hash) values (p_email, p_ip_hash);
  return true;
end;
$$;
grant execute on function public.allow_sign_in_email(text, text) to service_role;
