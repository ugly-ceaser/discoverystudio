begin;
create extension if not exists pgtap with schema extensions;
select plan(35);
delete from public.discovery_sessions;
delete from public.ai_calls;
delete from public.ai_traces;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@example.com');
insert into public.discovery_starts (id, email, idea, ip_hash) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.com', 'Fresh vegetables to your door', 'ip1');
insert into public.projects (id, owner_id, start_id, name, type, steps_done) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'GreenBasket', 'website', 3);

create function pg_temp.trace(n int, status text default 'ok', steps jsonb default '[]') returns boolean language sql as $$
  select public.record_ai_trace(jsonb_build_object('id', '00000000-0000-0000-0000-0000000001' || lpad(n::text, 2, '0'),
    'project', '00000000-0000-0000-0000-0000000000a2', 'kind', 'turn', 'status', status, 'started', now(), 'ms', 5), steps)
$$;
create function pg_temp.broken() returns text[] language sql as $$
  select coalesce(array_agg(rule order by rule) filter (where cardinality(ids) > 0), '{}')
    from public.check_discovery('00000000-0000-0000-0000-0000000000a2')
$$;
create function pg_temp.price(model text, inp int, cached int, outp int) returns numeric language plpgsql as $$
declare v uuid := public.reserve_ai_call('00000000-0000-0000-0000-0000000000a2', 'test', model, 1, 10, 1000000000,
  '{"trace": "00000000-0000-0000-0000-000000000101", "parent": "00000000-0000-0000-0000-000000000102", "attempt": 2, "reasoning": "low"}');
begin
  update public.ai_calls set outcome = 'ok', input_tokens = inp, cached_tokens = cached, output_tokens = outp where id = v;
  return (select cost_usd from public.ai_calls where id = v);
end $$;
grant execute on all functions in schema pg_temp to service_role;

-- Who may see it.
select ok(not has_table_privilege('authenticated', 'public.' || t, 'select, insert, update, delete')
  and not has_table_privilege('anon', 'public.' || t, 'select, insert, update, delete'), 'clients cannot touch ' || t)
  from unnest(array['ai_traces', 'ai_steps', 'ai_checks', 'ai_prices']) t;
select ok(not has_function_privilege('authenticated', 'public.record_ai_trace(jsonb,jsonb)', 'execute'), 'clients cannot record a trace');
select ok(not has_function_privilege('authenticated', 'public.check_discovery(uuid)', 'execute'), 'or check a project');
select ok(not has_table_privilege('service_role', 'public.ai_checks', 'update'), 'the server cannot change a result');

-- Prices.
set local role service_role;
select is(pg_temp.price('gpt-6-luna', 1000000, 500000, 1000000), 0.555, 'cached tokens have their own price');
select is(pg_temp.price('unknown', 10, 0, 10), null, 'without a price there is no estimate');
select is((select attempt || reasoning from public.ai_calls limit 1), '2low', 'a call keeps its settings');
insert into public.ai_prices (model, valid_from, input, cached, output) values
  ('gpt-6-luna', now() - interval '1 minute', 1, 1, 1), ('gpt-6-luna', now() + interval '1 day', 9, 9, 9);
select is(pg_temp.price('gpt-6-luna', 1000000, 0, 1000000), 2::numeric, 'a new price counts from its day');
select is((select count(distinct price_id)::int from public.ai_calls where model = 'gpt-6-luna'), 2, 'and older calls keep theirs');
select throws_ok($$update public.ai_prices set input = 0$$, null, null, 'a price never changes');
select is(public.reserve_ai_call('00000000-0000-0000-0000-0000000000a2', 'test', 'model', 1, 1, 1), null, 'a call can leave out what it belongs to');

-- Traces.
select ok(pg_temp.trace(1, steps => '[{"id": "00000000-0000-0000-0000-000000000102", "parent": "00000000-0000-0000-0000-000000000101",
  "operation": "CONTEXT_RETRIEVAL", "status": "ok", "started": "2026-12-25T00:00:00Z", "ms": 3, "detail": {"answers": 2}}]'), 'a trace is saved');
