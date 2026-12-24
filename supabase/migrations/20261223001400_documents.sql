-- The assembled PRD, exactly as the client approved it. This is the second of their
-- two approvals. A later change makes a new version, and this one stays as it is.
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.discovery_sessions (project_id) on delete cascade,
  version int not null,
  -- The approval of what we understood that it was built from.
  approval_id uuid not null references public.discovery_approvals (id) on delete cascade,
  content jsonb not null,
  approved_by uuid not null references auth.users (id),
  approved_at timestamptz not null default now(),
  unique (project_id, version)
);
create index documents_approval on public.documents (approval_id);
create index documents_approver on public.documents (approved_by);
create trigger documents_immutable before update on public.documents
  for each row execute function private.reject_change();
alter table public.documents enable row level security;
create policy "people read their own documents" on public.documents for select to authenticated
  using (project_id in (select p.id from public.projects p where p.owner_id = (select auth.uid())));
grant select on public.documents to authenticated, service_role;

-- The only way to save a document. It runs with the owner's rights because the server
-- itself may not write one. Every approved line must be in it once, word for word.
-- Nothing else may be presented as one.
create function public.approve_document(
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
        from jsonb_path_query(p_content, 'strict $.topics[*].lines[*]') l)
    <> (select coalesce(jsonb_agg(jsonb_build_array(f.id::text, f.statement) order by f.id::text), '[]')
          from public.findings f where f.id = any (v_approval.findings))
  then
    raise exception 'the document differs from what the client approved' using errcode = 'check_violation';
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
grant execute on function public.approve_document(uuid, uuid, uuid, jsonb) to service_role;
