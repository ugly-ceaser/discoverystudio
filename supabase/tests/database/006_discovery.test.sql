begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

delete from public.discovery_sessions;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com');
insert into public.discovery_starts (id, email, idea, ip_hash) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.com', 'Idea A', 'ip1'),
  ('00000000-0000-0000-0000-0000000000b1', 'b@example.com', 'Idea B', 'ip2');
insert into public.projects (id, owner_id, start_id, name, type, steps_done) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'A', 'website', 3),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', 'B', null, 1);

-- Short names for the long calls below. "key" is also the topic, to keep it simple.
create function pg_temp.q(key text) returns jsonb language sql as $$
  select jsonb_build_object('key', key, 'topic', 'topic_' || key, 'text', 'Question ' || key)
$$;
create function pg_temp.open_question() returns uuid language sql as $$
  select id from public.questions where project_id = '00000000-0000-0000-0000-0000000000a2' and status = 'open'
$$;
create function pg_temp.version() returns int language sql as $$
  select version from public.discovery_sessions where project_id = '00000000-0000-0000-0000-0000000000a2'
$$;
create function pg_temp.state() returns text language sql as $$
  select state from public.discovery_sessions where project_id = '00000000-0000-0000-0000-0000000000a2'
$$;
create function pg_temp.move(action text, next jsonb default null, answer text default null, key uuid default null) returns text language sql as $$
  select public.advance_discovery('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a',
    coalesce(pg_temp.version(), 0), action, pg_temp.open_question(), answer, coalesce(key, gen_random_uuid()), next, 1)
$$;

-- New functions start closed here too.
grant execute on function pg_temp.q(text), pg_temp.open_question(), pg_temp.version(), pg_temp.state(),
  pg_temp.move(text, jsonb, text, uuid) to service_role;

select ok(not has_table_privilege('anon', 'public.' || t, 'select'), 'visitors cannot read ' || t)
  from unnest(array['discovery_sessions', 'questions', 'responses']) t;
select ok(not has_table_privilege('authenticated', 'public.' || t, 'insert, update, delete'), 'clients cannot write ' || t || ' directly')
  from unnest(array['discovery_sessions', 'questions', 'responses']) t;
select ok(not has_table_privilege('service_role', 'public.responses', 'update'), 'the server cannot change an answer');
select ok(not has_table_privilege('service_role', 'public.responses', 'delete'), 'the server cannot delete an answer');
select ok(not has_function_privilege('authenticated', 'public.advance_discovery(uuid,uuid,int,text,uuid,text,uuid,jsonb,int)', 'execute'), 'clients cannot move discovery directly');
select ok(not has_function_privilege('authenticated', 'public.correct_answer(uuid,uuid,uuid,uuid,text,uuid)', 'execute'), 'clients cannot correct answers directly');

set local role service_role;
select is(public.advance_discovery('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-00000000000b', 0, 'start', p_next => pg_temp.q('1'), p_bank_version => 1), 'stale', 'setup must be finished first');
select is(public.advance_discovery('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000b', 0, 'start', p_next => pg_temp.q('1'), p_bank_version => 1), 'stale', 'nobody can start another person''s discovery');
select is(pg_temp.move('start', pg_temp.q('1')), 'ok', 'discovery starts');
select is(pg_temp.move('start', pg_temp.q('2')), 'ok', 'starting twice is harmless');
select is((select count(*)::int from public.questions), 1, 'and asks one question');

select is(pg_temp.move('answer', pg_temp.q('2'), '  My words, "exactly".  ', '00000000-0000-0000-0000-0000000000c1'), 'ok', 'an answer is saved');
select is((select original_text from public.responses), '  My words, "exactly".  ', 'word for word');
select is(pg_temp.move('answer', pg_temp.q('3'), 'My words again', '00000000-0000-0000-0000-0000000000c1'), 'ok', 'sending it twice is harmless');
select is((select count(*)::int from public.responses), 1, 'and saves it once');
select is(
  public.advance_discovery('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', 1, 'answer', pg_temp.open_question(), 'Old tab', gen_random_uuid(), pg_temp.q('3')),
  'stale', 'an old tab cannot answer');
select throws_ok($$select pg_temp.move('answer', pg_temp.q('3'), '   ')$$, '23514', null, 'an empty answer is refused');
select is(pg_temp.state() || pg_temp.version(), 'in_progress3', 'and changes nothing');

select is(pg_temp.move('pause'), 'ok', 'it can be paused');
select is(pg_temp.move('answer', pg_temp.q('3'), 'While paused'), 'stale', 'nothing is saved while paused');
select is(pg_temp.move('resume'), 'ok', 'it can be resumed');
select is((select bank_key from public.questions where status = 'open'), '2', 'at the same question');
select is(pg_temp.move('skip_topic', pg_temp.q('3')), 'ok', 'a topic can be skipped');
select is((select skipped_topics from public.discovery_sessions), array['topic_2'], 'and is remembered');
select is(pg_temp.move('answer', null, 'Last one'), 'ok', 'the last answer is saved');
select is(pg_temp.state(), 'review', 'and discovery ends');

select is(
  public.correct_answer('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a',
    (select id from public.questions where bank_key = '1'), '00000000-0000-0000-0000-0000000000ff', 'Based on old words', gen_random_uuid()),
  'stale', 'a correction must replace the newest answer');
select is(
  public.correct_answer('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a',
    (select id from public.questions where bank_key = '1'), (select id from public.responses where idempotency_key = '00000000-0000-0000-0000-0000000000c1'), 'Better words', gen_random_uuid()),
  'ok', 'an answer can be corrected');
select is((select count(*)::int from public.responses r join public.questions q on q.id = r.question_id where q.bank_key = '1'), 2, 'and the first words are kept');
reset role;
select throws_ok($$update public.responses set original_text = 'Changed'$$, '23001', null, 'even the database owner cannot edit an answer');

update public.discovery_sessions set question_count = max_questions;
set local role service_role;
select throws_ok($$select pg_temp.move('resume', pg_temp.q('9'))$$, '23514', null, 'the question limit cannot be passed');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a"}';
select is((select count(*)::int from public.responses), 3, 'a client sees their own answers');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b"}';
select is((select count(*)::int from public.responses) + (select count(*)::int from public.questions) + (select count(*)::int from public.discovery_sessions), 0, 'and nobody else does');
reset role;

delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select is((select count(*)::int from public.responses), 0, 'deleting an account removes its answers');

select * from finish();
rollback;
