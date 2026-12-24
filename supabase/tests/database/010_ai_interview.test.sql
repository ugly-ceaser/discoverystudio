begin;
create extension if not exists pgtap with schema extensions;
select plan(39);
delete from public.discovery_sessions;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com');
insert into public.discovery_starts (id, email, idea, ip_hash) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.com', 'Idea A', 'ip1');
insert into public.projects (id, owner_id, start_id, name, type, steps_done) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'A', 'website', 3);

create function pg_temp.version() returns int language sql as $$ select version from public.discovery_sessions $$;
create function pg_temp.latest(seq int) returns uuid language sql as $$
  select r.id from public.responses r join public.questions q on q.id = r.question_id
  where q.sequence = seq and not exists (select 1 from public.responses n where n.supersedes_id = r.id)
$$;
create function pg_temp.q(item text, multiple boolean default true) returns jsonb language sql as $$
  select jsonb_build_object('category', split_part(item, '.', 1), 'item', item, 'text', 'About ' || item, 'why', 'Because',
    'suggestions', array['Yes', 'No'], 'details', array['It does', 'It does not'], 'multiple', multiple, 'source', 'ai')
$$;
create function pg_temp.respond(answer text, chosen text[] default null) returns text language sql as $$
  select public.record_response('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', pg_temp.version(),
    (select id from public.questions where status = 'open'), 'answered', gen_random_uuid(), answer, chosen)
$$;
create function pg_temp.finding(kind text, quote text, class text default 'INFERRED') returns jsonb language sql as $$
  select jsonb_build_object('findings', jsonb_build_array(jsonb_build_object('item', 'pay.a', 'classification', class, 'statement', 'They take cards',
    'evidence', jsonb_build_array(jsonb_build_object('response', pg_temp.latest(1), 'kind', kind, 'quote', quote)))), 'skips', '[]'::jsonb)
$$;
create function pg_temp.settle(learned jsonb, next jsonb default null, items jsonb default '{"pay.a": "covered", "look.a": "covered"}') returns text language sql as $$
  select public.settle_turn('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', pg_temp.version(), pg_temp.latest(1), items, learned, next)
$$;
create function pg_temp.claim(owner text default 'a') returns text language sql as $$
  select public.claim_turn('00000000-0000-0000-0000-0000000000a2', ('00000000-0000-0000-0000-00000000000' || owner)::uuid)
$$;
grant execute on all functions in schema pg_temp to service_role;

select ok(not has_function_privilege('authenticated', f, 'execute'), 'clients cannot call ' || f)
  from unnest(array['public.save_learned(uuid,uuid,jsonb,jsonb)', 'public.settle_turn(uuid,uuid,int,uuid,jsonb,jsonb,jsonb)',
    'public.learn_from_edit(uuid,uuid,uuid,jsonb,jsonb)', 'public.claim_turn(uuid,uuid)', 'public.reopen_category(uuid,uuid,text)']) f;
select ok(not has_table_privilege('authenticated', 'public.' || t, 'insert, update, delete'), 'clients cannot change ' || t)
  from unnest(array['findings', 'finding_evidence', 'category_skips']) t;
select ok(not has_column_privilege('service_role', 'public.findings', 'classification', 'update'), 'the server cannot confirm a finding');

set local role service_role;
select is(public.start_interview('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', 3,
  '{"total": 9, "category": 3, "categories": {}, "clarifications": 2}', pg_temp.q('pay.a', false)), 'ok', 'an interview starts');
select is((select option_details from public.questions), array['It does', 'It does not'], 'each option keeps its explanation');
select throws_ok($$select pg_temp.respond(null, array['Yes', 'No'])$$, '23514', 'this question takes one choice', 'a single choice stays single');
select is(pg_temp.respond('We take cards. No shipping.', array['Yes']), 'ok', 'one choice with words is fine');

