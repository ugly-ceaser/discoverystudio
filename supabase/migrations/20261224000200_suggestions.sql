-- What we suggest for the parts of the PRD a client cannot be expected to know. AI
-- drafts them from approved lines. Only the client's own decision lets one into the PRD.
create table public.suggestions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.discovery_sessions (project_id) on delete cascade,
  -- The section of the PRD it belongs to.
  section text not null check (char_length(section) between 1 and 40),
  title text not null check (char_length(trim(title)) between 1 and 120),
  -- As it would stand in the PRD.
  statement text not null check (char_length(trim(statement)) between 1 and 1000),
  -- What it means for the client, in everyday words.
  means text not null check (char_length(trim(means)) between 1 and 500),
  -- The approved lines it follows from.
  based_on uuid[] not null check (cardinality(based_on) > 0),
  position int not null,
  status text not null default 'waiting' check (status in ('waiting', 'accepted', 'refused')),
  -- The client's wording, when they accepted it with a change.
  own_words text check (char_length(trim(own_words)) between 1 and 1000),
  decided_by uuid references auth.users (id),
  decided_at timestamptz,
  -- A line it followed from has changed since.
  outdated boolean not null default false,
  created_at timestamptz not null default now(),
  constraint decided_by_someone check (
    (status = 'waiting') = (decided_by is null) and (decided_by is null) = (decided_at is null)
  ),
  constraint own_words_are_accepted check (own_words is null or status = 'accepted')
);
create index suggestions_project on public.suggestions (project_id);
create index suggestions_decider on public.suggestions (decided_by);
alter table public.suggestions enable row level security;
create policy "people read their own suggestions" on public.suggestions for select to authenticated
  using (project_id in (select p.id from public.projects p where p.owner_id = (select auth.uid())));
revoke all on public.suggestions from anon, authenticated, service_role;
grant select on public.suggestions to authenticated, service_role;

-- Which approval each group of suggestions was last written for, so it happens once.
create table public.suggestion_runs (
  project_id uuid not null references public.discovery_sessions (project_id) on delete cascade,
  approval_id uuid not null references public.discovery_approvals (id) on delete cascade,
  part text not null check (char_length(part) between 1 and 40),
  created_at timestamptz not null default now(),
  primary key (approval_id, part)
);
create index suggestion_runs_project on public.suggestion_runs (project_id);
alter table public.suggestion_runs enable row level security;
revoke all on public.suggestion_runs from anon, authenticated, service_role;
grant select on public.suggestion_runs to service_role;

-- A suggestion does not outlive the lines it followed from.
create function private.outdate_suggestions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.suggestions s set outdated = true
   where s.project_id = new.project_id and not s.outdated and new.id = any (s.based_on);
  return null;
end;
$$;
create trigger findings_outdate_suggestions after update of outdated on public.findings
  for each row when (new.outdated and not old.outdated) execute function private.outdate_suggestions();

