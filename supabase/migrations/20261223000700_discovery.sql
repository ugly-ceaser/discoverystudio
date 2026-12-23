-- Discovery: one question at a time. The server picks each question; these
-- tables make sure answers are never lost or changed and every session ends.

create table public.discovery_sessions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references public.projects (id) on delete cascade,
  state text not null default 'in_progress' check (state in ('in_progress', 'paused', 'review')),
  -- Goes up with every step, so a second open tab cannot act on old information.
  version int not null default 1,
  question_count int not null default 0,
  max_questions int not null default 30,
  bank_version int not null,
  skipped_topics text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sessions_end check (question_count between 0 and max_questions and max_questions <= 60)
);

create trigger discovery_sessions_updated before update on public.discovery_sessions
  for each row execute function private.set_updated_at();

-- Each question as the client saw it, so later changes to the bank alter nothing.
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.discovery_sessions (project_id) on delete cascade,
  sequence int not null,
  topic text not null,
  bank_key text not null,
  text text not null check (char_length(text) between 1 and 500),
  hint text check (char_length(hint) <= 500),
  options text[],
  status text not null default 'open' check (status in ('open', 'answered', 'skipped')),
  created_at timestamptz not null default now(),
  unique (project_id, sequence),
  unique (project_id, bank_key),
  -- Lets responses prove that their question is in the same project.
  unique (id, project_id)
);
create unique index questions_one_open on public.questions (project_id) where status = 'open';

-- The client's exact words. A correction is a new row that replaces an older one.
create table public.responses (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  question_id uuid not null,
  author_id uuid not null references auth.users (id) on delete cascade,
  original_text text not null check (char_length(trim(original_text)) between 1 and 10000),
  supersedes_id uuid unique references public.responses (id),
  idempotency_key uuid not null,
  created_at timestamptz not null default now(),
  unique (project_id, idempotency_key),
  foreign key (question_id, project_id) references public.questions (id, project_id) on delete cascade
);
create index responses_question on public.responses (question_id);
create index responses_author on public.responses (author_id);
-- One first answer for each question. Everything after it is a correction.
create unique index responses_one_first on public.responses (question_id) where supersedes_id is null;

create trigger responses_immutable before update on public.responses
  for each row execute function private.reject_change();

alter table public.discovery_sessions enable row level security;
alter table public.questions enable row level security;
alter table public.responses enable row level security;

create policy "people read their own sessions" on public.discovery_sessions for select to authenticated
  using (project_id in (select p.id from public.projects p where p.owner_id = (select auth.uid())));
create policy "people read their own questions" on public.questions for select to authenticated
  using (project_id in (select p.id from public.projects p where p.owner_id = (select auth.uid())));
create policy "people read their own responses" on public.responses for select to authenticated
  using (project_id in (select p.id from public.projects p where p.owner_id = (select auth.uid())));

grant select on public.discovery_sessions, public.questions, public.responses to authenticated;
grant select, insert, update on public.discovery_sessions, public.questions to service_role;
grant select, insert on public.responses to service_role;
-- advance_discovery and correct_answer check who owns the project.
grant update (updated_at) on public.projects to service_role;

-- Makes one move in a single transaction: records what the client did, then
-- opens the next question, or moves to review when there is none.
-- Returns 'ok', or 'stale' when the page the client used is out of date.
create function public.advance_discovery(
  p_project uuid,
  p_user uuid,
  p_version int,
  p_action text,
  p_question uuid default null,
  p_text text default null,
  p_key uuid default null,
  p_next jsonb default null,
  p_bank_version int default null
) returns text
language plpgsql set search_path = '' as $$
declare
  s public.discovery_sessions;
  v_topic text;
  v_state text;
  v_skipped text[];
