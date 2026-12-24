begin;
create extension if not exists pgtap with schema extensions;
select plan(28);
delete from public.discovery_sessions;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@admin-test.example');
insert into public.discovery_starts (id, email, idea, ip_hash, sent_at, created_at) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@admin-test.example', 'Idea A', 'ip1', now(), now()),
  ('00000000-0000-0000-0000-0000000000b1', 'b@admin-test.example', 'Idea B', 'ip1', null, now() - interval '1 hour');
insert into public.projects (id, owner_id, start_id, name, type, steps_done) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'A', 'website', 3);
insert into public.discovery_sessions (project_id, bank_version, limits, max_questions, state) values
  ('00000000-0000-0000-0000-0000000000a2', 3, '{"total": 40}', 40, 'approved');
insert into public.discovery_approvals (id, project_id, version, approved_by, findings, open_points, left_out) values
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a2', 1, '00000000-0000-0000-0000-00000000000a', array[gen_random_uuid()], '{}', '{}');
insert into public.documents (id, project_id, version, approval_id, content, approved_by) values
  ('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000a2', 1, '00000000-0000-0000-0000-0000000000a3', '{}', '00000000-0000-0000-0000-00000000000a');
insert into public.payments (reference, project_id, document_id, user_id, version, usd_cents, rate, amount, live, status, paid_at) values
  ('ds-' || repeat('a', 32), '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-00000000000a', 1, 800, 1400, 1120000, false, 'paid', now() - interval '1 hour');

create function pg_temp.stage() returns text language sql as $$ select stage from public.admin_projects where id = '00000000-0000-0000-0000-0000000000a2' $$;
create function pg_temp.version() returns int language sql as $$ select version from public.discovery_sessions where project_id = '00000000-0000-0000-0000-0000000000a2' $$;
create function pg_temp.reopen(total int, reason text default 'They asked', off int default 0) returns text language sql as $$
  select public.admin_reopen('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000ad', 'admin@example.com', pg_temp.version() + off, jsonb_build_object('total', total), reason)
$$;
create function pg_temp.resend() returns text language sql as $$
  select public.admin_resend('ds-' || repeat('a', 32), '00000000-0000-0000-0000-0000000000ad', 'admin@example.com')
$$;
grant execute on all functions in schema pg_temp to service_role;

select is((select count(*)::int from unnest(array['admin_actions', 'admin_projects', 'admin_clients', 'admin_payments', 'admin_ai_usage', 'admin_problems']) t,
  unnest(array['anon', 'authenticated']) r where has_table_privilege(r, 'public.' || t, 'select, insert, update, delete')), 0, 'people cannot reach anything of the dashboard');
select is((select count(*)::int from unnest(array['admin_overview(boolean)', 'admin_reopen(uuid,uuid,text,int,jsonb,text)', 'admin_resend(text,uuid,text)']) f,
  unnest(array['anon', 'authenticated']) r where has_function_privilege(r, 'public.' || f, 'execute')), 0, 'nor call its functions');
select ok(not has_table_privilege('service_role', 'public.admin_actions', 'insert, update, delete'), 'the server cannot write the log by itself');

set local role service_role;
select is(pg_temp.stage(), 'paid', 'a paid document shows as paid');
select is((select projects::int from public.admin_clients where email = 'b@admin-test.example'), 0, 'a client without a project is listed');
select is((select paid from public.admin_clients where email = 'a@admin-test.example'), 1, 'with what they paid for');
select is((select string_agg(kind, ',' order by kind) from public.admin_problems where email like '%@admin-test.example'), 'document_email,link_email', 'emails that did not go out are problems');
select ok((public.admin_overview(false) ->> 'paid')::int >= 1, 'the overview counts it');
select ok((public.admin_overview(true) ->> 'paid')::int <= (public.admin_overview(false) ->> 'ideas')::int, 'real payments are counted apart');

select is(pg_temp.reopen(45, off => 1), 'stale', 'an old page cannot reopen');
select throws_ok('select pg_temp.reopen(60)', '23514', null, 'the allowance is fixed');
select throws_ok('select pg_temp.reopen(45, '' '')', '23514', null, 'a reason is needed');
select throws_ok('select pg_temp.reopen(45, null)', '23514', null, 'and cannot be left out');
select is(pg_temp.stage(), 'paid', 'so nothing changed');
select is(pg_temp.reopen(45), 'ok', 'an admin reopens an approved interview');
select is(pg_temp.stage(), 'review', 'and the client has to approve again');
select is((select max_questions from public.discovery_sessions where project_id = '00000000-0000-0000-0000-0000000000a2'), 45, 'with 5 more questions');
select is((select count(*)::int from public.documents where project_id = '00000000-0000-0000-0000-0000000000a2'), 1, 'the approved document stays');
select is((select reason || ' ' || admin_email from public.admin_actions where project_id = '00000000-0000-0000-0000-0000000000a2'), 'They asked admin@example.com', 'who and why are kept');
select is(pg_temp.reopen(50) || pg_temp.reopen(55) || pg_temp.reopen(60), 'okokok', 'it can happen again');
select is(pg_temp.reopen(65), 'limited', 'until 60 questions');

select is(pg_temp.resend(), 'ok', 'a paid document can be sent again');
select ok(public.claim_delivery('ds-' || repeat('a', 32)), 'once');
select lives_ok($$select public.finish_delivery('ds-' || repeat('a', 32), true)$$, 'it was sent');
select is(pg_temp.resend(), 'limited', 'and not right after');
select is(public.admin_resend('ds-' || repeat('b', 32), '00000000-0000-0000-0000-0000000000ad', 'admin@example.com'), 'stale', 'an unknown payment sends nothing');
reset role;
select throws_ok($$update public.admin_actions set reason = 'x'$$, '23001', null, 'the log cannot be changed');
select throws_ok('delete from public.admin_actions', '23001', null, 'or cleared');

select * from finish();
rollback;
