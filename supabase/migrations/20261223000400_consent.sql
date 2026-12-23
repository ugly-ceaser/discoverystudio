-- Proof of consent. created_at is when the person agreed.
-- Empty only for local test rows saved before consent was asked for.
alter table public.discovery_starts add column consent_version text;

drop function public.record_discovery_start(text, text, text);

-- Same limits as before. Now refuses to save anything without consent.
create function public.record_discovery_start(
  p_email text, p_idea text, p_ip_hash text, p_consent_version text
) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_id uuid;
  v_email int;
  v_ip int;
  v_all int;
begin
  if coalesce(p_consent_version, '') = '' then
    raise exception 'consent is required' using errcode = 'check_violation';
  end if;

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

  insert into public.discovery_starts (email, idea, ip_hash, consent_version)
  values (p_email, p_idea, p_ip_hash, p_consent_version)
  returning id into v_id;
  return v_id;
end;
$$;
grant execute on function public.record_discovery_start(text, text, text, text) to service_role;
