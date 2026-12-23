begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

delete from public.sign_in_requests;
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com');
insert into public.discovery_starts (id, email, idea, ip_hash) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.com', 'Idea A', 'ip1'),
  ('00000000-0000-0000-0000-0000000000b1', 'b@example.com', 'Idea B', 'ip2');

select ok(not has_table_privilege('anon', 'public.projects', 'select'), 'visitors cannot read projects');
select ok(not has_table_privilege('authenticated', 'public.projects', 'insert'), 'people cannot create projects directly');
select ok(not has_table_privilege('authenticated', 'public.projects', 'delete'), 'people cannot delete projects');
select ok(not has_column_privilege('authenticated', 'public.projects', 'owner_id', 'update'), 'nobody can give a project away');
select ok(not has_function_privilege('authenticated', 'public.open_start(uuid,uuid,text)', 'execute'), 'people cannot claim starts directly');
select ok(not has_function_privilege('anon', 'public.allow_sign_in_email(text,text)', 'execute'), 'visitors cannot use up the sign-in limit');
select ok(not has_table_privilege('authenticated', 'public.sign_in_requests', 'select'), 'people cannot read sign-in requests');

set local role service_role;
select isnt(public.open_start('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'a@example.com'), null, 'opening a link creates the project');
select is(
  public.open_start('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  (select id from public.projects where start_id = '00000000-0000-0000-0000-0000000000a1'),
  'opening it again returns the same project');
select is(public.open_start('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000b', 'b@example.com'), null, 'nobody can open another person''s start');
select isnt(public.open_start('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000b', 'b@example.com'), null, 'another person gets their own project');

select is((select count(*)::int from generate_series(1, 5) where public.allow_sign_in_email('a@example.com', 'ip1')), 5, '5 sign-in emails are allowed');
select ok(not public.allow_sign_in_email('a@example.com', 'ip2'), 'a 6th for one address is refused');
select ok(public.allow_sign_in_email('b@example.com', 'ip2'), 'other people are not affected');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a"}';
select is((select count(*)::int from public.projects), 1, 'a person sees only their own project');
select throws_ok('update public.projects set steps_done = 1', '23514', null, 'a step needs its answer');
select lives_ok($$update public.projects set name = 'Shop', steps_done = 1$$, 'a person can save a step');
select throws_ok($$update public.projects set type = 'boat'$$, '23514', null, 'unknown types are refused');
select throws_ok($$update public.projects set start_id = gen_random_uuid()$$, '42501', null, 'the original idea cannot be swapped');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b"}';
update public.projects set name = 'Taken over';
reset role;
select is((select name from public.projects where owner_id = '00000000-0000-0000-0000-00000000000a'), 'Shop', 'nobody can change another person''s project');

delete from auth.users where id = '00000000-0000-0000-0000-00000000000b';
select is((select count(*)::int from public.projects where owner_id = '00000000-0000-0000-0000-00000000000b'), 0, 'deleting an account removes its projects');

select * from finish();
rollback;
