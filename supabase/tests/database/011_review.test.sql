begin;
create extension if not exists pgtap with schema extensions;
select plan(58);
delete from public.discovery_sessions;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com');
insert into public.discovery_starts (id, email, idea, ip_hash) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.com', 'Idea A', 'ip1');
insert into public.projects (id, owner_id, start_id, name, type, steps_done) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'A', 'website', 3);

create function pg_temp.p() returns uuid language sql as $$ select '00000000-0000-0000-0000-0000000000a2'::uuid $$;
create function pg_temp.a() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000000000a'::uuid $$;
create function pg_temp.b() returns uuid language sql as $$ select '00000000-0000-0000-0000-00000000000b'::uuid $$;
create function pg_temp.version() returns int language sql as $$ select version from public.discovery_sessions $$;
create function pg_temp.state() returns text language sql as $$ select state from public.discovery_sessions $$;
create function pg_temp.item(i text) returns text language sql as $$ select state from public.session_items where item = i $$;
create function pg_temp.line(words text) returns uuid language sql as $$ select id from public.findings where statement = words and not outdated $$;
create function pg_temp.lines(topic text) returns uuid[] language sql as $$
  select array_agg(id) from public.findings where not outdated and classification <> 'UNRESOLVED' and split_part(item, '.', 1) = topic
$$;
create function pg_temp.q(item text) returns jsonb language sql as $$
  select jsonb_build_object('category', split_part(item, '.', 1), 'item', item, 'text', 'About ' || item, 'suggestions', array['Yes', 'No'])
$$;
create function pg_temp.r(seq int) returns uuid language sql as $$
  select r.id from public.responses r join public.questions q on q.id = r.question_id
  where q.sequence = seq and not exists (select 1 from public.responses n where n.supersedes_id = r.id)
$$;
create function pg_temp.respond(answer text, chosen text[] default null) returns text language sql as $$
  select public.record_response(pg_temp.p(), pg_temp.a(), pg_temp.version(),
    (select id from public.questions where status = 'open'), 'answered', gen_random_uuid(), answer, chosen)
$$;
create function pg_temp.f(item text, class text, statement text, seq int, quote text) returns jsonb language sql as $$
  select jsonb_build_object('item', item, 'classification', class, 'statement', statement,
    'evidence', jsonb_build_array(jsonb_build_object('response', pg_temp.r(seq), 'kind', 'written', 'quote', quote)))
$$;
create function pg_temp.write(item text, words text, finding uuid default null, key uuid default gen_random_uuid(), who uuid default pg_temp.a()) returns text language sql as $$
  select public.write_line(pg_temp.p(), who, key, item, words, finding)
$$;
create function pg_temp.approve(topic text, seen uuid[] default null, who uuid default pg_temp.a()) returns text language sql as $$
  select public.approve_topic(pg_temp.p(), who, topic, coalesce(seen, pg_temp.lines(topic)))
$$;
create function pg_temp.finish(v int default null, who uuid default pg_temp.a()) returns text language sql as $$
  select public.approve_discovery(pg_temp.p(), who, coalesce(v, pg_temp.version()), '{"unsure": ["ship.a"]}')
$$;
grant execute on all functions in schema pg_temp to service_role;

select ok(not has_function_privilege('authenticated', f, 'execute') and not has_function_privilege('anon', f, 'execute'), 'clients cannot call ' || f)
  from unnest(array['public.hold_review(uuid,uuid)', 'public.settle_item(uuid,text)', 'public.close_settled_points(uuid)',
    'public.adopt_answers(uuid,uuid,uuid[])', 'public.finish_check(uuid,uuid,jsonb,jsonb)', 'public.retire_line(uuid,uuid,uuid)',
    'public.write_line(uuid,uuid,uuid,text,text,uuid)', 'public.approve_topic(uuid,uuid,text,uuid[])',
    'public.approve_discovery(uuid,uuid,int,jsonb)']) f;
select ok(not has_table_privilege('authenticated', 'public.discovery_approvals', 'insert, update, delete'), 'clients cannot write approvals');
select ok(not has_table_privilege('service_role', 'public.discovery_approvals', 'insert, update, delete'), 'nor can the server');
select ok(not has_column_privilege('service_role', 'public.findings', c, 'update'), 'the server cannot change ' || c)
  from unnest(array['classification', 'approved_by', 'statement']) c;

set local role service_role;
select is(public.start_interview(pg_temp.p(), pg_temp.a(), 2, '{"total": 9, "category": 3, "categories": {}, "clarifications": 2}', pg_temp.q('pay.a')), 'ok', 'an interview starts');
select is(pg_temp.write('pay.a', 'Too soon'), 'stale', 'nothing can be written before the review');
select is(pg_temp.respond('We take cards. We never take cards.'), 'ok', 'an answer is saved');
select is(public.settle_turn(pg_temp.p(), pg_temp.a(), pg_temp.version(), pg_temp.r(1), '{"pay.a": "covered"}', jsonb_build_object('skips', '[]'::jsonb, 'findings', jsonb_build_array(
  pg_temp.f('pay.a', 'INFERRED', 'They take cards', 1, 'We take cards'),
  pg_temp.f('pay.a', 'UNRESOLVED', 'Old doubt', 1, 'cards'))), pg_temp.q('look.a')), 'ok', 'a turn is finished');
select is(pg_temp.respond('Blue, please', array['Yes']), 'ok', 'an answer is saved');
select is(public.settle_turn(pg_temp.p(), pg_temp.a(), pg_temp.version(), pg_temp.r(2), '{"look.a": "answered"}', '{"findings": [], "skips": []}'), 'ok', 'a turn is finished');
select is(pg_temp.state(), 'review', 'the interview ends in the review');

