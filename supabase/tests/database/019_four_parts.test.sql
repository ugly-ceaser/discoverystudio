begin;
create extension if not exists pgtap with schema extensions;
select plan(24);
delete from public.discovery_sessions;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@example.com');
insert into public.discovery_starts (id, email, idea, ip_hash) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.com', 'Fresh vegetables to your door', 'ip1');
insert into public.projects (id, owner_id, start_id, name, company, type, steps_done) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'GreenBasket', 'Green Ltd', 'website', 3);

create function pg_temp.q(item text, basis jsonb default '{"kind": "name", "quote": "GreenBasket"}', category text default null) returns jsonb language sql as $$
  select jsonb_build_object('category', coalesce(category, split_part(item, '.', 1)), 'item', item, 'text', 'About ' || item || '?', 'why', 'Because', 'suggestions', array['Yes', 'No'], 'basis', basis)
$$;
create function pg_temp.session() returns public.discovery_sessions language sql as $$
  select * from public.discovery_sessions where project_id = '00000000-0000-0000-0000-0000000000a2'
$$;
create function pg_temp.start(limits jsonb, next jsonb default pg_temp.q('definition.overview')) returns text language sql as $$
  select public.start_interview('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', 4, limits, next)
$$;
create function pg_temp.agreed() returns jsonb language sql as $$
  select '{"total": 20, "category": 0, "categories": {"definition": 4, "scope": 5, "functions": 8, "done": 3}, "clarifications": 2}'::jsonb
$$;
create function pg_temp.turn(next jsonb) returns text language sql as $$
  select public.record_response('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a',
    (pg_temp.session()).version, (select id from public.questions where status = 'open'), 'answered', gen_random_uuid(), 'We deliver by bike', array['Yes'])
    || public.finish_turn('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', (pg_temp.session()).version, '{}', next)
$$;
create function pg_temp.said(kind text, quote text) returns jsonb language sql as $$
  select jsonb_build_object('kind', kind, 'quote', quote, 'response', (select id from public.responses order by created_at limit 1))
$$;
grant execute on all functions in schema pg_temp to service_role;
set local role service_role;

select throws_ok($$select pg_temp.start(pg_temp.agreed() || '{"total": 40}')$$, '23514', 'an interview starts with the agreed limits', 'no interview starts with 40 questions');
select throws_ok($$select pg_temp.start(jsonb_set(pg_temp.agreed(), '{categories,functions}', '12'))$$, '23514', null, 'or with more for one part');
select throws_ok($$select pg_temp.start(pg_temp.agreed() || '{"category": 5}')$$, '23514', null, 'or with an allowance outside the four parts');
select throws_ok($$select pg_temp.start(pg_temp.agreed() || '{"clarifications": 9}')$$, '23514', null, 'or with more clarifications');
select throws_ok($$select pg_temp.start(pg_temp.agreed(), pg_temp.q('definition.overview', null))$$, '23514', 'a question must come from what the client said', 'the first question needs a reason');
select throws_ok($$select pg_temp.start(pg_temp.agreed(), pg_temp.q('definition.overview', '{"kind": "idea", "quote": "loyalty points"}'))$$, '23514', null, 'and nobody can make one up');
select is(pg_temp.start(pg_temp.agreed(), pg_temp.q('definition.overview', '{"kind": "idea", "quote": "Fresh vegetables"}')), 'ok', 'the description is a reason');
select is((select basis ->> 'quote' from public.questions), 'Fresh vegetables', 'which is kept with the question');

select throws_ok($$select pg_temp.turn(pg_temp.q('definition.problem', '{"kind": "written", "quote": "by car"}'))$$, '23514', null, 'words that nobody wrote are refused');
select throws_ok($$select pg_temp.turn(pg_temp.q('definition.problem', '{"kind": "guess", "quote": "GreenBasket"}'))$$, '23514', null, 'and so is any other kind of reason');
select throws_ok($$select pg_temp.turn(pg_temp.q('functions.features', category => 'definition'))$$, '23514', 'that item is in another part', 'an item cannot use another part''s allowance');
select throws_ok($$select pg_temp.turn(pg_temp.q('payments.taken'))$$, '23514', 'no questions left in this category', 'there is no fifth part');
select is(pg_temp.turn(pg_temp.q('definition.overview')), 'okok', 'one follow-up');
select is(pg_temp.turn(pg_temp.q('definition.overview', pg_temp.said('written', 'by bike'))), 'okok', 'two, from the client''s own words');
select throws_ok($$select pg_temp.turn(pg_temp.q('definition.overview'))$$, '23514', null, 'never three');
select is(pg_temp.turn(pg_temp.q('definition.problem', pg_temp.said('chosen', 'Yes'))), 'okok', 'a choice is a reason too');
select throws_ok($$select pg_temp.turn(pg_temp.q('definition.audience'))$$, '23514', 'no questions left in this category', 'the first part ends after four');
select is(pg_temp.turn(pg_temp.q('scope.journeys')), 'okok', 'the next one goes on');
select is((pg_temp.session()).question_count, 5, 'and all of them count');
select ok((pg_temp.session()).paced, 'the clock runs');

select is(public.steer_interview('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', (pg_temp.session()).version, 'pause')
  || public.steer_interview('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', (pg_temp.session()).version, 'resume'), 'okok', 'a pause');
select ok((pg_temp.session()).paced, 'changes nothing about that');
select is(public.steer_interview('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', (pg_temp.session()).version, 'finish')
  || public.steer_interview('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', (pg_temp.session()).version, 'resume', '{}', pg_temp.q('scope.design')), 'okok', 'a client can come back for more');
select ok(not (pg_temp.session()).paced, 'and then takes all the time they like');
reset role;
select * from finish();
rollback;