-- Evidence must be real.
select throws_ok($$select pg_temp.settle(pg_temp.finding('written', 'We take cash'))$$, '23514', 'the quote is not in that response', 'an invented quote is refused');
select throws_ok($$select pg_temp.settle(pg_temp.finding('chosen', 'No'))$$, '23514', 'the quote is not in that response', 'so is an option they did not choose');
select throws_ok($$select pg_temp.settle(pg_temp.finding('written', 'We take cards', 'CLIENT_CONFIRMED'))$$, '23514', 'only the client can confirm a finding', 'AI cannot confirm its own reading');
select throws_ok($$select pg_temp.settle('{"findings": [{"item": "pay.a", "classification": "INFERRED", "statement": "x", "evidence": []}], "skips": []}')$$, '23514', 'a finding needs evidence', 'nothing is saved without evidence');
select is((select state from public.discovery_sessions), 'thinking', 'and a refused turn changes nothing');

-- A turn that stopped halfway.
select is(pg_temp.claim('b'), 'stale', 'nobody can claim another person''s turn');
select is(pg_temp.claim(), 'busy', 'a turn in progress cannot be claimed');
update public.discovery_sessions set turn_started_at = now() - interval '1 minute';
select is(pg_temp.claim(), 'ok', 'a stuck one can');
select is(pg_temp.claim(), 'busy', 'by one page only');

select is(pg_temp.settle(
  pg_temp.finding('written', 'We take cards') || '{"skips": [{"category": "ship", "reason": "Nothing is shipped", "kind": "written", "quote": "No shipping"}]}',
  pg_temp.q('look.b')), 'ok', 'a turn saves what it learned');
select is((select classification || starts_at from public.findings f join public.finding_evidence e on e.finding_id = f.id), 'INFERRED1', 'as an interpretation, with the place of the quote');
select is((select status from public.category_skips), 'active', 'a topic can be left out with evidence');
select is(pg_temp.claim(), 'stale', 'there is nothing left to claim');
reset role;

-- Only the client's approval confirms, even for the database owner.
select throws_ok($$update public.findings set classification = 'CLIENT_CONFIRMED'$$, '23514', null, 'a finding needs approval to be confirmed');
select throws_ok($$update public.findings set classification = 'CLIENT_CONFIRMED', approved_by = '00000000-0000-0000-0000-00000000000b', approved_at = now(), approved_version = 1$$, '23514', null, 'by the client, not by someone else');
select throws_ok($$update public.findings set classification = 'CLIENT_CONFIRMED', approved_by = '00000000-0000-0000-0000-00000000000a', approved_at = now(), approved_version = 2$$, '23514', null, 'for this exact version');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b"}';
select is((select count(*)::int from public.category_skips), 0, 'nobody else sees what was left out');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a"}';
select is((select count(*)::int from public.category_skips), 1, 'the client does');
reset role;

-- Changing an answer undoes what rested on it.
set local role service_role;
create temp table old_response as select pg_temp.latest(1) as id;
select is(public.revise_response('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a',
  (select id from public.questions where sequence = 1), 'answered', gen_random_uuid(), '{"pay.a": "answered"}', pg_temp.latest(1), 'Cash only'), 'ok', 'an answer is changed');
select ok((select outdated from public.findings), 'its findings are out of date');
select is((select status from public.category_skips), 'outdated', 'and the topic is no longer left out');
select is((select state from public.session_items where item = 'look.a'), 'open', 'other items it covered are open again');
select is((select state from public.session_items where item = 'pay.a'), 'answered', 'and its own item has a new answer');
select is(public.learn_from_edit('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', (select id from old_response), '{}', '{"findings": [], "skips": []}'), 'stale', 'nothing is learned from the old answer');
select is(public.learn_from_edit('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', pg_temp.latest(1), '{"pay.a": "covered"}',
  '{"findings": [], "skips": [{"category": "ship", "reason": "Cash", "kind": "written", "quote": "Cash"}]}'), 'ok', 'only from the new one');
select is(public.reopen_category('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', 'ship'), 'ok', 'the client can bring a topic back');
reset role;

select * from finish();
rollback;