-- Getting the review ready.
select is(public.adopt_answers(pg_temp.p(), pg_temp.b(), array[pg_temp.r(2)]), 'stale', 'only the owner''s page can prepare it');
select is(public.adopt_answers(pg_temp.p(), pg_temp.a(), array[pg_temp.r(1), pg_temp.r(2)]), 'ok', 'unread answers become lines');
select is(public.adopt_answers(pg_temp.p(), pg_temp.a(), array[pg_temp.r(2)]), 'ok', 'twice is harmless');
select results_eq($$select statement, source, classification from public.findings where source = 'answer'$$,
  $$values (E'Yes\nBlue, please', 'answer', 'INFERRED')$$, 'once, word for word, and still to be approved');
select is((select array_agg(kind order by kind) from public.finding_evidence where response_id = pg_temp.r(2)), array['chosen', 'written'], 'what they chose stays apart from what they wrote');
select is(public.finish_check(pg_temp.p(), pg_temp.a(), '{"pay.a": "conflict"}', jsonb_build_object('skips', '[]'::jsonb, 'findings', jsonb_build_array(
  pg_temp.f('pay.a', 'UNRESOLVED', 'Cards or not?', 1, 'We take cards')))), 'ok', 'the comparison is saved');
select ok(pg_temp.line('Old doubt') is null, 'a doubt that a later answer cleared up is closed');
select is(public.finish_check(pg_temp.p(), pg_temp.a(), '{"pay.a": "conflict"}', jsonb_build_object('skips', '[]'::jsonb, 'findings', jsonb_build_array(
  pg_temp.f('pay.a', 'UNRESOLVED', 'Again', 1, 'We take cards')))), 'ok', 'a second comparison');
select ok(pg_temp.line('Again') is null, 'adds nothing');

-- Correcting.
select is(pg_temp.write('pay.a', 'We take cash', pg_temp.line('They take cards'), who => pg_temp.b()), 'stale', 'nobody else can correct a line');
select is(pg_temp.write('look.a', 'We take cash', pg_temp.line('They take cards')), 'stale', 'a line stays with its item');
create temp table keep as select pg_temp.line('They take cards') as old, gen_random_uuid() as key;
select is(pg_temp.write('pay.a', 'We take cash', (select old from keep), (select key from keep)), 'ok', 'the client corrects a line');
select is(pg_temp.write('pay.a', 'We take cash', (select old from keep), (select key from keep)), 'ok', 'sending it twice');
select is((select count(*)::int from public.findings where statement = 'We take cash'), 1, 'saves it once');
select results_eq($$select f.version, f.source, f.classification, e.quote, f.replaces_id = (select old from keep) from public.findings f join public.finding_evidence e on e.finding_id = f.id where statement = 'We take cash'$$,
  $$values (2, 'client', 'INFERRED', 'We take cash', true)$$, 'as a new version, with their words as evidence');
select is((select outdated and removed_by = pg_temp.a() from public.findings where id = (select old from keep)), true, 'the old one is kept, but no longer counts');
select ok(pg_temp.line('Cards or not?') is null, 'and the contradiction it was part of is gone');
select is(pg_temp.item('pay.a'), 'covered', 'so the item is clear');

-- Something new about an item nobody asked about, taken out again.
select is(pg_temp.write('ship.a', 'We post it'), 'ok', 'the client adds something');
select is(public.retire_line(pg_temp.p(), pg_temp.b(), pg_temp.line('We post it')), 'stale', 'nobody else can take it out');
select is(public.retire_line(pg_temp.p(), pg_temp.a(), pg_temp.line('We post it')), 'ok', 'the client can');
select is(pg_temp.item('ship.a'), 'unresolved', 'and the item is open again');

-- Approving topic by topic.
select is(pg_temp.finish(), 'stale', 'the whole cannot be approved before its topics');
select is(pg_temp.approve('pay', who => pg_temp.b()), 'stale', 'nobody else can approve');
select is(pg_temp.approve('pay', (select array_agg(old) from keep)), 'stale', 'nor can a page that shows an old line');
select is(pg_temp.approve('pay', '{}'), 'stale', 'or none');
select is(pg_temp.approve('pay'), 'ok', 'the owner approves what they see');
select results_eq($$select classification, approved_by, approved_version from public.findings where statement = 'We take cash'$$,
  $$values ('CLIENT_CONFIRMED', pg_temp.a(), 2)$$, 'with their name and the exact version');
select is(pg_temp.approve('look'), 'ok', 'the other topic too');

-- Approving the whole.
select is(pg_temp.finish(pg_temp.version() - 1), 'stale', 'an old page cannot approve the whole');
select is(pg_temp.finish(), 'ok', 'the current one can');
select results_eq($$select version, approved_by, cardinality(findings), open_points from public.discovery_approvals$$,
  $$values (1, pg_temp.a(), 2, '{"unsure": ["ship.a"]}'::jsonb)$$, 'and what was approved is on record');
select is(pg_temp.state(), 'approved', 'discovery is approved');
select is(pg_temp.write('pay.a', 'Cards after all', pg_temp.line('We take cash')), 'ok', 'a later change');
select is(pg_temp.state(), 'review', 'needs approval again');
select is(pg_temp.finish(), 'stale', 'of the changed topic first');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b"}';
select is((select count(*)::int from public.discovery_approvals), 0, 'nobody else sees the approval');
reset role;

select * from finish();
rollback;
