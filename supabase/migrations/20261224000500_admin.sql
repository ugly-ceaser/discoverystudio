-- The admin dashboard. Admins read through the server, which checks who is asking.
-- Nothing here is open to people who are signed in, admins included.

-- What admins did. It has no foreign keys, so it outlives what it is about.
create table public.admin_actions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null,
  admin_email text not null,
  action text not null check (action in ('reopen_discovery', 'resend_document')),
  project_id uuid,
  reason text check (char_length(trim(reason)) between 1 and 500),
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index admin_actions_time on public.admin_actions (created_at desc);
create index admin_actions_project on public.admin_actions (project_id);
create trigger admin_actions_locked before update or delete on public.admin_actions
  for each row execute function private.reject_change();
alter table public.admin_actions enable row level security;
revoke all on public.admin_actions from anon, authenticated, service_role;
grant select on public.admin_actions to service_role;

-- The views use the rights of whoever reads them, and only the server may.
create view public.admin_projects with (security_invoker = true) as
select p.id, p.name, p.type, p.company, s.email, s.idea, p.created_at, p.updated_at,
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
  concat_ws(' ', p.name, p.company, s.email, s.idea) as search
from public.projects p
join public.discovery_starts s on s.id = p.start_id
left join public.discovery_sessions d on d.project_id = p.id;

create view public.admin_clients with (security_invoker = true) as
select s.email,
  count(*) as ideas,
  count(p.id) as projects,
  bool_or(s.confirmed_at is not null) as opened,
  min(s.created_at) as first_at,
  max(greatest(s.created_at, p.updated_at)) as last_at,
  coalesce(sum((select count(*) from public.payments y
    where y.project_id = p.id and y.status = 'paid')), 0)::int as paid
from public.discovery_starts s
left join public.projects p on p.start_id = s.id
group by s.email;

create view public.admin_payments with (security_invoker = true) as
select y.id, y.reference, y.status, y.usd_cents, y.amount, y.live, y.version, y.created_at,
  y.paid_at, y.emailed_at, y.project_id, p.name, s.email,
  concat_ws(' ', y.reference, y.provider_id, p.name, s.email) as search
from public.payments y
left join public.projects p on p.id = y.project_id
left join public.discovery_starts s on s.id = p.start_id;

create view public.admin_ai_usage with (security_invoker = true) as
select a.project_id, a.purpose,
  count(*) as calls,
  count(*) filter (where a.outcome not in ('ok', 'started')) as failed,
  coalesce(sum(coalesce(a.input_tokens + a.output_tokens, a.reserved_tokens)), 0) as tokens,
  coalesce(sum(a.cost_usd), 0) as cost
from public.ai_calls a
group by a.project_id, a.purpose;

-- What somebody may have to look at. Emails get five minutes to go out.
create view public.admin_problems with (security_invoker = true) as
select 'link_email' as kind, null::uuid as project_id, s.email, null::text as name,
    1::bigint as times, s.created_at as at
  from public.discovery_starts s
 where s.sent_at is null and s.confirmed_at is null
   and s.created_at between now() - interval '30 days' and now() - interval '5 minutes'
union all
select 'enquiry_email', null, e.email, e.name, 1, e.created_at from public.enquiries e
 where e.sent_at is null
   and e.created_at between now() - interval '30 days' and now() - interval '5 minutes'
union all
select 'document_email', y.project_id, y.email, y.name, 1, y.paid_at from public.admin_payments y
 where y.status = 'paid' and y.emailed_at is null and y.project_id is not null
   and y.paid_at < now() - interval '5 minutes'
union all
select 'ai', p.id, s.email, p.name, count(*), max(a.created_at)
  from public.ai_calls a
  join public.projects p on p.id = a.project_id
  join public.discovery_starts s on s.id = p.start_id
 where a.created_at > now() - interval '7 days'
   and (a.outcome not in ('ok', 'started')
     or (a.outcome = 'started' and a.created_at < now() - interval '5 minutes'))
 group by p.id, s.email, p.name;

revoke all on public.admin_projects, public.admin_clients, public.admin_payments,
  public.admin_ai_usage, public.admin_problems from anon, authenticated, service_role;
grant select on public.admin_projects, public.admin_clients, public.admin_payments,
  public.admin_ai_usage, public.admin_problems to service_role;

