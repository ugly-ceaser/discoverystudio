-- =============================================================================
-- Foundation: closed by default.
--
-- Supabase normally grants new tables and functions to anon and authenticated.
-- Discovery Studio turns that off, so a table that forgets its policies is unreachable
-- instead of public. Each later migration grants exactly what it needs.
-- =============================================================================

alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from anon, authenticated;
-- PUBLIC holds execute through the global default, which only a global revoke removes.
alter default privileges for role postgres
  revoke execute on functions from public;

-- Helpers that must never be reachable through the API.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create function private.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- For tables whose rows are a permanent record, such as client responses.
create function private.reject_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception '% rows cannot be changed or removed', tg_table_name
    using errcode = 'restrict_violation';
end;
$$;

-- Used by /api/health to prove the API and the database both answer.
create function public.app_health() returns text
language sql stable set search_path = '' as $$ select 'ok'::text $$;
grant execute on function public.app_health() to anon, authenticated;
