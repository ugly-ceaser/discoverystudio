-- What AI understood from each response, with proof, and the topics it suggested
-- leaving out. AI output is checked again here, whatever the server sends.

alter table public.questions
  -- One short explanation for each option, in the same order.
  add column option_details text[],
  add column multiple boolean not null default true,
  add constraint questions_explain_options check
    (option_details is null or cardinality(option_details) = cardinality(options));

-- The response that a state came from, so that changing it can undo the state.
alter table public.session_items add column response_id uuid references public.responses (id);

alter table public.ai_calls
  add column response_id uuid references public.responses (id) on delete set null,
  add column error text check (char_length(error) <= 100),
  -- Why the backend refused the question that came back, if it did.
  add column refused text[],
  add column cost_usd numeric(12, 8) check (cost_usd >= 0);
grant update (error, refused, cost_usd) on public.ai_calls to service_role;

-- INFERRED: AI's reading of a response. UNRESOLVED: unclear or contradictory.
-- CLIENT_CONFIRMED: approved by the client, in exactly this version.
-- AI recommendations never go here. They get their own table when they are built.
create table public.findings (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.discovery_sessions (project_id) on delete cascade,
  item text not null,
  classification text not null check (classification in ('INFERRED', 'UNRESOLVED', 'CLIENT_CONFIRMED')),
  statement text not null check (char_length(trim(statement)) between 1 and 500),
  version int not null default 1,
  -- True when the response behind it was replaced.
  outdated boolean not null default false,
  approved_by uuid references auth.users (id),
  approved_at timestamptz,
  approved_version int,
  created_at timestamptz not null default now(),
  unique (id, project_id),
  constraint findings_need_approval check (
    classification <> 'CLIENT_CONFIRMED'
    or (approved_by is not null and approved_at is not null and approved_version is not distinct from version)
  )
);
create index findings_project on public.findings (project_id);
create index findings_approver on public.findings (approved_by);

create table public.finding_evidence (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  finding_id uuid not null,
  response_id uuid not null references public.responses (id) on delete cascade,
  -- "chosen" is a suggested answer the client picked, not their own words.
  kind text not null check (kind in ('written', 'chosen')),
  quote text not null check (char_length(quote) > 0),
  -- Where a written quote starts in the original text, counted from 1.
  starts_at int check (starts_at > 0),
  foreign key (finding_id, project_id) references public.findings (id, project_id) on delete cascade
);
create index finding_evidence_finding on public.finding_evidence (finding_id);
create index finding_evidence_response on public.finding_evidence (response_id);

create table public.category_skips (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.discovery_sessions (project_id) on delete cascade,
  category text not null,
  reason text not null check (char_length(trim(reason)) between 1 and 300),
  response_id uuid not null references public.responses (id) on delete cascade,
  kind text not null check (kind in ('written', 'chosen')),
  quote text not null check (char_length(quote) > 0),
  status text not null default 'active' check (status in ('active', 'reopened', 'outdated')),
  created_at timestamptz not null default now()
);
create unique index category_skips_one_active on public.category_skips (project_id, category)
  where status = 'active';
create index category_skips_response on public.category_skips (response_id);

alter table public.findings enable row level security;
alter table public.finding_evidence enable row level security;
alter table public.category_skips enable row level security;
create policy "people read their own skipped topics" on public.category_skips for select to authenticated
  using (project_id in (select p.id from public.projects p where p.owner_id = (select auth.uid())));
grant select on public.category_skips to authenticated;
grant select, insert on public.findings, public.finding_evidence, public.category_skips to service_role;
-- Nothing can confirm a finding yet. The review will add the one way to do it.
grant update (outdated) on public.findings to service_role;
grant update (status) on public.category_skips to service_role;

-- A confirmed finding needs evidence, and approval by the client who owns the project.
create function private.check_confirmed_finding() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.classification = 'CLIENT_CONFIRMED' and not (
    exists (select 1 from public.finding_evidence e where e.finding_id = new.id)
    and exists (select 1 from public.projects p where p.id = new.project_id and p.owner_id = new.approved_by)
  ) then
    raise exception 'a confirmed finding needs evidence and the client''s approval'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger findings_confirmed before insert or update on public.findings
  for each row execute function private.check_confirmed_finding();

