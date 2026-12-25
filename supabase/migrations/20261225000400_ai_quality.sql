-- Watches the AI work without taking part in it. One piece of work, such as a turn, is a
-- trace. Its steps are ai_steps, and the calls in ai_calls. Both hold ids, counts and
-- codes only, never what a client wrote or what AI answered.

-- US dollars for a million tokens. A new price is a new row, so that old costs stay
-- explainable.
create table public.ai_prices (
  id int generated always as identity primary key,
  provider text not null default 'openai',
  model text not null,
  valid_from timestamptz not null,
  input numeric not null check (input >= 0),
  cached numeric not null check (cached >= 0),
  output numeric not null check (output >= 0),
  created_at timestamptz not null default now(),
  unique (model, valid_from)
);
insert into public.ai_prices (model, valid_from, input, cached, output) values
  ('gpt-6-luna', '2026-12-01', 0.1, 0.01, 0.5),
  ('gpt-6.1-terra', '2026-12-01', 1, 0.05, 5);
create trigger ai_prices_immutable before update on public.ai_prices
  for each row execute function private.reject_change();
alter table public.ai_prices enable row level security;
grant select, insert on public.ai_prices to service_role;

alter table public.ai_calls
  -- No foreign key: a trace is saved when its work ends, and may never be when the server stops.
  add column trace_id uuid,
  -- The step this call was made in.
  add column parent_id uuid,
  add column attempt int not null default 1 check (attempt > 0),
  add column provider text not null default 'openai',
  add column reasoning text check (char_length(reasoning) <= 20),
  add column price_id int references public.ai_prices (id);
create index ai_calls_trace on public.ai_calls (trace_id);
create index ai_calls_created on public.ai_calls (created_at);

-- Every call is priced here, with the price of its day. No price means no estimate.
create function private.price_ai_call() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v public.ai_prices;
begin
  if new.input_tokens is null or new.output_tokens is null then
    return new;
  end if;
  select * into v from public.ai_prices p
   where p.model = new.model and p.provider = new.provider and p.valid_from <= new.created_at
   order by p.valid_from desc limit 1;
  new.price_id := v.id;
  new.cost_usd := (
    (new.input_tokens - least(coalesce(new.cached_tokens, 0), new.input_tokens)) * v.input
    + coalesce(new.cached_tokens, 0) * v.cached + new.output_tokens * v.output
  ) / 1000000;
  return new;
end;
$$;
create trigger ai_calls_price before update of input_tokens, cached_tokens, output_tokens
  on public.ai_calls for each row execute function private.price_ai_call();

