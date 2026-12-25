begin;
create extension if not exists pgtap with schema extensions;
select plan(29);
-- Ages can then be set by hand. The rest of the database is out of the way.
alter table public.projects disable trigger projects_updated;
delete from public.discovery_sessions;
delete from public.projects;

insert into auth.users (id, email, created_at) values
  ('00000000-0000-0000-0000-00000000000a', 'a@deletion-test.example', now() - interval '90 days'),
  ('00000000-0000-0000-0000-00000000000b', 'B@deletion-test.example', now() - interval '90 days'),
  ('00000000-0000-0000-0000-00000000000c', 'c@deletion-test.example', now());
create function pg_temp.id(n int) returns uuid language sql as $$ select lpad(n::text, 32, '0')::uuid $$;
-- 1 was used today, 2 fifteen days ago, 3 seventeen days ago, 4 and 5 forty days ago.
insert into public.discovery_starts (id, email, idea, ip_hash, confirmed_at, user_id)
  select pg_temp.id(n), 'a@deletion-test.example', 'Idea ' || n, 'ip', now(), '00000000-0000-0000-0000-00000000000a' from generate_series(1, 5) n;
insert into public.projects (id, owner_id, start_id, name, type, steps_done, updated_at)
  select pg_temp.id(n + 10), '00000000-0000-0000-0000-00000000000a', pg_temp.id(n), 'P' || n, 'website', 3,
    now() - make_interval(days => (array[0, 15, 17, 40, 40])[n]) from generate_series(1, 5) n;
insert into public.discovery_starts (id, email, idea, ip_hash, created_at) values
  (pg_temp.id(6), 'old@deletion-test.example', 'Never opened', 'ip', now() - interval '31 days'),
  (pg_temp.id(7), 'new@deletion-test.example', 'Not opened yet', 'ip', now() - interval '29 days');
insert into public.enquiries (name, email, message, ip_hash, created_at) values
  ('Old', 'x@deletion-test.example', 'Hi', 'ip', now() - interval '31 days'),
  ('New', 'x@deletion-test.example', 'Hi', 'ip', now() - interval '29 days');
-- 4 has everything a project can have.
insert into public.discovery_sessions (project_id, bank_version, limits, state) values (pg_temp.id(14), 3, '{}', 'approved');
insert into public.discovery_approvals (id, project_id, version, approved_by, findings, open_points, left_out) values
  (pg_temp.id(20), pg_temp.id(14), 1, '00000000-0000-0000-0000-00000000000a', array[gen_random_uuid()], '{}', '{}');
insert into public.documents (id, project_id, version, approval_id, content, approved_by) values
  (pg_temp.id(21), pg_temp.id(14), 1, pg_temp.id(20), '{}', '00000000-0000-0000-0000-00000000000a');
insert into public.payments (reference, project_id, document_id, user_id, version, usd_cents, rate, amount, live, status, paid_at) values
  ('ds-' || repeat('d', 32), pg_temp.id(14), pg_temp.id(21), '00000000-0000-0000-0000-00000000000a', 1, 800, 1400, 1120000, false, 'paid', now());

create function pg_temp.due() returns text language sql as $$ select string_agg(name, ',' order by name) from public.notices_due(100) $$;
create function pg_temp.left_over() returns text language sql as $$ select string_agg(name, ',' order by name) from public.projects $$;
create function pg_temp.warn(n int, days numeric) returns void language sql as $$
  insert into public.deletion_notices values (pg_temp.id(n), now() - days * interval '1 day')
    on conflict (project_id) do update set sent_at = excluded.sent_at $$;
grant execute on all functions in schema pg_temp to service_role;

select ok(not has_table_privilege(r, 'public.deletion_notices', 'select, insert, update, delete'), r || ' cannot reach the warnings') from unnest(array['anon', 'authenticated']) r;
select is((select count(*)::int from unnest(array['notices_due(int)', 'delete_project(uuid,uuid)', 'delete_unused()', 'empty_accounts(int)']) f,
  unnest(array['anon', 'authenticated']) r where has_function_privilege(r, 'public.' || f, 'execute')), 0, 'nor call the functions');
