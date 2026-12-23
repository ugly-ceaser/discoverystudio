-- Hosted projects do not give service_role access to new tables, but the local
-- database does. Remove that default so both behave alike, then grant exactly
-- what the server uses. Later migrations must do the same for their tables.
alter default privileges for role postgres in schema public
  revoke all on tables from service_role;
alter default privileges for role postgres in schema public
  revoke all on sequences from service_role;
alter default privileges for role postgres in schema public
  revoke execute on functions from service_role;

revoke all on public.discovery_starts, public.enquiries from service_role;

grant select, insert on public.discovery_starts, public.enquiries to service_role;
-- The server records progress but cannot rewrite what a person typed.
grant update (sent_at, confirmed_at, user_id) on public.discovery_starts to service_role;
grant update (sent_at) on public.enquiries to service_role;