select is((select detail ->> 'answers' from public.ai_steps), '2', 'with its steps');
select ok(not pg_temp.trace(1, 'failed'), 'sending it again changes nothing');
select is((select status from public.ai_traces), 'ok', 'really nothing');
select is((select count(*)::int from public.ai_checks), 0, 'without an interview there is nothing to check');
select throws_ok($$select pg_temp.trace(2, 'great')$$, '23514', null, 'a status we do not know is refused');

-- Rules.
select is(public.start_interview('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', 4,
  '{"total": 20, "category": 0, "categories": {"definition": 4, "scope": 5, "functions": 8, "done": 3}, "clarifications": 2}',
  '{"category": "definition", "item": "definition.overview", "text": "What is it?", "why": "", "suggestions": ["Yes"], "basis": {"kind": "name", "quote": "GreenBasket"}}'), 'ok', 'an interview starts');
select is(pg_temp.broken(), '{}', 'a proper interview breaks no rule');
select ok(pg_temp.trace(3), 'its trace is saved');
select is((select count(*)::int from public.ai_checks where passed), 9, 'and shows every rule that was checked');
reset role;

-- Past every guard, as a mistake in one of them would.
set local session_replication_role = replica;
insert into public.questions (project_id, sequence, topic, item, text, options, status, is_clarification, basis)
  select '00000000-0000-0000-0000-0000000000a2', n, 'definition', 'definition.overview', 'Question ' || n, '{}', 'answered', n > 1, '{"kind": "name", "quote": "Someone else"}'
    from generate_series(2, 5) n;
select is(pg_temp.broken(), '{clarifications_per_part,follow_ups_in_a_row,question_has_basis,questions_per_part}', 'too many questions are found');
update public.questions set text = 'what IS it' where sequence = 3;
select ok('question_not_repeated' = any (pg_temp.broken()), 'the same question twice is found');
update public.questions set status = 'unanswered' where sequence = 1;
select ok(not 'question_not_repeated' = any (pg_temp.broken()), 'unless nobody answered the first one');
update public.discovery_sessions set max_questions = 4;
select ok('questions_in_total' = any (pg_temp.broken()), 'and so is one above the total');
insert into public.findings (id, project_id, item, classification, statement) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a2', 'definition.overview', 'INFERRED', 'It sells vegetables');
select ok('line_has_evidence' = any (pg_temp.broken()), 'a line without evidence is found');
insert into public.responses (id, project_id, question_id, author_id, original_text, idempotency_key)
  select '00000000-0000-0000-0000-0000000000e1', project_id, id, '00000000-0000-0000-0000-00000000000a', 'We sell fruit', gen_random_uuid()
    from public.questions where sequence = 1;
insert into public.finding_evidence (project_id, finding_id, response_id, kind, quote) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000e1', 'written', 'vegetables');
select ok('evidence_is_real' = any (pg_temp.broken()) and not 'line_has_evidence' = any (pg_temp.broken()), 'words nobody said are found');
update public.finding_evidence set quote = 'sell fruit';
select ok(not 'evidence_is_real' = any (pg_temp.broken()), 'their own words are fine');
update public.findings set classification = 'CLIENT_CONFIRMED', approved_by = gen_random_uuid(), approved_at = now(), approved_version = 1;
select ok('confirmed_by_owner' = any (pg_temp.broken()), 'an approval by someone else is found');
set local session_replication_role = origin;
set local role service_role;
select ok(pg_temp.trace(4), 'a broken rule does not stop the record');
select is((select found from public.ai_checks where rule = 'confirmed_by_owner' and not passed), 1, 'which says what broke');
reset role;

delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select is((select count(*)::int from public.ai_traces) + (select count(*)::int from public.ai_checks), 0, 'deleting an account removes all of it');
select * from finish();
rollback;
