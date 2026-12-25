begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

create function pg_temp.price() returns int language sql as $$ select usd_cents from public.prices order by id desc limit 1 $$;
create function pg_temp.change(p_from int, p_to int, reason text default 'Costs went up') returns text language sql as $$
  select public.admin_set_price('00000000-0000-0000-0000-0000000000ad', 'admin@price-test.example', p_from, p_to, reason)
$$;
grant execute on all functions in schema pg_temp to service_role;

select is((select usd_cents from public.prices order by id limit 1), 800, 'it starts at 8 dollars');
select is((select count(*)::int from unnest(array['anon', 'authenticated']) r where has_table_privilege(r, 'public.prices', 'select, insert, update, delete')
  or has_function_privilege(r, 'public.admin_set_price(uuid,text,int,int,text)', 'execute')), 0, 'people cannot reach the price');
select ok(not has_table_privilege('service_role', 'public.prices', 'insert, update, delete'), 'the server cannot change it without a record');

set local role service_role;
select is(pg_temp.change(pg_temp.price(), 950), 'ok', 'an admin changes it');
select is(pg_temp.price(), 950, 'and it counts at once');
select is((select detail ->> 'to' || ' ' || reason from public.admin_actions where admin_email = 'admin@price-test.example'), '950 Costs went up', 'the log says what and why');
select is(pg_temp.change(951, 700), 'stale', 'an old page cannot change it');
select is(pg_temp.change(950, 950), 'same', 'the same price is no change');
select throws_ok('select pg_temp.change(950, 99)', '23514', null, 'nothing under 1 dollar');
select throws_ok('select pg_temp.change(950, 10001)', '23514', null, 'or over 100');
select throws_ok('select pg_temp.change(950, 700, '' '')', '23514', null, 'a reason is needed');
select is((select count(*)::int from public.admin_actions where admin_email = 'admin@price-test.example'), 1, 'and none of those left a record');
reset role;
select throws_ok('update public.prices set usd_cents = 100', '23001', null, 'an old price cannot be changed');
select throws_ok('delete from public.prices', '23001', null, 'or removed');

select * from finish();
rollback;
