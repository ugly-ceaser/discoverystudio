begin;
select plan(4);

select table_privs_are('public', 'discovery_starts', 'service_role', array['SELECT', 'INSERT'],
  'the server can only read and add starts');
select table_privs_are('public', 'enquiries', 'service_role', array['SELECT', 'INSERT'],
  'the server can only read and add questions');
select ok(has_column_privilege('service_role', 'public.enquiries', 'sent_at', 'UPDATE'),
  'the server can mark a question as sent');
select ok(not has_column_privilege('service_role', 'public.enquiries', 'message', 'UPDATE'),
  'the server cannot rewrite a question');

select * from finish();
rollback;
