begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@access-test.example'),
  ('00000000-0000-0000-0000-00000000000b', 'b@access-test.example');
insert into public.discovery_starts (id, email, idea, ip_hash) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@access-test.example', 'Secret sauce', 'ip');
insert into public.projects (id, owner_id, start_id, name, type, company, steps_done) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'A', 'website', 'Acme', 3);

create function pg_temp.share(who text, open boolean) returns boolean language sql as $$
  select public.set_team_access('00000000-0000-0000-0000-0000000000a2', ('00000000-0000-0000-0000-00000000000' || who)::uuid, open) $$;
create function pg_temp.look(admin text default 'd') returns boolean language sql as $$
  select public.admin_open_project('00000000-0000-0000-0000-0000000000a2', ('00000000-0000-0000-0000-00000000000' || admin)::uuid, admin || '@example.com') $$;
create function pg_temp.looks() returns int language sql as $$
  select count(*)::int from public.admin_actions where project_id = '00000000-0000-0000-0000-0000000000a2' and action = 'open_project' $$;
grant execute on all functions in schema pg_temp to service_role;

select is((select count(*)::int from unnest(array['set_team_access(uuid,uuid,boolean)', 'admin_open_project(uuid,uuid,text)']) f,
  unnest(array['anon', 'authenticated']) r where has_function_privilege(r, 'public.' || f, 'execute')), 0, 'only the server calls these');
select ok(not has_column_privilege('service_role', 'public.projects', 'shared_until', 'update'), 'the server cannot open a project by itself');
select ok(not has_column_privilege('authenticated', 'public.projects', 'shared_until', 'update'), 'nor can a client choose how long');
select hasnt_column('public', 'admin_projects', 'idea', 'the list of projects has no ideas');
select hasnt_column('public', 'admin_projects', 'company', 'or companies');
select ok(not has_table_privilege('authenticated', 'public.admin_projects', 'select'), 'and people cannot read it');

set local role service_role;
select is((select count(*)::int from public.admin_projects where search ilike '%Secret%' or search ilike '%Acme%'), 0, 'searching does not reveal them');
select is(pg_temp.look(), false, 'a project is closed at first');
select is(pg_temp.looks(), 0, 'and nothing was seen');
select is(pg_temp.share('b', true), false, 'nobody else can open it');
select is(pg_temp.look(), false, 'so it stays closed');
select is(pg_temp.share('a', true), true, 'its owner opens it');
select ok((select shared_until between now() + interval '6 days' and now() + interval '7 days' from public.admin_projects where id = '00000000-0000-0000-0000-0000000000a2'), 'for 7 days');
select ok(pg_temp.look() and pg_temp.look(), 'an admin reads it');
select is(pg_temp.looks(), 1, 'which is one look');
select ok(pg_temp.look('e') and pg_temp.looks() = 2, 'another admin is another look');
select ok(pg_temp.share('a', false) and not pg_temp.look(), 'the owner closes it again');
reset role;
update public.projects set shared_until = now() - interval '1 second' where id = '00000000-0000-0000-0000-0000000000a2';
set local role service_role;
select is(pg_temp.look(), false, 'and it closes by itself when the time is over');
select is((select shared_until from public.admin_projects where id = '00000000-0000-0000-0000-0000000000a2'), null, 'which the list shows');
reset role;

select * from finish();
rollback;
