begin;
create extension if not exists pgtap with schema extensions;
select plan(43);

delete from public.discovery_sessions;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com');
insert into public.discovery_starts (id, email, idea, ip_hash) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.com', 'Idea A', 'ip1');
insert into public.projects (id, owner_id, start_id, name, type, steps_done) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'A', 'website', 3);

create function pg_temp.q(category text, item text) returns jsonb language sql as $$
  select jsonb_build_object('category', category, 'item', item, 'text', 'About ' || item, 'why', 'Because', 'suggestions', array['Yes', 'No', 'Later'])
$$;
create function pg_temp.session() returns public.discovery_sessions language sql as $$
  select * from public.discovery_sessions where project_id = '00000000-0000-0000-0000-0000000000a2'
$$;
create function pg_temp.start(owner text) returns text language sql as $$
  select public.start_interview('00000000-0000-0000-0000-0000000000a2', ('00000000-0000-0000-0000-00000000000' || owner)::uuid, 2,
    '{"total": 9, "category": 3, "categories": {"big": 5}, "clarifications": 2}', pg_temp.q('small', 'small.a'))
$$;
create function pg_temp.respond(kind text, answer text default null, chosen text[] default null, skip boolean default false,
  key uuid default null, version int default null) returns text language sql as $$
  select public.record_response('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a',
    coalesce(version, (pg_temp.session()).version), (select id from public.questions where status = 'open'), kind,
    coalesce(key, gen_random_uuid()), answer, chosen, skip)
$$;
create function pg_temp.finish(next jsonb, items jsonb default '{}', version int default null) returns text language sql as $$
  select public.finish_turn('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a',
    coalesce(version, (pg_temp.session()).version), items, next)
$$;
create function pg_temp.steer(action text, next jsonb default null, items jsonb default null) returns text language sql as $$
  select public.steer_interview('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a',
    (pg_temp.session()).version, action, items, next)
$$;
grant execute on all functions in schema pg_temp to service_role;

select ok(not has_function_privilege('authenticated', f, 'execute'), 'clients cannot call ' || f)
  from unnest(array[
    'public.ask_interview_question(uuid,jsonb)', 'public.save_interview_items(uuid,jsonb)',
    'public.start_interview(uuid,uuid,int,jsonb,jsonb)', 'public.record_response(uuid,uuid,int,uuid,text,uuid,text,text[],boolean)',
    'public.finish_turn(uuid,uuid,int,jsonb,jsonb)', 'public.steer_interview(uuid,uuid,int,text,jsonb,jsonb)']) f;
select ok(not has_table_privilege('authenticated', 'public.session_items', 'insert, update, delete'), 'clients cannot change what was learned');
select ok(not has_table_privilege('anon', 'public.session_items', 'select'), 'visitors cannot read it');

set local role service_role;
select is(pg_temp.start('b'), 'stale', 'nobody can start another person''s interview');
select is(pg_temp.start('a'), 'ok', 'an interview starts');
select is(pg_temp.start('a'), 'ok', 'starting twice is harmless');
select is((select count(*)::int from public.questions), 1, 'and asks one question');

-- Saving comes first.
select throws_ok($$select pg_temp.respond('answered')$$, '23514', null, 'an empty answer is refused');
select throws_ok($$select pg_temp.respond('answered', null, array['Maybe'])$$, '23514', null, 'only real suggestions can be chosen');
select throws_ok($$select pg_temp.respond('unsure', null, array['No'])$$, '23514', null, 'unsure cannot also be a choice');
select is(pg_temp.respond('answered', 'My own words', array['Yes', 'Later'], key => '00000000-0000-0000-0000-0000000000c1'), 'ok', 'choices and words are saved together');
select is((pg_temp.session()).state, 'thinking', 'before the next question is chosen');
select is((select chosen::text || original_text from public.responses), '{Yes,Later}My own words', 'exactly as given');
select is(pg_temp.respond('answered', 'My own words', key => '00000000-0000-0000-0000-0000000000c1'), 'ok', 'sending it twice is harmless');
select is((select count(*)::int from public.responses), 1, 'and saves it once');
select is(pg_temp.steer('pause'), 'stale', 'a turn cannot be paused halfway');
select is(pg_temp.finish(pg_temp.q('small', 'small.a'), version => 1), 'stale', 'an old tab cannot finish the turn');
select is(pg_temp.finish(pg_temp.q('small', 'small.a'), '{"small.a": "unclear"}'), 'ok', 'the turn finishes');
select is(pg_temp.finish(pg_temp.q('small', 'small.b')), 'stale', 'only once');
select ok((select is_clarification from public.questions where status = 'open'), 'asking about the same item again is a clarification');

-- Non-answers stay different.
select is(pg_temp.respond('unsure'), 'ok', 'a client can be unsure');
select is(pg_temp.finish(pg_temp.q('small', 'small.b'), '{"small.a": "unsure"}'), 'ok', 'and discovery goes on');
select is(pg_temp.respond('not_applicable'), 'ok', 'or say it does not apply');
select is((select array_agg(kind order by created_at, kind) @> array['answered', 'unsure', 'not_applicable'] from public.responses), true, 'and each is recorded as given');

-- Limits, whatever the server asks for.
select throws_ok($$select pg_temp.finish(pg_temp.q('small', 'small.c'))$$, '23514', 'no questions left in this category', 'a category has its own limit');
select is((pg_temp.session()).state, 'thinking', 'and a refused question changes nothing');
select is(pg_temp.finish(pg_temp.q('big', 'big.a')), 'ok', 'another category still has room');
select is(pg_temp.respond('answered', 'x') || pg_temp.finish(pg_temp.q('big', 'big.a')), 'okok', 'one clarification');
select is(pg_temp.respond('answered', 'x') || pg_temp.finish(pg_temp.q('big', 'big.a')), 'okok', 'two clarifications');
select is(pg_temp.respond('answered', 'x'), 'ok', 'the second is answered');
select throws_ok($$select pg_temp.finish(pg_temp.q('big', 'big.a'))$$, '23514', 'no clarifications left in this category', 'a third is refused, in any words');
select is(pg_temp.finish(pg_temp.q('big', 'big.b')), 'ok', 'a new item is still allowed');

select is(pg_temp.steer('pause') || pg_temp.steer('resume'), 'okok', 'it can be paused and resumed');
select is(pg_temp.respond('skipped', skip => true) || pg_temp.finish(pg_temp.q('other', 'other.a')), 'okok', 'a category can be skipped');
select is((pg_temp.session()).skipped_topics, array['big'], 'and is remembered');
select is(pg_temp.steer('finish'), 'ok', 'it can be finished early');
select is((select status from public.questions order by sequence desc limit 1), 'unanswered', 'which leaves the last question unanswered, not skipped');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b"}';
select is((select count(*)::int from public.session_items), 0, 'nobody else sees what was learned');
reset role;

select * from finish();
rollback;
