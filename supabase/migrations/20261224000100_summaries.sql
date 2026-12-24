-- A short description of the product for the project page, written by AI from what we
-- understood. It is only something to read. Nothing in it is ever a requirement, and it
-- is replaced whenever the project says something else.
create table public.project_summaries (
  project_id uuid primary key references public.projects (id) on delete cascade,
  -- Fingerprint of everything it was written from.
  basis text not null,
  content jsonb not null,
  written_at timestamptz not null default now()
);
alter table public.project_summaries enable row level security;
-- The server reads it, after checking who owns the project.
revoke all on public.project_summaries from anon, authenticated;
grant select, insert, update on public.project_summaries to service_role;