-- Evidence must be the client's exact words, or an option they really chose.
create function private.check_evidence() returns trigger
language plpgsql set search_path = '' as $$
declare
  r public.responses;
begin
  select * into r from public.responses x
    where x.id = new.response_id and x.project_id = new.project_id;
  if not found
    or (new.kind = 'written' and coalesce(strpos(r.original_text, new.quote), 0) = 0)
    or (new.kind = 'chosen' and not coalesce(new.quote = any (r.chosen), false))
  then
    raise exception 'the quote is not in that response' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger finding_evidence_real before insert or update on public.finding_evidence
  for each row execute function private.check_evidence();
create trigger category_skips_real before insert on public.category_skips
  for each row execute function private.check_evidence();

create function private.check_response() returns trigger
language plpgsql set search_path = '' as $$
begin
  if cardinality(new.chosen) > 1 and exists (
    select 1 from public.questions q where q.id = new.question_id and not q.multiple
  ) then
    raise exception 'this question takes one choice' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger responses_one_choice before insert on public.responses
  for each row execute function private.check_response();

-- Whatever rested on a replaced response no longer holds.
create function private.retire_replaced_response() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.findings f set outdated = true
   where exists (
     select 1 from public.finding_evidence e
     where e.finding_id = f.id and e.response_id = new.supersedes_id
   );
  update public.category_skips s set status = 'outdated'
   where s.response_id = new.supersedes_id and s.status = 'active';
  update public.session_items i set state = 'open', response_id = null
   where i.response_id = new.supersedes_id;
  return null;
end;
$$;
create trigger responses_retire after insert on public.responses
  for each row when (new.supersedes_id is not null)
  execute function private.retire_replaced_response();

