-- Discovery in four parts, with at most 20 questions. Sessions that began before keep
-- the limits, questions and rules they started with.

alter table public.questions
  -- What the client told us that this question comes from:
  -- { kind: name | company | idea | written | chosen, response, quote }.
  add column basis jsonb;
alter table public.discovery_sessions
  -- False once the client chose to answer more, so that the clock no longer ends it.
  add column paced boolean not null default true;

-- Whether the client really said the words that a question is based on.
create function private.basis_is_real(p_project uuid, p_basis jsonb) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(char_length(trim(p_basis ->> 'quote')) > 0 and case p_basis ->> 'kind'
    when 'name' then (select p.name = p_basis ->> 'quote' from public.projects p where p.id = p_project)
    when 'company' then (select p.company = p_basis ->> 'quote' from public.projects p where p.id = p_project)
    when 'idea' then (
      select strpos(s.idea, p_basis ->> 'quote') > 0 from public.projects p
        join public.discovery_starts s on s.id = p.start_id where p.id = p_project)
    when 'written' then exists (
      select 1 from public.responses r where r.project_id = p_project
        and r.id = (p_basis ->> 'response')::uuid and strpos(r.original_text, p_basis ->> 'quote') > 0)
    when 'chosen' then exists (
      select 1 from public.responses r where r.project_id = p_project
        and r.id = (p_basis ->> 'response')::uuid and p_basis ->> 'quote' = any (r.chosen))
  end, false)
$$;

create function private.check_four_parts() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.bank_version >= 4 and (
    (new.limits ->> 'total')::int is distinct from 20
    or new.max_questions <> 20
    or (new.limits ->> 'category')::int is distinct from 0
    or new.limits -> 'categories' is distinct from '{"definition": 4, "scope": 5, "functions": 8, "done": 3}'::jsonb
    or (new.limits ->> 'clarifications')::int is distinct from 2
  ) then
    raise exception 'an interview starts with the agreed limits' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
-- Only an admin can add questions later, through admin_reopen.
create trigger sessions_four_parts before insert on public.discovery_sessions
  for each row execute function private.check_four_parts();

-- As before, and now with the reason for each question and a limit on follow-ups in a row.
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
  if s.bank_version >= 4 then
    if split_part(v_item, '.', 1) <> v_category then
      raise exception 'that item is in another part' using errcode = 'check_violation';
    end if;
    if (select count(*) = 3 and bool_and(l.item = v_item) from (
      select q.item from public.questions q where q.project_id = p_project
       order by q.sequence desc limit 3) l) then
      raise exception 'no more follow-ups in a row on this' using errcode = 'check_violation';
    end if;
    if not private.basis_is_real(p_project, p_next -> 'basis') then
      raise exception 'a question must come from what the client said' using errcode = 'check_violation';
    end if;
  end if;
  insert into public.questions
    (project_id, sequence, topic, item, text, why, options, option_details, multiple, source,
     is_clarification, basis)
  values (
    p_project, s.question_count + 1, v_category, v_item, p_next ->> 'text', p_next ->> 'why',
    array(select jsonb_array_elements_text(p_next -> 'suggestions')),
    case when p_next ? 'details' then array(select jsonb_array_elements_text(p_next -> 'details')) end,
    coalesce((p_next ->> 'multiple')::boolean, true),
    coalesce(p_next ->> 'source', 'prepared'), v_again, p_next -> 'basis'
  );
  -- The table refuses a count above max_questions.
  update public.discovery_sessions d set question_count = d.question_count + 1 where d.id = s.id;
end;
$$;

-- Coming back from the review is the client's own choice to go on.
create function private.stop_the_clock() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.paced := false;
  return new;
end;
$$;
create trigger sessions_go_on before update of state on public.discovery_sessions
  for each row when (old.state = 'review' and new.state = 'in_progress')
  execute function private.stop_the_clock();

grant usage on schema private to service_role;
grant execute on function private.basis_is_real(uuid, jsonb) to service_role;
