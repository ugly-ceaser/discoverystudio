-- The AI-led interview: 12 categories, suggested answers and clear non-answers.
-- Sessions started with the old questions (bank_version 1) keep their own flow
-- and functions. bank_version is the version of the discovery rules.

alter table public.discovery_sessions
  drop constraint discovery_sessions_state_check,
  add constraint discovery_sessions_state_check
    check (state in ('in_progress', 'thinking', 'paused', 'review')),
  -- The limits this session started with. Later changes do not affect it.
  add column limits jsonb,
  -- When the last answer was saved and the next question was still being chosen.
  add column turn_started_at timestamptz,
  add constraint sessions_have_limits check (bank_version = 1 or limits is not null);

alter table public.questions
  alter column bank_key drop not null,
  add column item text,
  add column why text check (char_length(why) <= 500),
  add column source text not null default 'prepared' check (source in ('prepared', 'ai')),
  add column is_clarification boolean not null default false,
  add constraint questions_name_their_subject check (bank_key is not null or item is not null),
  drop constraint questions_status_check,
  add constraint questions_status_check check (status in
    ('open', 'answered', 'skipped', 'unsure', 'not_applicable', 'unanswered'));

-- "Not sure" and "doesn't apply" are recorded as given, never as missing.
alter table public.responses
  alter column original_text drop not null,
  add column kind text not null default 'answered'
    check (kind in ('answered', 'skipped', 'unsure', 'not_applicable')),
  -- Suggested answers the client picked, word for word.
  add column chosen text[],
  add constraint responses_have_content check (
    case when kind = 'answered'
      then original_text is not null or coalesce(cardinality(chosen), 0) > 0
      else chosen is null
    end
  );

-- What we know about each checklist item.
create table public.session_items (
  project_id uuid not null references public.discovery_sessions (project_id) on delete cascade,
  item text not null,
  state text not null check (state in ('open', 'answered', 'partly', 'unclear', 'conflict',
    'covered', 'unsure', 'not_applicable', 'skipped')),
  updated_at timestamptz not null default now(),
  primary key (project_id, item)
);
create trigger session_items_updated before update on public.session_items
  for each row execute function private.set_updated_at();
alter table public.session_items enable row level security;
create policy "people read their own items" on public.session_items for select to authenticated
  using (project_id in (select p.id from public.projects p where p.owner_id = (select auth.uid())));
grant select on public.session_items to authenticated;
grant select, insert, update on public.session_items to service_role;

-- Opens a question and counts it. Refuses one that would pass a limit, whatever
-- the server asked for. Asking about the same item again is a clarification.
create function public.ask_interview_question(p_project uuid, p_next jsonb) returns void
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
    (project_id, sequence, topic, item, text, why, options, source, is_clarification)
  values (
    p_project, s.question_count + 1, v_category, v_item, p_next ->> 'text', p_next ->> 'why',
    array(select jsonb_array_elements_text(p_next -> 'suggestions')),
    coalesce(p_next ->> 'source', 'prepared'), v_again
  );
  -- The table refuses a count above max_questions.
  update public.discovery_sessions d set question_count = d.question_count + 1 where d.id = s.id;
end;
$$;

create function public.save_interview_items(p_project uuid, p_items jsonb) returns void
language sql set search_path = '' as $$
  insert into public.session_items (project_id, item, state)
    select p_project, i.key, i.value from jsonb_each_text(coalesce(p_items, '{}')) i
  on conflict (project_id, item) do update set state = excluded.state;
$$;

create function public.start_interview(
  p_project uuid, p_user uuid, p_version int, p_limits jsonb, p_next jsonb
) returns text
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.projects p
    where p.id = p_project and p.owner_id = p_user and p.steps_done = 3 for update;
  if not found then
    return 'stale';
  end if;
  if p_version < 2 or p_next is null then
    raise exception 'an interview needs its version and a first question';
  end if;
  insert into public.discovery_sessions (project_id, bank_version, limits, max_questions)
    values (p_project, p_version, p_limits, (p_limits ->> 'total')::int)
    on conflict (project_id) do nothing;
  if found then
    perform public.ask_interview_question(p_project, p_next);
    update public.projects p set updated_at = now() where p.id = p_project;
  end if;
  return 'ok';
end;
$$;

-- First half of a turn: saves the response before anything else can fail.
create function public.record_response(
  p_project uuid, p_user uuid, p_version int, p_question uuid, p_kind text, p_key uuid,
  p_text text default null, p_chosen text[] default null, p_skip_category boolean default false
) returns text
language plpgsql set search_path = '' as $$
declare
  s public.discovery_sessions;
  q public.questions;
