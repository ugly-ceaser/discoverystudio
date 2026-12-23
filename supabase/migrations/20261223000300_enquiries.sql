-- Questions for the team from the contact page. Not part of discovery.
create table public.enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  email text not null check (email = lower(email) and char_length(email) <= 254),
  message text not null check (char_length(message) between 1 and 4000),
  -- Keyed hash, used only to limit repeated requests.
  ip_hash text not null,
  created_at timestamptz not null default now(),
  -- Empty means the email to the team failed.
  sent_at timestamptz
);

create index enquiries_created on public.enquiries (created_at);

-- No policies: only the server can reach this table.
alter table public.enquiries enable row level security;

-- Saves a question, or returns null when a limit is reached.
-- Limits per hour: 5 for a connection, 60 overall, to protect the team's inbox.
create function public.record_enquiry(
  p_name text, p_email text, p_message text, p_ip_hash text
) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_id uuid;
  v_ip int;
  v_all int;
begin
  perform pg_advisory_xact_lock(hashtext('enquiries'));

  select count(*) filter (where e.ip_hash = p_ip_hash), count(*)
    into v_ip, v_all
    from public.enquiries e
   where e.created_at > now() - interval '1 hour';

  if v_ip >= 5 or v_all >= 60 then
    return null;
  end if;

  insert into public.enquiries (name, email, message, ip_hash)
  values (p_name, p_email, p_message, p_ip_hash)
  returning id into v_id;
  return v_id;
end;
$$;
grant execute on function public.record_enquiry(text, text, text, text) to service_role;
