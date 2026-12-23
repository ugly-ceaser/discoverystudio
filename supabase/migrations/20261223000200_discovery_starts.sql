-- =============================================================================
-- "Start discovery" on the landing page.
--
-- One row per request. The person's idea is kept exactly as typed, because it is
-- the first piece of evidence for their product. It is tied to an account only
-- after they open the private link we email them.
-- =============================================================================

create table public.discovery_starts (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email) and char_length(email) <= 254),
  idea text not null check (char_length(idea) between 1 and 4000),
  -- Keyed hash, used only to limit repeated requests.
  ip_hash text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  confirmed_at timestamptz,
  user_id uuid references auth.users (id) on delete cascade,
  check ((confirmed_at is null) = (user_id is null))
);

create index discovery_starts_created on public.discovery_starts (created_at);
create index discovery_starts_email on public.discovery_starts (email, created_at);
create index discovery_starts_ip on public.discovery_starts (ip_hash, created_at);
create index discovery_starts_user on public.discovery_starts (user_id, confirmed_at);

alter table public.discovery_starts enable row level security;

create policy "people read their own starts" on public.discovery_starts
  for select to authenticated using (user_id = (select auth.uid()));
grant select (id, idea, created_at, confirmed_at, user_id)
  on public.discovery_starts to authenticated;

-- Even the server cannot rewrite what the person typed.
revoke update on public.discovery_starts from service_role;
grant update (sent_at, confirmed_at, user_id) on public.discovery_starts to service_role;

-- Saves a start, or returns null when a limit is reached. Limits per hour:
-- 3 for an address, 10 for a connection, 300 overall. The last one stops the
-- form being used to send bulk mail and damage our sender reputation.
create function public.record_discovery_start(
  p_email text, p_idea text, p_ip_hash text
) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_id uuid;
  v_email int;
  v_ip int;
  v_all int;
begin
  -- One at a time, so parallel requests cannot slip past the count.
  perform pg_advisory_xact_lock(hashtext('discovery_starts'));

  select count(*) filter (where s.email = p_email),
         count(*) filter (where s.ip_hash = p_ip_hash),
         count(*)
    into v_email, v_ip, v_all
    from public.discovery_starts s
   where s.created_at > now() - interval '1 hour';

  if v_email >= 3 or v_ip >= 10 or v_all >= 300 then
    return null;
  end if;

  insert into public.discovery_starts (email, idea, ip_hash)
  values (p_email, p_idea, p_ip_hash)
  returning id into v_id;
  return v_id;
end;
$$;
grant execute on function public.record_discovery_start(text, text, text) to service_role;
