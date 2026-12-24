-- Replaces a response in the interview, or fills in one that was missing. The old
-- one stays. p_replaces is the response the client was looking at, or null.
create function public.revise_response(
  p_project uuid, p_user uuid, p_question uuid, p_kind text, p_key uuid, p_items jsonb,
  p_replaces uuid default null, p_text text default null, p_chosen text[] default null
) returns text
language plpgsql set search_path = '' as $$
declare
  q public.questions;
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
  select * into q from public.questions x
    where x.id = p_question and x.project_id = p_project and x.status <> 'open' and x.item is not null;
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
  if not coalesce(p_chosen, '{}') <@ coalesce(q.options, '{}') then
    raise exception 'that was not one of the suggestions' using errcode = 'check_violation';
  end if;

  insert into public.responses
    (project_id, question_id, author_id, original_text, kind, chosen, supersedes_id, idempotency_key)
    values (p_project, p_question, p_user, p_text, p_kind, nullif(p_chosen, '{}'), v_latest, p_key);
  update public.questions x set status = p_kind where x.id = p_question;
  perform public.save_interview_items(p_project, p_items);
  update public.projects p set updated_at = now() where p.id = p_project;
  return 'ok';
end;
$$;
grant execute on function
  public.revise_response(uuid, uuid, uuid, text, uuid, jsonb, uuid, text, text[]) to service_role;