-- Saves one group, always as waiting. Each must follow from lines of this approval.
create function public.save_suggestions(
  p_project uuid, p_user uuid, p_approval uuid, p_part text, p_items jsonb
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_approval public.discovery_approvals;
begin
  if not public.hold_review(p_project, p_user) or not exists (
    select 1 from public.discovery_sessions d where d.project_id = p_project and d.state = 'approved'
  ) then
    return 'stale';
  end if;
  select * into v_approval from public.discovery_approvals a
    where a.project_id = p_project order by a.version desc limit 1;
  if v_approval.id is distinct from p_approval then
    return 'stale';
  end if;
  insert into public.suggestion_runs (project_id, approval_id, part)
    values (p_project, p_approval, p_part) on conflict do nothing;
  -- Another page saved this group first.
  if not found then
    return 'ok';
  end if;
  insert into public.suggestions (project_id, section, title, statement, means, based_on, position)
    select p_project, i ->> 'section', i ->> 'title', i ->> 'statement', i ->> 'means',
           array(select x::uuid from jsonb_array_elements_text(i -> 'based_on') x), n::int
      from jsonb_array_elements(p_items) with ordinality t (i, n);
  if exists (
    select 1 from public.suggestions s
     where s.project_id = p_project and not s.outdated and s.status = 'waiting'
       and not s.based_on <@ v_approval.findings
  ) then
    raise exception 'a suggestion must follow from approved lines' using errcode = 'check_violation';
  end if;
  return 'ok';
end;
$$;

-- The only way to decide. p_words is the client's own wording for one suggestion.
create function public.decide_suggestions(
  p_project uuid, p_user uuid, p_suggestions uuid[], p_decision text, p_words text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_wanted int := (select count(distinct x) from unnest(p_suggestions) x);
begin
  if p_decision not in ('accepted', 'refused') or v_wanted = 0
    or (p_words is not null and (v_wanted <> 1 or p_decision <> 'accepted')) then
    raise exception 'not a decision' using errcode = 'check_violation';
  end if;
  if not public.hold_review(p_project, p_user) then
    return 'stale';
  end if;
  -- All of them or none: the client decided about exactly what the page showed.
  if (select count(*) from public.suggestions s
       where s.project_id = p_project and not s.outdated and s.id = any (p_suggestions)) <> v_wanted then
    return 'stale';
  end if;
  update public.suggestions s
     set status = p_decision, own_words = p_words, decided_by = p_user, decided_at = now()
   where s.id = any (p_suggestions);
  update public.projects p set updated_at = now() where p.id = p_project;
  return 'ok';
end;
$$;

-- As before, and now with suggestions: the PRD holds every accepted one, word for word,
-- marked as suggested, and no other.
create or replace function public.approve_document(
  p_project uuid, p_user uuid, p_approval uuid, p_content jsonb
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_approval public.discovery_approvals;
  v_last public.documents;
begin
  if not public.hold_review(p_project, p_user) or not exists (
    select 1 from public.discovery_sessions d where d.project_id = p_project and d.state = 'approved'
  ) then
    return 'stale';
  end if;
  select * into v_approval from public.discovery_approvals a
    where a.project_id = p_project order by a.version desc limit 1;
  if v_approval.id is distinct from p_approval then
    return 'stale';
  end if;
  if (select coalesce(jsonb_agg(jsonb_build_array(l ->> 'id', l ->> 'text') order by l ->> 'id'), '[]')
        from jsonb_path_query(p_content, 'strict $.topics[*].lines[*]') l
       where not coalesce((l ->> 'suggested')::boolean, false))
    <> (select coalesce(jsonb_agg(jsonb_build_array(f.id::text, f.statement) order by f.id::text), '[]')
          from public.findings f where f.id = any (v_approval.findings))
  then
    raise exception 'the document differs from what the client approved' using errcode = 'check_violation';
  end if;
  if (select coalesce(jsonb_agg(jsonb_build_array(l ->> 'id', l ->> 'text') order by l ->> 'id'), '[]')
        from jsonb_path_query(p_content, 'strict $.topics[*].lines[*]') l
       where coalesce((l ->> 'suggested')::boolean, false))
    <> (select coalesce(jsonb_agg(jsonb_build_array(s.id::text, coalesce(s.own_words, s.statement)) order by s.id::text), '[]')
          from public.suggestions s
         where s.project_id = p_project and s.status = 'accepted' and not s.outdated)
  then
    raise exception 'the document differs from the suggestions the client accepted' using errcode = 'check_violation';
  end if;
  select * into v_last from public.documents d
    where d.project_id = p_project order by d.version desc limit 1;
  -- The same approval sent twice.
  if v_last.approval_id = p_approval and v_last.content = p_content then
    return 'ok';
  end if;
  insert into public.documents (project_id, version, approval_id, content, approved_by)
    values (p_project, coalesce(v_last.version, 0) + 1, p_approval, p_content, p_user);
  update public.projects p set updated_at = now() where p.id = p_project;
  return 'ok';
end;
$$;

revoke execute on function
  public.save_suggestions(uuid, uuid, uuid, text, jsonb),
  public.decide_suggestions(uuid, uuid, uuid[], text, text)
  from public, anon, authenticated;
grant execute on function
  public.save_suggestions(uuid, uuid, uuid, text, jsonb),
  public.decide_suggestions(uuid, uuid, uuid[], text, text)
  to service_role;
