-- Run: npm run db:test
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- A table and function created the way a careless later migration might.
create table public.probe (id int primary key, note text, updated_at timestamptz default 'epoch');
create function public.probe_fn() returns int language sql as 'select 1';

select ok(not has_table_privilege('anon', 'public.probe', 'select'), 'anon cannot read a new table');
select ok(not has_table_privilege('authenticated', 'public.probe', 'select'), 'users cannot read a new table');
select ok(not has_table_privilege('authenticated', 'public.probe', 'insert'), 'users cannot write a new table');
select ok(not has_table_privilege('service_role', 'public.probe', 'select'), 'the server cannot read a new table until granted');
select ok(not has_function_privilege('anon', 'public.probe_fn()', 'execute'), 'anon cannot call a new function');
select ok(not has_function_privilege('authenticated', 'public.probe_fn()', 'execute'), 'users cannot call a new function');
select ok(not has_schema_privilege('authenticated', 'private', 'usage'), 'the private schema is closed');

create trigger probe_updated before update on public.probe
  for each row execute function private.set_updated_at();
insert into public.probe (id, note) values (1, 'a');
update public.probe set note = 'b' where id = 1;
select is((select updated_at from public.probe where id = 1), now(), 'set_updated_at stamps the row');

create trigger probe_locked before update or delete on public.probe
  for each row execute function private.reject_change();
select throws_ok('update public.probe set note = ''c''', '23001', null, 'locked rows reject updates');
select throws_ok('delete from public.probe', '23001', null, 'locked rows reject deletes');

set local role anon;
select is(public.app_health(), 'ok', 'anon can run the health check');
reset role;

select * from finish();
rollback;
