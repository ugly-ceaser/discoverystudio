-- The review: the client corrects what we understood, then approves it topic by
-- topic and as a whole. Only approve_topic can confirm a line.

alter table public.discovery_sessions
  drop constraint discovery_sessions_state_check,
  add constraint discovery_sessions_state_check
    check (state in ('in_progress', 'thinking', 'paused', 'review', 'approved')),
  -- When the answers were compared with each other. Done once.
  add column checked_at timestamptz;

-- Words written in the review belong to an item, not to a question.
alter table public.responses
  alter column question_id drop not null,
  add column item text check (char_length(item) between 1 and 100),
  add constraint responses_have_a_place check ((question_id is null) = (item is not null)),
  add constraint responses_project foreign key (project_id)
    references public.discovery_sessions (project_id) on delete cascade;

alter table public.findings
  -- ai: AI's reading. answer: an answer nobody read, word for word. client: written in the review.
  add column source text not null default 'ai' check (source in ('ai', 'answer', 'client')),
  -- The line this one corrects. The old one stays, marked outdated.
  add column replaces_id uuid references public.findings (id) on delete cascade,
  -- Who took the line out, if somebody did.
  add column removed_by uuid references auth.users (id),
  drop constraint findings_statement_check,
  add constraint findings_statement_check check (char_length(trim(statement)) >= 1
    and char_length(statement) <= case when source = 'ai' then 500 else 12000 end);
create index findings_replaces on public.findings (replaces_id);
create index findings_remover on public.findings (removed_by);
grant update (removed_by) on public.findings to service_role;

-- Every approval of the whole, with exactly what it covered. Never changed afterwards.
create table public.discovery_approvals (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.discovery_sessions (project_id) on delete cascade,
  version int not null,
  approved_by uuid not null references auth.users (id),
  approved_at timestamptz not null default now(),
  findings uuid[] not null check (cardinality(findings) > 0),
  -- What the client agreed to leave open: { unsure, unclear, notDiscussed }, as items.
  open_points jsonb not null,
  left_out text[] not null,
  unique (project_id, version)
);
create index discovery_approvals_approver on public.discovery_approvals (approved_by);
create trigger discovery_approvals_immutable before update on public.discovery_approvals
  for each row execute function private.reject_change();
alter table public.discovery_approvals enable row level security;
create policy "people read their own approvals" on public.discovery_approvals for select to authenticated
  using (project_id in (select p.id from public.projects p where p.owner_id = (select auth.uid())));
grant select on public.discovery_approvals to authenticated, service_role;

-- Any change to what is under review needs approval again. The new version number
-- also stops a page that shows the old content from approving it.
create function private.review_changed() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.discovery_sessions d set state = 'review', version = d.version + 1
   where d.project_id = new.project_id and d.state in ('review', 'approved');
  return null;
end;
$$;
create trigger responses_reopen_review after insert on public.responses
  for each row execute function private.review_changed();
create trigger findings_reopen_review after insert or update of outdated on public.findings
  for each row execute function private.review_changed();
create trigger skips_reopen_review after insert or update of status on public.category_skips
  for each row execute function private.review_changed();

-- Holds the project for one change to its review. False when there is none to change.
create function public.hold_review(p_project uuid, p_user uuid) returns boolean
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.projects p where p.id = p_project and p.owner_id = p_user for update;
  if not found then
    return false;
  end if;
  perform 1 from public.discovery_sessions d
    where d.project_id = p_project and d.bank_version >= 2 and d.state in ('review', 'approved')
    for update;
  return found;
end;
$$;

-- Unclear points that a later answer already cleared up.
create function public.close_settled_points(p_project uuid) returns void
language sql set search_path = '' as $$
  update public.findings f set outdated = true
    from public.session_items i
   where f.project_id = p_project and not f.outdated and f.classification = 'UNRESOLVED'
     and i.project_id = p_project and i.item = f.item and i.state in ('covered', 'not_applicable');
$$;

-- Answers that nobody has read become lines as they are, so the client can still approve them.
create function public.adopt_answers(p_project uuid, p_user uuid, p_responses uuid[]) returns text
language plpgsql set search_path = '' as $$
declare
  r record;
  v_finding uuid;