begin
  if p_action not in ('start', 'answer', 'skip', 'skip_topic', 'pause', 'resume', 'finish') then
    raise exception 'unknown action %', p_action;
  end if;
  perform 1 from public.projects p
    where p.id = p_project and p.owner_id = p_user and p.steps_done = 3 for update;
  if not found then
    return 'stale';
  end if;

  if p_action = 'start' then
    if p_next is null then
      raise exception 'discovery needs a first question';
    end if;
    insert into public.discovery_sessions (project_id, bank_version)
      values (p_project, p_bank_version) on conflict (project_id) do nothing;
    if not found then
      return 'ok'; -- Started already, for example by a double click.
    end if;
  end if;

  select * into s from public.discovery_sessions d where d.project_id = p_project for update;
  if not found then
    return 'stale';
  end if;
  -- The same answer sent twice, because the first reply got lost.
  if p_key is not null and exists (
    select 1 from public.responses r where r.project_id = p_project and r.idempotency_key = p_key
  ) then
    return 'ok';
  end if;
  if p_action <> 'start' and s.version <> p_version then
    return 'stale';
  end if;
  if (p_action = 'resume') = (s.state = 'in_progress') then
    return 'stale';
  end if;

  v_state := 'in_progress';
  v_skipped := s.skipped_topics;

  if p_action in ('answer', 'skip', 'skip_topic') then
    update public.questions q
       set status = case when p_action = 'answer' then 'answered' else 'skipped' end
     where q.id = p_question and q.project_id = p_project and q.status = 'open'
     returning q.topic into v_topic;
    if not found then
      return 'stale';
    end if;
    if p_action = 'answer' then
      insert into public.responses (project_id, question_id, author_id, original_text, idempotency_key)
        values (p_project, p_question, p_user, p_text, p_key);
    elsif p_action = 'skip_topic' then
      v_skipped := v_skipped || v_topic;
    end if;
  elsif p_action = 'pause' then
    v_state := 'paused';
  elsif p_action = 'finish' then
    update public.questions q set status = 'skipped'
      where q.project_id = p_project and q.status = 'open';
    v_state := 'review';
  elsif p_action = 'resume' and s.state = 'review' then
    v_skipped := '{}'; -- They came back to answer more, so offer everything again.
  end if;

  if v_state = 'in_progress' then
    if p_next is not null then
      insert into public.questions (project_id, sequence, topic, bank_key, text, hint, options)
      values (
        p_project, s.question_count + 1, p_next ->> 'topic', p_next ->> 'key', p_next ->> 'text',
        p_next ->> 'hint',
        case when p_next ? 'options'
          then array(select jsonb_array_elements_text(p_next -> 'options')) end
      );
    elsif not exists (
      select 1 from public.questions q where q.project_id = p_project and q.status = 'open'
    ) then
      v_state := 'review';
    end if;
  end if;

  update public.discovery_sessions d
     set state = v_state,
         version = d.version + 1,
         skipped_topics = v_skipped,
         question_count = d.question_count + case when v_state = 'in_progress' and p_next is not null then 1 else 0 end
   where d.id = s.id;
  update public.projects p set updated_at = now() where p.id = p_project;
  return 'ok';
end;
$$;
grant execute on function
  public.advance_discovery(uuid, uuid, int, text, uuid, text, uuid, jsonb, int) to service_role;

-- Replaces an answer, or answers a question that was skipped. The old words stay.
-- p_replaces is the answer the client was looking at, or null when there was none.
create function public.correct_answer(
  p_project uuid, p_user uuid, p_question uuid, p_replaces uuid, p_text text, p_key uuid
) returns text
language plpgsql set search_path = '' as $$
declare
  v_latest uuid;
begin
  perform 1 from public.projects p where p.id = p_project and p.owner_id = p_user for update;
  if not found then
    return 'stale';
  end if;
  if exists (
    select 1 from public.responses r where r.project_id = p_project and r.idempotency_key = p_key
  ) then
    return 'ok';
  end if;
  perform 1 from public.questions q
    where q.id = p_question and q.project_id = p_project and q.status <> 'open';
  if not found then
    return 'stale';
  end if;

  select r.id into v_latest from public.responses r
   where r.question_id = p_question
     and not exists (select 1 from public.responses n where n.supersedes_id = r.id);
  if v_latest is distinct from p_replaces then
    return 'stale';
  end if;
  if (select count(*) from public.responses r where r.question_id = p_question) >= 50 then
    return 'limited';
  end if;

  insert into public.responses (project_id, question_id, author_id, original_text, supersedes_id, idempotency_key)
    values (p_project, p_question, p_user, p_text, v_latest, p_key);
  update public.questions q set status = 'answered' where q.id = p_question;
  update public.projects p set updated_at = now() where p.id = p_project;
  return 'ok';
end;
$$;
grant execute on function public.correct_answer(uuid, uuid, uuid, uuid, text, uuid) to service_role;
