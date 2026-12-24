begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@example.com');
insert into public.discovery_starts (id, email, idea, ip_hash) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.com', 'Idea A', 'ip1');
insert into public.projects (id, owner_id, start_id, name, type, steps_done) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'A', 'website', 3);

select ok(not has_table_privilege('authenticated', 'public.project_summaries', 'select, insert, update, delete'), 'clients cannot reach summaries directly');
select ok(not has_table_privilege('anon', 'public.project_summaries', 'select, insert, update, delete'), 'nor can visitors');
select ok((select relrowsecurity from pg_class where oid = 'public.project_summaries'::regclass), 'row level security is on');

set local role service_role;
select lives_ok($$insert into public.project_summaries (project_id, basis, content) values ('00000000-0000-0000-0000-0000000000a2', 'x', '{}')$$, 'the server saves one');
reset role;
delete from public.projects where id = '00000000-0000-0000-0000-0000000000a2';
select is((select count(*)::int from public.project_summaries where project_id = '00000000-0000-0000-0000-0000000000a2'), 0, 'it goes when the project goes');
select * from finish();
rollback;