begin
  if not public.hold_review(p_project, p_user) then
    return 'stale';
  end if;
  for r in
    select x.id, x.original_text, x.chosen, q.item
      from public.responses x join public.questions q on q.id = x.question_id
     where x.project_id = p_project and x.id = any (p_responses) and x.kind = 'answered'
       and not exists (select 1 from public.responses n where n.supersedes_id = x.id)
       and not exists (
         select 1 from public.finding_evidence e join public.findings f on f.id = e.finding_id
         where e.response_id = x.id and not f.outdated
       )
     order by q.sequence
  loop
    insert into public.findings (project_id, item, classification, source, statement)
      values (p_project, r.item, 'INFERRED', 'answer',
        concat_ws(E'\n', array_to_string(r.chosen, '; '), r.original_text))
      returning id into v_finding;
    insert into public.finding_evidence (project_id, finding_id, response_id, kind, quote)
      select p_project, v_finding, r.id, 'chosen', c from unnest(r.chosen) c;
    if r.original_text is not null then
      insert into public.finding_evidence (project_id, finding_id, response_id, kind, quote, starts_at)
        values (p_project, v_finding, r.id, 'written', r.original_text, 1);
    end if;
  end loop;
  return 'ok';
end;
$$;

-- Saves the one comparison of all answers. p_items and p_learned are as in save_learned.
create function public.finish_check(p_project uuid, p_user uuid, p_items jsonb, p_learned jsonb)
returns text
language plpgsql set search_path = '' as $$
begin
  if not public.hold_review(p_project, p_user) then
    return 'stale';
  end if;
  update public.discovery_sessions d set checked_at = now()
   where d.project_id = p_project and d.checked_at is null;
  if found then
    perform public.close_settled_points(p_project);
    perform public.save_learned(p_project, null, p_items, p_learned);
  end if;
  return 'ok';
end;
$$;

-- An item is covered when a line says so and nothing about it is unclear.
create function public.settle_item(p_project uuid, p_item text) returns void
language sql set search_path = '' as $$
  insert into public.session_items (project_id, item, state)
    select p_project, p_item, case
      when bool_or(f.classification <> 'UNRESOLVED') and not bool_or(f.classification = 'UNRESOLVED')
        then 'covered' else 'unresolved' end
      from public.findings f
     where f.project_id = p_project and f.item = p_item and not f.outdated
  on conflict (project_id, item) do update set state = excluded.state;
$$;

-- Takes a line or an unclear point out, and works out what is left for its item.
create function public.retire_line(p_project uuid, p_user uuid, p_finding uuid) returns text
language plpgsql set search_path = '' as $$
declare
  f public.findings;
  v_items text[];
begin
  if not public.hold_review(p_project, p_user) then
    return 'stale';
  end if;
  perform public.close_settled_points(p_project);
  update public.findings x set outdated = true, removed_by = p_user
   where x.id = p_finding and x.project_id = p_project and not x.outdated
   returning * into f;
  if not found then
    return 'stale';
  end if;
  v_items := array[f.item];
  -- An unclear point that rested on the same words goes with the line.
  if f.classification <> 'UNRESOLVED' then
    with gone as (
      update public.findings x set outdated = true, removed_by = p_user
       where x.project_id = p_project and not x.outdated and x.classification = 'UNRESOLVED'
         and exists (
           select 1 from public.finding_evidence a join public.finding_evidence b
             on b.response_id = a.response_id and b.quote = a.quote
           where a.finding_id = x.id and b.finding_id = f.id
         )
      returning x.item
    )
    select v_items || coalesce(array_agg(gone.item), '{}') into v_items from gone;
  end if;
  -- "Not sure" and "doesn't apply" are the client's own words about an item, so they stay.
  perform public.settle_item(p_project, i) from (select distinct unnest(v_items) i) t
   where not exists (
     select 1 from public.session_items s where s.project_id = p_project and s.item = t.i
       and s.state in ('unsure', 'not_applicable', 'skipped')
   );
  return 'ok';
end;
$$;

-- The client's own words in the review: a correction of one line, the answer to an
-- unclear point, or something new about an item. The words are the line and its evidence.
create function public.write_line(
  p_project uuid, p_user uuid, p_key uuid, p_item text, p_text text, p_finding uuid default null
) returns text
language plpgsql set search_path = '' as $$
declare
  f public.findings;
  v_response uuid;
  v_new uuid;