select ok(not has_table_privilege('service_role', 'public.projects', 'delete'), 'the server cannot delete a project by itself');

set local role service_role;
select is(pg_temp.due(), 'P3,P4,P5', 'owners are warned 16 days after the last use');
select is((select email from public.notices_due(1)), 'a@deletion-test.example', 'at the address of the idea');
select lives_ok('select public.delete_unused()', 'the clean-up runs');
select is(pg_temp.left_over(), 'P1,P2,P3,P4,P5', 'but nothing goes without a warning');
select is((select string_agg(idea, ',') from public.discovery_starts where email in ('old@deletion-test.example', 'new@deletion-test.example')), 'Not opened yet', 'ideas that were never opened go after a month');
select is((select string_agg(name, ',') from public.enquiries where email = 'x@deletion-test.example'), 'New', 'and so do messages');

select lives_ok('select pg_temp.warn(13, 14), pg_temp.warn(14, 13), pg_temp.warn(15, 13)', 'they are warned');
select is(pg_temp.due(), null, 'once');
select is((public.delete_unused() ->> 'projects')::int, 0, 'less than two weeks later nothing goes');
select lives_ok('select pg_temp.warn(14, 14), pg_temp.warn(15, 14)', 'two weeks pass');
reset role;
update public.projects set updated_at = now() - interval '1 day' where id = pg_temp.id(15);
set local role service_role;
select is((public.delete_unused() ->> 'projects')::int, 1, 'then one project goes');
select is(pg_temp.left_over(), 'P1,P2,P3,P5', 'but not one opened after the warning, or used within a month');
select is((select count(*)::int from public.documents where project_id = pg_temp.id(14)), 0, 'its document is gone');
select is((select count(*)::int from public.discovery_starts where id = pg_temp.id(4)), 0, 'and so are the words of the client');
select is((select amount::text || coalesce(project_id::text, '') || coalesce(checkout_url, '') from public.payments where reference = 'ds-' || repeat('d', 32)), '1120000', 'the payment stays, without the project');
reset role;
update public.projects set updated_at = now() - interval '17 days' where id = pg_temp.id(15);
update public.deletion_notices set sent_at = now() - interval '18 days' where project_id = pg_temp.id(15);
set local role service_role;
select is(pg_temp.due(), 'P5', 'a project that was opened gets a new warning later');

select is(public.delete_project(pg_temp.id(11), '00000000-0000-0000-0000-00000000000b'), false, 'nobody deletes the project of someone else');
select is(public.delete_project(pg_temp.id(11), '00000000-0000-0000-0000-00000000000a'), true, 'the owner does');
select is(public.delete_project(pg_temp.id(11), '00000000-0000-0000-0000-00000000000a'), false, 'once');
select is(pg_temp.left_over(), 'P2,P3,P5', 'and only that one');
select is((select count(*)::int from public.discovery_starts where id = pg_temp.id(1)), 0, 'with its idea');

create function pg_temp.empty() returns text language sql as $$ select string_agg(email, ',' order by email) from public.empty_accounts(1000) where email like '%@deletion-test.example' $$;
select is(pg_temp.empty(), 'b@deletion-test.example', 'only an old account without ideas is empty');
reset role;
update auth.users set last_sign_in_at = now() where id = '00000000-0000-0000-0000-00000000000b';
set local role service_role;
select is(pg_temp.empty(), null, 'unless somebody signed in lately');
select is((select count(*)::int from public.sign_in_requests where created_at < now() - interval '1 day'), 0, 'old sign-in requests are gone');
reset role;
select is((select status from public.payments where reference = 'ds-' || repeat('d', 32)), 'paid', 'a payment is never undone');

select * from finish();
rollback;
