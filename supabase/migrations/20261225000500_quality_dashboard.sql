-- What the team sees about the quality of AI. Counts, codes and costs only: nothing here
-- holds what a client wrote.

-- What people think of a result of the quality lab, whose clients are made up. Two people
-- may disagree, and a new opinion is a new row. It changes nothing about any project.
create table public.ai_reviews (
  id uuid primary key default gen_random_uuid(),
  -- The run of the lab, by the moment it ended.
  run_at timestamptz not null,
  case_id text not null check (char_length(case_id) between 1 and 100),
  -- What the lab said, so that people and the judge can be compared.
  status text not null check (status in ('PASSED', 'FAILED', 'NEEDS_HUMAN_REVIEW', 'NOT_EVALUATED')),
  verdict text not null check (verdict in ('CORRECT', 'PARTIALLY_CORRECT', 'INCORRECT', 'UNSUPPORTED',
    'IRRELEVANT', 'DUPLICATE', 'MISSING_CONTEXT', 'INCORRECT_CLASSIFICATION')),
  severity text check (severity in ('low', 'medium', 'high')),
  explanation text check (char_length(trim(explanation)) between 1 and 1000),
  correction text check (char_length(trim(correction)) between 1 and 1000),
  -- No foreign key, so it outlives the account, like admin_actions.
  admin_id uuid not null,
  admin_email text not null,
  created_at timestamptz not null default now(),
  -- Whoever finds a fault says what it is, and how bad.
  check (verdict = 'CORRECT' or (severity is not null and explanation is not null))
);
create index ai_reviews_run on public.ai_reviews (run_at, case_id);
create trigger ai_reviews_locked before update or delete on public.ai_reviews
  for each row execute function private.reject_change();
alter table public.ai_reviews enable row level security;
revoke all on public.ai_reviews from anon, authenticated, service_role;
grant select, insert on public.ai_reviews to service_role;

create view public.admin_ai_traces with (security_invoker = true) as
select t.id, t.project_id, p.name, t.kind, t.status, t.started_at, t.duration_ms, t.error,
  (select count(*)::int from public.ai_calls c where c.trace_id = t.id) as calls,
  (select coalesce(sum(c.cost_usd), 0) from public.ai_calls c where c.trace_id = t.id) as cost,
  (select count(*)::int from public.ai_checks k where k.trace_id = t.id and not k.passed) as broken
from public.ai_traces t
join public.projects p on p.id = t.project_id;
revoke all on public.admin_ai_traces from anon, authenticated, service_role;
grant select on public.admin_ai_traces to service_role;

-- Everything about one period, so that two periods can be compared.
create function public.admin_ai_quality(p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable set search_path = '' as $$
  with t as (
    select * from public.ai_traces t where t.started_at >= p_from and t.started_at < p_to
  ), c as (
    select * from public.ai_calls c where c.created_at >= p_from and c.created_at < p_to
  ), approved as (
    select f.project_id, count(*) as lines from public.findings f
     where f.classification = 'CLIENT_CONFIRMED' and not f.outdated
       and f.approved_at >= p_from and f.approved_at < p_to
     group by f.project_id
  )
  select jsonb_build_object(
    'work', (select count(*) from t),
    'fell_back', (select count(*) from t where t.status = 'fell_back'),
    'failed', (select count(*) from t where t.status = 'failed'),
    'turns', (select count(*) from t where t.kind = 'turn'),
    'turn_ms', (select percentile_disc(0.5) within group (order by t.duration_ms) from t where t.kind = 'turn'),
    'turn_slow_ms', (select percentile_disc(0.95) within group (order by t.duration_ms) from t where t.kind = 'turn'),
    'calls', (select count(*) from c),
    'cost', (select coalesce(sum(c.cost_usd), 0) from c),
    'unpriced', (select count(*) from c where c.outcome = 'ok' and c.cost_usd is null),
    'approved_projects', (select count(*) from approved),
    'approved_lines', (select coalesce(sum(a.lines), 0) from approved a),
    -- All that those projects ever cost, not only in this period.
    'approved_cost', (select coalesce(sum(a.cost_usd), 0) from public.ai_calls a
      where a.project_id in (select project_id from approved)),
    'kinds', (select coalesce(jsonb_agg(x order by x.times desc, x.kind), '[]') from (
      select t.kind, count(*) as times, count(*) filter (where t.status <> 'ok') as without_ai,
        percentile_disc(0.5) within group (order by t.duration_ms) as ms,
        percentile_disc(0.95) within group (order by t.duration_ms) as slow_ms
        from t group by t.kind) x),
    'rules', (select coalesce(jsonb_agg(x order by x.projects desc, x.rule), '[]') from (
      select k.rule, count(*) as checked,
        count(distinct t.project_id) filter (where not k.passed) as projects
        from t join public.ai_checks k on k.trace_id = t.id group by k.rule) x),
    'refused', (select coalesce(jsonb_agg(x order by x.times desc, x.reason), '[]') from (
      select r as reason, count(*) as times from c, unnest(c.refused) r group by r) x),
    'versions', (select coalesce(jsonb_agg(x order by x.model, x.prompt_version desc), '[]') from (
      select c.model, c.prompt_version, count(*) as calls,
        count(*) filter (where c.outcome <> 'ok') as failed,
        count(*) filter (where cardinality(c.refused) > 0) as refused,
        percentile_disc(0.5) within group (order by c.latency_ms) as ms,
        coalesce(sum(c.cost_usd), 0) as cost
        from c group by c.model, c.prompt_version) x)
  )
$$;
revoke execute on function public.admin_ai_quality(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.admin_ai_quality(timestamptz, timestamptz) to service_role;