-- As before, and now with the explanation of each option.
create or replace function public.ask_interview_question(p_project uuid, p_next jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  s public.discovery_sessions;
  v_category text := p_next ->> 'category';
  v_item text := p_next ->> 'item';
  v_again boolean;
  v_asked int;
  v_clarified int;
begin
  select * into strict s from public.discovery_sessions d where d.project_id = p_project for update;
  select count(*), count(*) filter (where q.is_clarification), coalesce(bool_or(q.item = v_item), false)
    into v_asked, v_clarified, v_again
    from public.questions q where q.project_id = p_project and q.topic = v_category;
  if v_asked >= coalesce(s.limits -> 'categories' ->> v_category, s.limits ->> 'category')::int then
    raise exception 'no questions left in this category' using errcode = 'check_violation';
  end if;
  if v_again and v_clarified >= (s.limits ->> 'clarifications')::int then
    raise exception 'no clarifications left in this category' using errcode = 'check_violation';
  end if;
  insert into public.questions
    (project_id, sequence, topic, item, text, why, options, option_details, multiple, source, is_clarification)
  values (
    p_project, s.question_count + 1, v_category, v_item, p_next ->> 'text', p_next ->> 'why',
    array(select jsonb_array_elements_text(p_next -> 'suggestions')),
    case when p_next ? 'details' then array(select jsonb_array_elements_text(p_next -> 'details')) end,
    coalesce((p_next ->> 'multiple')::boolean, true),
    coalesce(p_next ->> 'source', 'prepared'), v_again
  );
  -- The table refuses a count above max_questions.
  update public.discovery_sessions d set question_count = d.question_count + 1 where d.id = s.id;
end;
$$;

-- Saves what one response taught us. The triggers above check every quote.
-- p_learned: { findings: [{ item, classification, statement, evidence: [{ response, kind, quote }] }],
--              skips: [{ category, reason, kind, quote }] }
create function public.save_learned(p_project uuid, p_response uuid, p_items jsonb, p_learned jsonb)
returns void
language plpgsql set search_path = '' as $$
declare
  f jsonb;
  v_finding uuid;
begin
  perform public.save_interview_items(p_project, p_items);
  update public.session_items i set response_id = p_response
   where i.project_id = p_project and p_items ? i.item;
  for f in select * from jsonb_array_elements(p_learned -> 'findings') loop
    if f ->> 'classification' not in ('INFERRED', 'UNRESOLVED') then
      raise exception 'only the client can confirm a finding' using errcode = 'check_violation';
    end if;
    insert into public.findings (project_id, item, classification, statement)
      values (p_project, f ->> 'item', f ->> 'classification', f ->> 'statement')
      returning id into v_finding;
    insert into public.finding_evidence (project_id, finding_id, response_id, kind, quote, starts_at)
      select p_project, v_finding, r.id, e ->> 'kind', e ->> 'quote',
             case when e ->> 'kind' = 'written' then nullif(strpos(r.original_text, e ->> 'quote'), 0) end
        from jsonb_array_elements(f -> 'evidence') e
        join public.responses r on r.id = (e ->> 'response')::uuid;
    if not found then
      raise exception 'a finding needs evidence' using errcode = 'check_violation';
    end if;
  end loop;
  insert into public.category_skips (project_id, category, reason, response_id, kind, quote)
    select p_project, k ->> 'category', k ->> 'reason', p_response, k ->> 'kind', k ->> 'quote'
      from jsonb_array_elements(p_learned -> 'skips') k
    on conflict do nothing;
end;
$$;

-- The second half of a turn, with what was learned. All of it is saved, or none.
create function public.settle_turn(
  p_project uuid, p_user uuid, p_version int, p_response uuid, p_items jsonb, p_learned jsonb,
  p_next jsonb default null
) returns text
language plpgsql set search_path = '' as $$
declare
  v_result text;
begin
  v_result := public.finish_turn(p_project, p_user, p_version, p_items, p_next);
  if v_result = 'ok' then
    perform public.save_learned(p_project, p_response, p_items, p_learned);
  end if;
  return v_result;
end;
$$;

-- What an edited response taught us. Refused if the client has changed it again since.
create function public.learn_from_edit(
  p_project uuid, p_user uuid, p_response uuid, p_items jsonb, p_learned jsonb
) returns text
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.projects p where p.id = p_project and p.owner_id = p_user for update;
  if not found then
    return 'stale';
  end if;
  perform 1 from public.responses r where r.id = p_response and r.project_id = p_project
    and not exists (select 1 from public.responses n where n.supersedes_id = r.id);
  if not found then
    return 'stale';
  end if;
  perform public.save_learned(p_project, p_response, p_items, p_learned);
  return 'ok';
end;
$$;

-- Lets one page finish a turn that stopped halfway. The new version number
-- means whoever had it before can no longer finish it.
create function public.claim_turn(p_project uuid, p_user uuid) returns text
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.projects p where p.id = p_project and p.owner_id = p_user for update;
  if not found then
    return 'stale';
  end if;
  update public.discovery_sessions d set turn_started_at = now(), version = d.version + 1
   where d.project_id = p_project and d.state = 'thinking'
     and d.turn_started_at < now() - interval '45 seconds';
  if found then
    return 'ok';
  end if;
  return case when exists (
    select 1 from public.discovery_sessions d where d.project_id = p_project and d.state = 'thinking'
  ) then 'busy' else 'stale' end;
end;
$$;

-- The client wants to discuss a topic that was left out. The record of why stays.
create function public.reopen_category(p_project uuid, p_user uuid, p_category text) returns text
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.projects p where p.id = p_project and p.owner_id = p_user for update;
  if not found then
    return 'stale';
  end if;
  update public.category_skips s set status = 'reopened'
   where s.project_id = p_project and s.category = p_category and s.status = 'active';
  return case when found then 'ok' else 'stale' end;
end;
$$;

grant execute on function
  public.save_learned(uuid, uuid, jsonb, jsonb),
  public.settle_turn(uuid, uuid, int, uuid, jsonb, jsonb, jsonb),
  public.learn_from_edit(uuid, uuid, uuid, jsonb, jsonb),
  public.claim_turn(uuid, uuid),
  public.reopen_category(uuid, uuid, text)
  to service_role;
