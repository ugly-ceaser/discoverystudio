begin;
create extension if not exists pgtap with schema extensions;
select plan(21);
delete from public.discovery_sessions;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com');
insert into public.discovery_starts (id, email, idea, ip_hash) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.com', 'Idea A', 'ip1');
insert into public.projects (id, owner_id, start_id, name, type, steps_done) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'A', 'website', 3);
insert into public.discovery_sessions (project_id, bank_version, limits, state) values
  ('00000000-0000-0000-0000-0000000000a2', 2, '{}', 'review');

create function pg_temp.p() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000000a2'::uuid $$;
create function pg_temp.a() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000000000a'::uuid $$;
create function pg_temp.line(words text) returns uuid language sql as $$ select id from public.findings where statement = words and not outdated $$;
create function pg_temp.approval() returns uuid language sql as $$ select id from public.discovery_approvals order by version desc limit 1 $$;
create function pg_temp.write(words text) returns text language sql as $$
  select public.write_line(pg_temp.p(), pg_temp.a(), gen_random_uuid(), 'pay.a', words)
$$;
create function pg_temp.approve_all() returns text language sql as $$
  select public.approve_topic(pg_temp.p(), pg_temp.a(), 'pay', (select array_agg(id) from public.findings where not outdated));
  select public.approve_discovery(pg_temp.p(), pg_temp.a(), (select version from public.discovery_sessions), '{}');
$$;
create function pg_temp.doc(texts text[], title text default 'A') returns jsonb language sql as $$
  select jsonb_build_object('name', title, 'topics', jsonb_build_array(jsonb_build_object('lines',
    (select coalesce(jsonb_agg(jsonb_build_object('id', coalesce(pg_temp.line(t), gen_random_uuid()), 'text', t)), '[]') from unnest(texts) t))))
$$;
create function pg_temp.save(content jsonb, who uuid default pg_temp.a(), approval uuid default pg_temp.approval()) returns text language sql as $$
  select public.approve_document(pg_temp.p(), who, approval, content)
$$;
grant execute on all functions in schema pg_temp to service_role;

select ok(not has_function_privilege('authenticated', 'public.approve_document(uuid,uuid,uuid,jsonb)', 'execute'), 'clients cannot call it directly');
select ok(not has_table_privilege('authenticated', 'public.documents', 'insert, update, delete'), 'clients cannot write documents');
select ok(not has_table_privilege('service_role', 'public.documents', 'insert, update, delete'), 'nor can the server');

set local role service_role;
select is(pg_temp.write('They take cards'), 'ok', 'a line');
select is(pg_temp.write('They post parcels'), 'ok', 'and another');
select is(pg_temp.save(pg_temp.doc('{They take cards,They post parcels}')), 'stale', 'there is no document before the first approval');
select is(pg_temp.approve_all(), 'ok', 'the client approves what we understood');
select throws_ok($$select pg_temp.save(pg_temp.doc('{They take cards}'))$$, '23514', null, 'no approved line may be missing');
select throws_ok($$select pg_temp.save(pg_temp.doc('{They take cards,They post parcels,They ship abroad}'))$$, '23514', null, 'none may be added');
select throws_ok($$select pg_temp.save(replace(pg_temp.doc('{They take cards,They post parcels}')::text, 'take cards', 'take all cards')::jsonb)$$, '23514', null, 'and none may be reworded');
select is(pg_temp.save(pg_temp.doc('{They take cards,They post parcels}'), '00000000-0000-0000-0000-00000000000b'), 'stale', 'nobody else can approve it');
select is(pg_temp.save(pg_temp.doc('{They take cards,They post parcels}'), approval => gen_random_uuid()), 'stale', 'nor an old page');
select is(pg_temp.save(pg_temp.doc('{They take cards,They post parcels}')), 'ok', 'the owner approves the document');
select is(pg_temp.save(pg_temp.doc('{They post parcels,They take cards}')), 'ok', 'a changed order of lines is a new version');
select is(pg_temp.save(pg_temp.doc('{They post parcels,They take cards}')), 'ok', 'the same again');
select is((select max(version) from public.documents), 2, 'adds nothing');

select is(pg_temp.write('They ship abroad'), 'ok', 'a later change');
select is(pg_temp.save(pg_temp.doc('{They take cards,They post parcels}')), 'stale', 'needs the first approval again');
reset role;
select throws_ok($$update public.documents set content = '{}'$$, '23001', null, 'an approved document never changes');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b"}';
select is((select count(*)::int from public.documents), 0, 'nobody else sees it');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a"}';
select is((select count(*)::int from public.documents), 2, 'the client sees every version');
reset role;

select * from finish();
rollback;