-- As before, and now with what the call belongs to. The version that is still running
-- while this one goes live leaves p_about out.
drop function public.reserve_ai_call(uuid, text, text, int, int, int);
create function public.reserve_ai_call(
  p_project uuid, p_purpose text, p_model text, p_prompt_version int, p_tokens int, p_budget int,
  p_about jsonb default '{}'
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
  insert into public.ai_calls (project_id, purpose, model, prompt_version, reserved_tokens,
    response_id, trace_id, parent_id, attempt, reasoning)
  values (p_project, p_purpose, p_model, p_prompt_version, p_tokens,
    (p_about ->> 'response')::uuid, (p_about ->> 'trace')::uuid, (p_about ->> 'parent')::uuid,
    coalesce((p_about ->> 'attempt')::int, 1), p_about ->> 'reasoning')
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.reserve_ai_call(uuid, text, text, int, int, int, jsonb)
  from public, anon, authenticated;
grant execute on function public.reserve_ai_call(uuid, text, text, int, int, int, jsonb) to service_role;

create table public.ai_traces (
  id uuid primary key,
  project_id uuid not null references public.projects (id) on delete cascade,
  kind text not null check (char_length(kind) between 1 and 50),
  -- fell_back: AI could not help, and the client went on without it.
  status text not null check (status in ('ok', 'fell_back', 'failed')),
  response_id uuid references public.responses (id) on delete set null,
  started_at timestamptz not null,
  duration_ms int not null check (duration_ms >= 0),
  -- The name of the error. Messages can repeat what a client wrote.
  error text check (char_length(error) <= 100)
);
create index ai_traces_project on public.ai_traces (project_id);
create index ai_traces_response on public.ai_traces (response_id);
create index ai_traces_started on public.ai_traces (started_at);

create table public.ai_steps (
  id uuid primary key,
  trace_id uuid not null references public.ai_traces (id) on delete cascade,
  parent_id uuid,
  operation text not null check (char_length(operation) between 1 and 50),
  status text not null check (status in ('ok', 'refused', 'failed')),
  started_at timestamptz not null,
  duration_ms int not null check (duration_ms >= 0),
  -- Ids, counts and codes.
  detail jsonb not null default '{}' check (pg_column_size(detail) < 4000)
);
create index ai_steps_trace on public.ai_steps (trace_id);

-- Rules that need no judgement. One row for each rule and trace.
create table public.ai_checks (
  trace_id uuid not null references public.ai_traces (id) on delete cascade,
  rule text not null,
  version int not null,
  passed boolean not null,
  -- How many things broke the rule, and the ids of the first ones.
  found int not null check (found >= 0),
  ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  primary key (trace_id, rule),
  check (passed = (found = 0))
);
create index ai_checks_failed on public.ai_checks (rule) where not passed;

alter table public.ai_traces enable row level security;
alter table public.ai_steps enable row level security;
alter table public.ai_checks enable row level security;
grant select, insert, delete on public.ai_traces to service_role;
grant select, insert on public.ai_steps, public.ai_checks to service_role;

-- Looks at what was saved, apart from the code that saved it. Changes nothing.
create function public.check_discovery(p_project uuid)
returns table (rule text, ids uuid[])
language sql stable security definer set search_path = '' as $$
  with s as (
    select * from public.discovery_sessions d where d.project_id = p_project and d.bank_version >= 2
  ), q as (
    select q.*, lag(q.item, 1) over w as one, lag(q.item, 2) over w as two, lag(q.item, 3) over w as three,
      row_number() over (partition by q.topic order by q.sequence) as nth,
      count(*) filter (where q.is_clarification) over (partition by q.topic order by q.sequence) as again,
      -- A question that was left open may be asked again.
      count(*) filter (where q.status not in ('unanswered', 'skipped')) over (
        partition by lower(regexp_replace(q.text, '[^[:alnum:]]+', '', 'g')) order by q.sequence
        rows between unbounded preceding and 1 preceding) as same,
      row_number() over (order by q.sequence desc) as from_end
    from public.questions q where q.project_id = p_project
    window w as (order by q.sequence)
  ), f as (
    select f.* from public.findings f where f.project_id = p_project and not f.outdated
  ), broken (rule, id) as (
    select 'questions_in_total', q.id from q, s where q.sequence > s.max_questions
    union all
    select 'questions_per_part', q.id from q, s
     where q.nth > coalesce(s.limits -> 'categories' ->> q.topic, s.limits ->> 'category')::int
    union all
    select 'clarifications_per_part', q.id from q, s
     where q.is_clarification and q.again > (s.limits ->> 'clarifications')::int
    union all
    select 'follow_ups_in_a_row', q.id from q, s
     where s.bank_version >= 4 and q.item = q.one and q.item = q.two and q.item = q.three
    union all
    select 'question_not_repeated', q.id from q, s where s.bank_version >= 4 and q.same > 0
    union all
    -- Only the newest: a client may give the project another name later.
    select 'question_has_basis', q.id from q, s
     where s.bank_version >= 4 and q.from_end = 1 and not private.basis_is_real(p_project, q.basis)
    union all
    select 'line_has_evidence', f.id from f
     where not exists (select 1 from public.finding_evidence e where e.finding_id = f.id)
    union all
    select 'evidence_is_real', e.id from f
      join public.finding_evidence e on e.finding_id = f.id
      join public.responses r on r.id = e.response_id
     where r.project_id <> p_project or not coalesce(case e.kind
       when 'written' then strpos(r.original_text, e.quote) > 0 else e.quote = any (r.chosen) end, false)
    union all
    select 'confirmed_by_owner', f.id from f join public.projects p on p.id = f.project_id
     where f.classification = 'CLIENT_CONFIRMED'
       and (f.approved_by is distinct from p.owner_id or f.approved_version is distinct from f.version)
  ), rules (rule) as (
    values ('questions_in_total'), ('questions_per_part'), ('clarifications_per_part'),
      ('follow_ups_in_a_row'), ('question_not_repeated'), ('question_has_basis'),
      ('line_has_evidence'), ('evidence_is_real'), ('confirmed_by_owner')
  )
  select r.rule, coalesce(array_agg(b.id) filter (where b.id is not null), '{}')
    from rules r left join broken b on b.rule = r.rule
   where exists (select 1 from s)
   group by r.rule
$$;
revoke execute on function public.check_discovery(uuid) from public, anon, authenticated;
grant execute on function public.check_discovery(uuid) to service_role;

-- Saves a finished trace with its steps, and checks the rules. Sending it twice changes nothing.
create function public.record_ai_trace(p_trace jsonb, p_steps jsonb) returns boolean
language plpgsql set search_path = '' as $$
declare
  v_id uuid := (p_trace ->> 'id')::uuid;
  v_project uuid := (p_trace ->> 'project')::uuid;
begin
  insert into public.ai_traces (id, project_id, kind, status, response_id, started_at, duration_ms, error)
  values (v_id, v_project, p_trace ->> 'kind', p_trace ->> 'status', (p_trace ->> 'response')::uuid,
    (p_trace ->> 'started')::timestamptz, (p_trace ->> 'ms')::int, p_trace ->> 'error')
  on conflict (id) do nothing;
  if not found then
    return false;
  end if;
  insert into public.ai_steps (id, trace_id, parent_id, operation, status, started_at, duration_ms, detail)
  select (t ->> 'id')::uuid, v_id, (t ->> 'parent')::uuid, t ->> 'operation', t ->> 'status',
    (t ->> 'started')::timestamptz, (t ->> 'ms')::int, coalesce(t -> 'detail', '{}')
    from jsonb_array_elements(p_steps) t;
  insert into public.ai_checks (trace_id, rule, version, passed, found, ids)
  select v_id, c.rule, 1, cardinality(c.ids) = 0, cardinality(c.ids), c.ids[1:10]
    from public.check_discovery(v_project) c;
  return true;
end;
$$;
revoke execute on function public.record_ai_trace(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.record_ai_trace(jsonb, jsonb) to service_role;
