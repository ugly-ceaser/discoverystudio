begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- Only this test's rows count towards the limits. Rolled back at the end.
delete from public.projects;
delete from public.discovery_starts;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com');

select ok(not has_table_privilege('anon', 'public.discovery_starts', 'select'), 'visitors cannot read starts');
select ok(not has_table_privilege('authenticated', 'public.discovery_starts', 'insert'), 'users cannot insert starts directly');
select ok(not has_column_privilege('authenticated', 'public.discovery_starts', 'ip_hash', 'select'), 'the connection hash is private');
select ok(not has_function_privilege('anon', 'public.record_discovery_start(text,text,text,text)', 'execute'), 'visitors cannot call the function');
select ok(not has_function_privilege('authenticated', 'public.record_discovery_start(text,text,text,text)', 'execute'), 'users cannot call the function');

set local role service_role;
select isnt(public.record_discovery_start('a@example.com', 'Idea A', 'ip1', 'v1'), null, 'the server can save a start');
select throws_ok($$select public.record_discovery_start('n@example.com', 'Idea', 'ip1', null)$$, '23514', null, 'nothing is saved without consent');
select throws_ok($$update public.discovery_starts set idea = 'changed'$$, '42501', null, 'the server cannot rewrite an idea');
select lives_ok($$update public.discovery_starts set confirmed_at = now(), user_id = '00000000-0000-0000-0000-00000000000a'$$, 'the server can confirm a start');
select public.record_discovery_start('a@example.com', 'Idea', 'ip1', 'v1') from generate_series(1, 2);
select is(public.record_discovery_start('a@example.com', 'Idea', 'ip2', 'v1'), null, 'a 4th request for one address is refused');
select public.record_discovery_start('c' || n || '@example.com', 'Idea', 'ip1', 'v1') from generate_series(1, 7) n;
select is(public.record_discovery_start('c8@example.com', 'Idea', 'ip1', 'v1'), null, 'an 11th request from one connection is refused');
select isnt(public.record_discovery_start('b@example.com', 'Idea B', 'ip2', 'v1'), null, 'other people are not affected');
reset role;

update public.discovery_starts set created_at = now() - interval '61 minutes';
select isnt(public.record_discovery_start('a@example.com', 'Later', 'ip1', 'v1'), null, 'limits clear after an hour');
insert into public.discovery_starts (email, idea, ip_hash)
  select 'd' || n || '@example.com', 'Idea', 'd' || n from generate_series(1, 299) n;
select is(public.record_discovery_start('e@example.com', 'Idea', 'ip9', 'v1'), null, 'the overall limit holds');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a"}';
select results_eq('select idea from public.discovery_starts', array['Idea A'], 'a person sees only their own confirmed start');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b"}';
select is_empty('select idea from public.discovery_starts', 'nobody sees another person''s start');
reset role;

select * from finish();
rollback;