-- The ideas of the last 30 days and how far each one got, with the money and AI of those days.
create function public.admin_overview(p_live boolean) returns jsonb
language sql stable set search_path = '' as $$
  with ideas as (
    select p.id as project, d.id as session,
      coalesce(d.state in ('review', 'approved'), false) as finished,
      exists (select 1 from public.documents o where o.project_id = p.id) as documented,
      exists (select 1 from public.payments y
        where y.project_id = p.id and y.status = 'paid' and y.live = p_live) as paid
    from public.discovery_starts s
    left join public.projects p on p.start_id = s.id
    left join public.discovery_sessions d on d.project_id = p.id
    where s.created_at > now() - interval '30 days'
  )
  select jsonb_build_object(
    'ideas', count(*),
    'opened', count(project),
    'started', count(session),
    'finished', count(*) filter (where finished or documented),
    'documented', count(*) filter (where documented),
    'paid', count(*) filter (where paid),
    'payments', (select jsonb_build_object('count', count(*),
        'usd_cents', coalesce(sum(y.usd_cents), 0), 'amount', coalesce(sum(y.amount), 0))
      from public.payments y where y.status = 'paid' and y.live = p_live
        and y.paid_at > now() - interval '30 days'),
    'ai', (select coalesce(jsonb_agg(to_jsonb(u) order by u.cost desc, u.purpose), '[]') from (
      select a.purpose, count(*) as calls,
        count(*) filter (where a.outcome not in ('ok', 'started')) as failed,
        coalesce(sum(coalesce(a.input_tokens + a.output_tokens, a.reserved_tokens)), 0) as tokens,
        coalesce(sum(a.cost_usd), 0) as cost
      from public.ai_calls a where a.created_at > now() - interval '30 days'
      group by a.purpose) u)
  ) from ideas;
$$;

-- Lets the client answer more. Whatever they said or approved stays as it is, and only
-- they can approve again. The allowance is always 5 questions.
create function public.admin_reopen(
  p_project uuid, p_admin uuid, p_email text, p_version int, p_limits jsonb, p_reason text
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  s public.discovery_sessions;
begin
  perform 1 from public.projects p where p.id = p_project for update;
  select * into s from public.discovery_sessions d
   where d.project_id = p_project and d.bank_version >= 2 and d.version = p_version
     and d.state in ('review', 'approved') for update;
  if not found then
    return 'stale';
  end if;
  if s.max_questions + 5 > 60 then
    return 'limited';
  end if;
  if (p_limits ->> 'total')::int is distinct from s.max_questions + 5 then
    raise exception 'the allowance is 5 questions' using errcode = 'check_violation';
  end if;
  update public.discovery_sessions d
     set state = 'review', limits = p_limits, max_questions = s.max_questions + 5,
         version = d.version + 1
   where d.id = s.id;
  update public.projects p set updated_at = now() where p.id = p_project;
  insert into public.admin_actions (admin_id, admin_email, action, project_id, reason, detail)
    values (p_admin, p_email, 'reopen_discovery', p_project, coalesce(p_reason, ''),
      jsonb_build_object('from', s.state, 'questions', s.max_questions + 5));
  return 'ok';
end;
$$;

-- Allows one more email of a paid document. The server sends it right after this.
create function public.admin_resend(p_reference text, p_admin uuid, p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  y public.payments;
begin
  select * into y from public.payments x
   where x.reference = p_reference and x.status = 'paid' and x.document_id is not null for update;
  if not found then
    return 'stale';
  end if;
  -- Pressed twice, or it is being sent right now.
  if greatest(y.email_tried_at, y.emailed_at) > now() - interval '2 minutes' then
    return 'limited';
  end if;
  update public.payments x set emailed_at = null, email_tried_at = null where x.id = y.id;
  insert into public.admin_actions (admin_id, admin_email, action, project_id, detail)
    values (p_admin, p_email, 'resend_document', y.project_id,
      jsonb_build_object('reference', p_reference, 'version', y.version));
  return 'ok';
end;
$$;

revoke execute on function
  public.admin_overview(boolean),
  public.admin_reopen(uuid, uuid, text, int, jsonb, text),
  public.admin_resend(text, uuid, text)
  from public, anon, authenticated;
grant execute on function
  public.admin_overview(boolean),
  public.admin_reopen(uuid, uuid, text, int, jsonb, text),
  public.admin_resend(text, uuid, text)
  to service_role;
