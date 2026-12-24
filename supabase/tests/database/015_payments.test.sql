begin;
create extension if not exists pgtap with schema extensions;
select plan(29);
delete from public.discovery_sessions;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com');
insert into public.discovery_starts (id, email, idea, ip_hash) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.com', 'Idea A', 'ip1');
insert into public.projects (id, owner_id, start_id, name, type, steps_done) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'A', 'website', 3);
insert into public.discovery_sessions (project_id, bank_version, limits, state) values
  ('00000000-0000-0000-0000-0000000000a2', 3, '{}', 'approved');
insert into public.discovery_approvals (id, project_id, version, approved_by, findings, open_points, left_out) values
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a2', 1, '00000000-0000-0000-0000-00000000000a', array[gen_random_uuid()], '{}', '{}');
insert into public.documents (project_id, version, approval_id, content, approved_by)
  select '00000000-0000-0000-0000-0000000000a2', v, '00000000-0000-0000-0000-0000000000a3', '{}', '00000000-0000-0000-0000-00000000000a' from generate_series(1, 2) v;

create function pg_temp.ref(n int) returns text language sql as $$ select 'ds-' || lpad(n::text, 32, '0') $$;
create function pg_temp.start(n int, version int default 1, who uuid default '00000000-0000-0000-0000-00000000000a', live boolean default false) returns text language sql as $$
  select public.start_payment('00000000-0000-0000-0000-0000000000a2', who, version, pg_temp.ref(n), 800, 1400, 1120000, live)
$$;
create function pg_temp.settle(n int, amount bigint default 1120000, currency text default 'NGN', live boolean default false) returns text language sql as $$
  select public.settle_payment(pg_temp.ref(n), amount, currency, live, '77', now())
$$;
create function pg_temp.status(n int) returns text language sql as $$ select status from public.payments where reference = pg_temp.ref(n) $$;
grant execute on all functions in schema pg_temp to service_role;

select ok(not has_table_privilege('service_role', 'public.payments', 'insert, update, delete'), 'the server cannot write a payment by itself');
select ok(not has_table_privilege('authenticated', 'public.payments', 'insert, update, delete'), 'nor can clients');
select ok(not has_function_privilege('authenticated', 'public.settle_payment(text,bigint,text,boolean,text,timestamptz)', 'execute'), 'clients cannot call a payment paid');
select ok(not has_function_privilege('anon', 'public.start_payment(uuid,uuid,int,text,int,numeric,bigint,boolean)', 'execute'), 'visitors cannot start one');

set local role service_role;
select is(pg_temp.start(1, who => '00000000-0000-0000-0000-00000000000b'), 'stale', 'nobody pays for a document of someone else');
select is(pg_temp.start(1, 9), 'stale', 'nor for a version that is not there');
select is(pg_temp.start(1), 'ok', 'the owner starts a payment');
select is(pg_temp.settle(1, 100), 'mismatch', 'less money does not pay for it');
select is(pg_temp.settle(1, currency => 'USD'), 'mismatch', 'nor does another currency');
select is(pg_temp.settle(1, live => true), 'mismatch', 'nor another mode');
select is(pg_temp.settle(9), 'unknown', 'an unknown reference is nothing of ours');
select is(pg_temp.status(1), 'started', 'so it still waits');
select is(public.claim_delivery(pg_temp.ref(1)), false, 'and nothing is sent');
select is(pg_temp.settle(1), 'ok', 'the exact amount pays');
select is(pg_temp.status(1), 'paid', 'and is kept');
select is(pg_temp.settle(1), 'ok', 'the same news again is fine');
select lives_ok($$select public.fail_payment(pg_temp.ref(1))$$, 'a late failure');
select is(pg_temp.status(1), 'paid', 'does not undo a payment');
select is(pg_temp.start(2), 'paid', 'nobody pays twice for one version');
select is(pg_temp.start(3, 2), 'ok', 'the next version is paid separately');
select is(pg_temp.start(4, live => true), 'ok', 'a test payment does not count as a real one');

select is(public.claim_delivery(pg_temp.ref(1)), true, 'one sender gets the email');
select is(public.claim_delivery(pg_temp.ref(1)), false, 'and no other at the same time');
select lives_ok($$select public.finish_delivery(pg_temp.ref(1), false)$$, 'it failed');
select is(public.claim_delivery(pg_temp.ref(1)), true, 'so the next try may begin');
select lives_ok($$select public.finish_delivery(pg_temp.ref(1), true)$$, 'it was sent');
select is(public.claim_delivery(pg_temp.ref(1)), false, 'and never again');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b"}';
select is((select count(*)::int from public.payments), 0, 'nobody else sees a payment');
reset role;
-- In two steps, because rows made in the same transaction are checked again halfway.
delete from public.discovery_sessions;
delete from public.projects where id = '00000000-0000-0000-0000-0000000000a2';
select is((select count(*)::int from public.payments where status = 'paid' and reference = pg_temp.ref(1)), 1, 'the record of a payment outlives the project');

select * from finish();
rollback;
