begin;
create extension if not exists pgtap with schema extensions;
select plan(32);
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
create function pg_temp.draft(title text, based uuid[]) returns jsonb language sql as $$
  select jsonb_build_object('section', 'testing', 'title', title, 'statement', 'We suggest ' || title, 'means', 'It means this', 'based_on', to_jsonb(based))
$$;
create function pg_temp.suggest(part text, items jsonb, who uuid default pg_temp.a(), approval uuid default pg_temp.approval()) returns text language sql as $$
  select public.save_suggestions(pg_temp.p(), who, approval, part, items)
$$;
create function pg_temp.one(words text) returns uuid language sql as $$ select id from public.suggestions where title = words $$;
create function pg_temp.decide(titles text[], decision text, words text default null, who uuid default pg_temp.a()) returns text language sql as $$
  select public.decide_suggestions(pg_temp.p(), who, (select array_agg(id) from public.suggestions where title = any (titles)), decision, words)
$$;
-- The approved line, with accepted suggestions as given.
create function pg_temp.with(texts text[]) returns jsonb language sql as $$
  select jsonb_set(pg_temp.doc('{They take cards}'), '{topics,1}', jsonb_build_object('lines',
    (select coalesce(jsonb_agg(jsonb_build_object('id', (select id from public.suggestions s where coalesce(own_words, statement) = t), 'text', t, 'suggested', true)), '[]') from unnest(texts) t)), true)
$$;
grant execute on all functions in schema pg_temp to service_role;

select ok(not has_table_privilege('service_role', 'public.suggestions', 'insert, update, delete'), 'the server cannot write or decide a suggestion by itself');
select ok(not has_table_privilege('authenticated', 'public.suggestions', 'insert, update, delete'), 'nor can clients');
select ok(not has_function_privilege('authenticated', 'public.decide_suggestions(uuid,uuid,uuid[],text,text)', 'execute'), 'clients cannot decide past the server');
select ok(not has_function_privilege('anon', 'public.save_suggestions(uuid,uuid,uuid,text,jsonb)', 'execute'), 'visitors cannot save any');

set local role service_role;
select is(pg_temp.write('They take cards'), 'ok', 'a line');
select is(pg_temp.suggest('build', '[]'), 'stale', 'no suggestions before the first approval');
select is(pg_temp.approve_all(), 'ok', 'the client approves what we understood');
select is(pg_temp.suggest('build', '[]', '00000000-0000-0000-0000-00000000000b'), 'stale', 'nobody else gets suggestions for it');
select throws_ok($$select pg_temp.suggest('build', jsonb_build_array(pg_temp.draft('loose', array[gen_random_uuid()])))$$, '23514', null, 'a suggestion must follow from an approved line');
select throws_ok($$select pg_temp.suggest('build', jsonb_build_array(pg_temp.draft('none', '{}')))$$, '23514', null, 'and from at least one');
select is(pg_temp.suggest('build', (select jsonb_agg(pg_temp.draft(t, array[pg_temp.line('They take cards')])) from unnest('{one,two,three}'::text[]) t)), 'ok', 'three suggestions');
select is(pg_temp.suggest('build', jsonb_build_array(pg_temp.draft('again', array[pg_temp.line('They take cards')]))), 'ok', 'the same group a second time');
select is((select count(*)::int from public.suggestions), 3, 'adds nothing');
select is((select count(*)::int from public.suggestions where status = 'waiting'), 3, 'and all of them wait for the client');
select throws_ok($$select pg_temp.save(pg_temp.with('{We suggest one}'))$$, '23514', null, 'a waiting suggestion cannot enter the document');
select is(pg_temp.decide('{one}', 'accepted', who => '00000000-0000-0000-0000-00000000000b'), 'stale', 'nobody else can decide');
select throws_ok($$select pg_temp.decide('{one}', 'waiting')$$, '23514', null, 'a decision is yes or no');
select throws_ok($$select pg_temp.decide('{one,two}', 'accepted', 'Mine')$$, '23514', null, 'own words belong to one suggestion');
select is(pg_temp.decide('{one}', 'accepted'), 'ok', 'the client accepts one');
select is(pg_temp.decide('{two}', 'accepted', 'My words'), 'ok', 'rewords one');
select is(pg_temp.decide('{three}', 'refused'), 'ok', 'and refuses one');
select is((select decided_by from public.suggestions where title = 'one'), pg_temp.a(), 'who decided is kept');
select throws_ok($$select pg_temp.save(pg_temp.with('{We suggest one}'))$$, '23514', null, 'no accepted one may be missing');
select throws_ok($$select pg_temp.save(pg_temp.with('{We suggest one,We suggest two}'))$$, '23514', null, 'the client''s wording counts, not ours');
select throws_ok($$select pg_temp.save(pg_temp.with('{We suggest one,My words,We suggest three}'))$$, '23514', null, 'a refused one stays out');
select throws_ok($$select pg_temp.save(replace(pg_temp.with('{We suggest one,My words}')::text, '"suggested": true', '"suggested": false')::jsonb)$$, '23514', null, 'and none may pass as the client''s own');
select is(pg_temp.save(pg_temp.with('{We suggest one,My words}')), 'ok', 'the document with exactly the accepted ones');

select is(public.retire_line(pg_temp.p(), pg_temp.a(), pg_temp.line('They take cards')), 'ok', 'the line behind them is taken out');
select is((select count(*)::int from public.suggestions where not outdated), 0, 'so they no longer count');
select is(pg_temp.decide('{one}', 'accepted'), 'stale', 'nor can they be decided');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b"}';
select is((select count(*)::int from public.suggestions), 0, 'nobody else sees them');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a"}';
select is((select count(*)::int from public.suggestions), 3, 'the client sees their own');
reset role;

select * from finish();
rollback;
