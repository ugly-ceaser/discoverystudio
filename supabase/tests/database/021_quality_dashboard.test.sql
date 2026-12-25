begin;
create extension if not exists pgtap with schema extensions;
select plan(20);
delete from public.discovery_sessions;
delete from public.ai_calls;
delete from public.ai_traces;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@example.com');
insert into public.discovery_starts (id, email, idea, ip_hash) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.com', 'Fresh vegetables', 'ip1');
insert into public.projects (id, owner_id, start_id, name, type, steps_done) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'GreenBasket', 'website', 3);

select ok(not has_table_privilege(r, 'public.' || t, 'select, insert, update, delete'), r || ' cannot touch ' || t)
  from unnest(array['anon', 'authenticated']) r, unnest(array['ai_reviews', 'admin_ai_traces']) t;
select ok(not has_function_privilege('authenticated', 'public.admin_ai_quality(timestamptz,timestamptz)', 'execute'), 'clients cannot read the numbers');
select ok(not has_table_privilege('service_role', 'public.ai_reviews', 'update, delete'), 'the server cannot change an opinion');

create function pg_temp.numbers() returns jsonb language sql as $$
  select public.admin_ai_quality(now() - interval '1 day', now() + interval '1 day')
$$;
grant execute on all functions in schema pg_temp to service_role;
set local role service_role;
select is(pg_temp.numbers() ->> 'work', '0', 'nothing happened yet');
select is(pg_temp.numbers() -> 'turn_ms', 'null', 'so there is no speed to show');
select is(pg_temp.numbers() -> 'versions', '[]', 'and no version');

select ok(public.record_ai_trace(jsonb_build_object('id', '00000000-0000-0000-0000-00000000010' || n,
  'project', '00000000-0000-0000-0000-0000000000a2', 'kind', 'turn', 'status', s, 'started', now(), 'ms', ms), '[]'), 'saved ' || n)
  from (values (1, 'ok', 100), (2, 'ok', 200), (3, 'fell_back', 900)) v (n, s, ms);
reset role;
insert into public.ai_calls (project_id, purpose, model, prompt_version, reserved_tokens, trace_id, outcome, latency_ms, refused) values
  ('00000000-0000-0000-0000-0000000000a2', 'draft_question', 'gpt-6-luna', 11, 10, '00000000-0000-0000-0000-000000000101', 'ok', 50, '{jargon,off_topic}'),
  ('00000000-0000-0000-0000-0000000000a2', 'draft_question', 'gpt-6-luna', 11, 10, '00000000-0000-0000-0000-000000000101', 'timeout', 70, null);
update public.ai_calls set input_tokens = 1000000, cached_tokens = 0, output_tokens = 0 where outcome = 'ok';
set local role service_role;
select is(jsonb_build_array(pg_temp.numbers() -> 'work', pg_temp.numbers() -> 'fell_back', pg_temp.numbers() -> 'turn_ms', pg_temp.numbers() -> 'turn_slow_ms'),
  '[3, 1, 200, 900]', 'work, and how long clients waited');
select is(pg_temp.numbers() -> 'refused', '[{"times": 1, "reason": "jargon"}, {"times": 1, "reason": "off_topic"}]', 'why questions were turned down');
select is((pg_temp.numbers() -> 'versions' -> 0) - 'cost' - 'ms', '{"model": "gpt-6-luna", "prompt_version": 11, "calls": 2, "failed": 1, "refused": 1}', 'how a version does');
select is(public.admin_ai_quality(now() - interval '2 days', now() - interval '1 day') ->> 'work', '0', 'another period has its own numbers');
select is((select array[calls, broken] from public.admin_ai_traces where id = '00000000-0000-0000-0000-000000000101'), '{2,0}', 'a trace knows its calls');

prepare opinion (text, text, text) as insert into public.ai_reviews (run_at, case_id, status, verdict, severity, explanation, admin_id, admin_email)
  values (now(), 'correction', 'PASSED', $1, $2, $3, gen_random_uuid(), 'x@example.com');
select lives_ok($$execute opinion('CORRECT', null, null)$$, 'an opinion is saved');
select lives_ok($$execute opinion('INCORRECT', 'high', 'It missed Lagos')$$, 'and so is one that disagrees');
reset role;
select throws_ok($$update public.ai_reviews set verdict = 'CORRECT'$$, '23001', null, 'nobody can change one');
select * from finish();
rollback;
