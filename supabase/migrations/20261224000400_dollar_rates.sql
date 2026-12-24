-- The last good dollar rate from each source, so that a page view does not ask for it
-- and a source that is down for a while does not stop payments.
create table public.dollar_rates (
  source text primary key,
  -- Naira for one dollar.
  naira numeric not null check (naira > 0),
  fetched_at timestamptz not null
);
alter table public.dollar_rates enable row level security;
revoke all on public.dollar_rates from anon, authenticated, service_role;
grant select, insert, update on public.dollar_rates to service_role;