begin
  perform 1 from public.projects p where p.id = p_project and p.owner_id = p_user for update;
  if not found then
    return 'stale';
  end if;
  select * into s from public.discovery_sessions d
    where d.project_id = p_project and d.bank_version >= 2 for update;
  if not found then
    return 'stale';
  end if;
  -- The same response sent twice, because the first reply got lost.
  if exists (
    select 1 from public.responses r where r.project_id = p_project and r.idempotency_key = p_key
  ) then
    return 'ok';
  end if;
  if s.version <> p_version or s.state <> 'in_progress' then
    return 'stale';
  end if;
  select * into q from public.questions x
    where x.id = p_question and x.project_id = p_project and x.status = 'open';
  if not found then
    return 'stale';
  end if;
  if not coalesce(p_chosen, '{}') <@ coalesce(q.options, '{}') then
    raise exception 'that was not one of the suggestions' using errcode = 'check_violation';
  end if;
  if p_skip_category and p_kind <> 'skipped' then
    raise exception 'only a skip can skip the category' using errcode = 'check_violation';
  end if;

  insert into public.responses
    (project_id, question_id, author_id, original_text, kind, chosen, idempotency_key)
    values (p_project, p_question, p_user, p_text, p_kind, nullif(p_chosen, '{}'), p_key);
  update public.questions x set status = p_kind where x.id = p_question;
  update public.discovery_sessions d
     set state = 'thinking', turn_started_at = now(), version = d.version + 1,
         skipped_topics = case when p_skip_category
           then d.skipped_topics || q.topic else d.skipped_topics end
   where d.id = s.id;
  update public.projects p set updated_at = now() where p.id = p_project;
  return 'ok';
end;
$$;

-- Second half: saves what was learned, then opens the next question or the review.
create function public.finish_turn(
  p_project uuid, p_user uuid, p_version int, p_items jsonb, p_next jsonb default null
) returns text
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.projects p where p.id = p_project and p.owner_id = p_user for update;
  if not found then
    return 'stale';
  end if;
  update public.discovery_sessions d
     set state = case when p_next is null then 'review' else 'in_progress' end,
         turn_started_at = null, version = d.version + 1
   where d.project_id = p_project and d.state = 'thinking' and d.version = p_version;
  if not found then
    return 'stale';
  end if;
  perform public.save_interview_items(p_project, p_items);
  if p_next is not null then
    perform public.ask_interview_question(p_project, p_next);
  end if;
  return 'ok';
end;
$$;

-- Pause, resume or finish. Coming back from the review needs a question to ask,
-- and p_items reopens the items that were skipped.
create function public.steer_interview(
  p_project uuid, p_user uuid, p_version int, p_action text,
  p_items jsonb default null, p_next jsonb default null
) returns text
language plpgsql set search_path = '' as $$
declare
  s public.discovery_sessions;
begin
  perform 1 from public.projects p where p.id = p_project and p.owner_id = p_user for update;
  if not found then
    return 'stale';
  end if;
  select * into s from public.discovery_sessions d
    where d.project_id = p_project and d.bank_version >= 2 and d.version = p_version for update;
  if not found then
    return 'stale';
  end if;

  if p_action = 'pause' and s.state = 'in_progress' then
    s.state := 'paused';
  elsif p_action = 'resume' and s.state = 'paused' then
    s.state := 'in_progress';
  elsif p_action = 'finish' and s.state in ('in_progress', 'paused') then
    update public.questions q set status = 'unanswered'
      where q.project_id = p_project and q.status = 'open';
    s.state := 'review';
  elsif p_action = 'resume' and s.state = 'review' and p_next is not null then
    perform public.save_interview_items(p_project, p_items);
    perform public.ask_interview_question(p_project, p_next);
    s.state := 'in_progress';
    s.skipped_topics := '{}';
  else
    return 'stale';
  end if;
  update public.discovery_sessions d
     set state = s.state, skipped_topics = s.skipped_topics, version = d.version + 1
   where d.id = s.id;
  update public.projects p set updated_at = now() where p.id = p_project;
  return 'ok';
end;
$$;

grant execute on function
  public.ask_interview_question(uuid, jsonb),
  public.save_interview_items(uuid, jsonb),
  public.start_interview(uuid, uuid, int, jsonb, jsonb),
  public.record_response(uuid, uuid, int, uuid, text, uuid, text, text[], boolean),
  public.finish_turn(uuid, uuid, int, jsonb, jsonb),
  public.steer_interview(uuid, uuid, int, text, jsonb, jsonb)
  to service_role;