begin
  if not public.hold_review(p_project, p_user) then
    return 'stale';
  end if;
  -- The same words sent twice, because the first reply got lost.
  if exists (
    select 1 from public.responses r where r.project_id = p_project and r.idempotency_key = p_key
  ) then
    return 'ok';
  end if;
  if (select count(*) from public.responses r
       where r.project_id = p_project and r.question_id is null) >= 300 then
    return 'limited';
  end if;
  if p_finding is not null then
    select * into f from public.findings x
      where x.id = p_finding and x.project_id = p_project and x.item = p_item and not x.outdated;
    if not found then
      return 'stale';
    end if;
  end if;

  insert into public.responses (project_id, item, author_id, original_text, idempotency_key)
    values (p_project, p_item, p_user, p_text, p_key) returning id into v_response;
  insert into public.findings (project_id, item, classification, source, statement, version, replaces_id)
    values (p_project, p_item, 'INFERRED', 'client', p_text, coalesce(f.version, 0) + 1, f.id)
    returning id into v_new;
  insert into public.finding_evidence (project_id, finding_id, response_id, kind, quote, starts_at)
    values (p_project, v_new, v_response, 'written', p_text, 1);
  if f.id is not null then
    perform public.retire_line(p_project, p_user, f.id);
  else
    -- Their own words about the item as a whole answer whatever was unclear about it.
    update public.findings x set outdated = true, removed_by = p_user
     where x.project_id = p_project and x.item = p_item and not x.outdated
       and x.classification = 'UNRESOLVED';
  end if;
  perform public.settle_item(p_project, p_item);
  update public.projects p set updated_at = now() where p.id = p_project;
  return 'ok';
end;
$$;

-- The only way to confirm a line. It runs with the owner's rights because the server
-- itself may not. p_findings is every line the client saw in the topic: if anything
-- differs, nothing is confirmed.
create function public.approve_topic(
  p_project uuid, p_user uuid, p_category text, p_findings uuid[]
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_now uuid[];
begin
  if not public.hold_review(p_project, p_user) then
    return 'stale';
  end if;
  select array_agg(f.id order by f.id) into v_now from public.findings f
   where f.project_id = p_project and not f.outdated and f.classification <> 'UNRESOLVED'
     and split_part(f.item, '.', 1) = p_category;
  if v_now is distinct from (select array_agg(distinct x order by x) from unnest(p_findings) x)
    or v_now is null then
    return 'stale';
  end if;
  update public.findings f
     set classification = 'CLIENT_CONFIRMED', approved_by = p_user, approved_at = now(),
         approved_version = f.version
   where f.id = any (v_now) and f.classification = 'INFERRED';
  update public.projects p set updated_at = now() where p.id = p_project;
  return 'ok';
end;
$$;

-- The client's approval of the whole. Every line must be confirmed already, and
-- p_version proves that the page showed the latest content.
create function public.approve_discovery(
  p_project uuid, p_user uuid, p_version int, p_open_points jsonb
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_lines uuid[];
begin
  if not public.hold_review(p_project, p_user) or exists (
    select 1 from public.findings f
     where f.project_id = p_project and not f.outdated and f.classification = 'INFERRED'
  ) then
    return 'stale';
  end if;
  select array_agg(f.id order by f.created_at, f.id) into v_lines from public.findings f
   where f.project_id = p_project and not f.outdated and f.classification = 'CLIENT_CONFIRMED';
  if v_lines is null then
    return 'stale';
  end if;
  update public.discovery_sessions d set state = 'approved', version = d.version + 1
   where d.project_id = p_project and d.state = 'review' and d.version = p_version;
  if not found then
    return 'stale';
  end if;
  insert into public.discovery_approvals
    (project_id, version, approved_by, findings, open_points, left_out)
    select p_project,
           (select count(*) + 1 from public.discovery_approvals a where a.project_id = p_project),
           p_user, v_lines, p_open_points,
           array(select s.category from public.category_skips s
                  where s.project_id = p_project and s.status = 'active' order by s.category);
  update public.projects p set updated_at = now() where p.id = p_project;
  return 'ok';
end;
$$;

grant execute on function
  public.hold_review(uuid, uuid),
  public.close_settled_points(uuid),
  public.settle_item(uuid, text),
  public.adopt_answers(uuid, uuid, uuid[]),
  public.finish_check(uuid, uuid, jsonb, jsonb),
  public.retire_line(uuid, uuid, uuid),
  public.write_line(uuid, uuid, uuid, text, text, uuid),
  public.approve_topic(uuid, uuid, text, uuid[]),
  public.approve_discovery(uuid, uuid, int, jsonb)
  to service_role;
