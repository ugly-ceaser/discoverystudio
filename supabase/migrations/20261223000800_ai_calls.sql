-- Every call to OpenAI, including failed ones. Counts and outcomes only: what
-- was sent and what came back are never stored here.

create table public.ai_calls (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  purpose text not null check (char_length(purpose) between 1 and 50),
  model text not null,
  prompt_version int not null,
  outcome text not null default 'started' check (outcome in
    ('started', 'ok', 'invalid', 'refused', 'incomplete', 'timeout', 'rejected', 'failed')),
  -- The most this call could use, held before it is sent.
  reserved_tokens int not null check (reserved_tokens > 0),
  -- Null until OpenAI reports them. Until then the whole reservation counts.
  input_tokens int check (input_tokens >= 0),
  cached_tokens int check (cached_tokens >= 0),
  output_tokens int check (output_tokens >= 0),
  latency_ms int check (latency_ms >= 0),
  created_at timestamptz not null default now()
);
create index ai_calls_project on public.ai_calls (project_id);

-- No policies: clients never see this table.
alter table public.ai_calls enable row level security;
grant select, insert on public.ai_calls to service_role;
grant update (outcome, input_tokens, cached_tokens, output_tokens, latency_ms)
  on public.ai_calls to service_role;

-- Holds tokens for one call, or returns null when the project's budget cannot
-- cover it. Locking the project stops parallel calls from overspending.
create function public.reserve_ai_call(
  p_project uuid, p_purpose text, p_model text, p_prompt_version int, p_tokens int, p_budget int
) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_used bigint;
  v_id uuid;
begin
  perform 1 from public.projects p where p.id = p_project for update;
  if not found then
    raise exception 'unknown project';
  end if;
  select coalesce(sum(coalesce(c.input_tokens + c.output_tokens, c.reserved_tokens)), 0)
    into v_used from public.ai_calls c where c.project_id = p_project;
  if v_used + p_tokens > p_budget then
    return null;
  end if;
  insert into public.ai_calls (project_id, purpose, model, prompt_version, reserved_tokens)
    values (p_project, p_purpose, p_model, p_prompt_version, p_tokens)
    returning id into v_id;
  return v_id;
end;
$$;
grant execute on function public.reserve_ai_call(uuid, text, text, int, int, int) to service_role;
