begin;
create extension if not exists pgtap with schema extensions;
select plan(13);
delete from public.ai_calls;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@example.com');
insert into public.discovery_starts (id, email, idea, ip_hash) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.com', 'Idea A', 'ip1');
insert into public.projects (id, owner_id, start_id, name, type, steps_done) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'A', 'website', 3);

create function pg_temp.reserve(tokens int) returns uuid language sql as $$
  select public.reserve_ai_call('00000000-0000-0000-0000-0000000000a2', 'test', 'model', 1, tokens, 100)
$$;
grant execute on function pg_temp.reserve(int) to service_role;

select ok(not has_table_privilege('anon', 'public.ai_calls', 'select, insert, update, delete'), 'visitors cannot touch AI calls');
select ok(not has_table_privilege('authenticated', 'public.ai_calls', 'select, insert, update, delete'), 'clients cannot touch AI calls');
select ok(not has_function_privilege('authenticated', 'public.reserve_ai_call(uuid,text,text,int,int,int,jsonb)', 'execute'), 'clients cannot reserve AI calls');
select ok(not has_table_privilege('service_role', 'public.ai_calls', 'delete'), 'the server cannot delete the record');
select ok(not has_column_privilege('service_role', 'public.ai_calls', 'reserved_tokens', 'update'), 'or change what was reserved');

set local role service_role;
select isnt(pg_temp.reserve(60), null, 'a call within budget is allowed');
select is(pg_temp.reserve(41), null, 'an unfinished call counts in full');
select is((select count(*)::int from public.ai_calls), 1, 'a refused call leaves no record');
update public.ai_calls set outcome = 'ok', input_tokens = 10, output_tokens = 5;
select is(pg_temp.reserve(86), null, 'one token over budget is refused');
select isnt(pg_temp.reserve(85), null, 'real use replaces the reservation, down to the last token');
select throws_ok($$select public.reserve_ai_call('00000000-0000-0000-0000-0000000000ff', 'test', 'model', 1, 1, 100)$$, 'P0001', 'unknown project', 'the project must exist');
select throws_ok($$select pg_temp.reserve(-5)$$, '23514', null, 'a reservation must be positive');
reset role;

delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select is((select count(*)::int from public.ai_calls), 0, 'deleting an account removes its AI calls');

select * from finish();
rollback;
