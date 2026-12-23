begin;
create extension if not exists pgtap with schema extensions;
select plan(14);
delete from public.discovery_sessions;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com');
insert into public.discovery_starts (id, email, idea, ip_hash) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.com', 'Idea A', 'ip1');
insert into public.projects (id, owner_id, start_id, name, type, steps_done) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'A', 'website', 3);
create function pg_temp.first_question() returns uuid language sql as $$ select id from public.questions where sequence = 1 $$;
create function pg_temp.latest() returns uuid language sql as $$
  select r.id from public.responses r where not exists (select 1 from public.responses n where n.supersedes_id = r.id)
$$;
create function pg_temp.revise(owner text, replaces uuid, kind text, answer text default null, chosen text[] default null, key uuid default gen_random_uuid()) returns text language sql as $$
  select public.revise_response('00000000-0000-0000-0000-0000000000a2', ('00000000-0000-0000-0000-00000000000' || owner)::uuid,
    pg_temp.first_question(), kind, key, jsonb_build_object('small.a', kind), replaces, answer, chosen)
$$;
grant execute on all functions in schema pg_temp to service_role;
select ok(not has_function_privilege('authenticated', 'public.revise_response(uuid,uuid,uuid,text,uuid,jsonb,uuid,text,text[])', 'execute'), 'clients cannot change responses directly');

set local role service_role;
select is(public.start_interview('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', 2,
  '{"total": 9, "category": 3, "categories": {}, "clarifications": 2}',
  '{"category": "small", "item": "small.a", "text": "One", "why": "Because", "suggestions": ["Yes", "No"]}'), 'ok', 'an interview starts');
select is(pg_temp.revise('a', null, 'answered', 'Too early'), 'stale', 'an open question is answered, not revised');
select is(public.record_response('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', 1, pg_temp.first_question(), 'answered', gen_random_uuid(), 'First words'), 'ok', 'and has an answer');

select is(pg_temp.revise('b', pg_temp.latest(), 'answered', 'Not mine'), 'stale', 'nobody can change another person''s answer');
select is(pg_temp.revise('a', null, 'answered', 'Old page'), 'stale', 'a change must replace the newest answer');
select throws_ok($$select pg_temp.revise('a', pg_temp.latest(), 'answered', null, array['Maybe'])$$, '23514', null, 'only real suggestions can be chosen');
select is(pg_temp.revise('a', pg_temp.latest(), 'answered', 'Better words', array['Yes'], '00000000-0000-0000-0000-0000000000c1'), 'ok', 'an answer can be changed');
select is(pg_temp.revise('a', pg_temp.latest(), 'answered', 'Better words', array['Yes'], '00000000-0000-0000-0000-0000000000c1'), 'ok', 'sending it twice is harmless');
select is((select count(*)::int from public.responses), 2, 'and both versions are kept, once each');
select is(pg_temp.revise('a', pg_temp.latest(), 'unsure'), 'ok', 'an answer can become unsure');
select is((select status from public.questions), 'unsure', 'which the question shows');
select is((select state from public.session_items where item = 'small.a'), 'unsure', 'and the checklist knows');
select is((select question_count from public.discovery_sessions), 1, 'without using up a question');
reset role;
select * from finish();
rollback;
