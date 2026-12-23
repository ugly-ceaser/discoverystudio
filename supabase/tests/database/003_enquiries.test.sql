begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

delete from public.enquiries;

select ok(not has_table_privilege('anon', 'public.enquiries', 'select'), 'visitors cannot read enquiries');
select ok(not has_table_privilege('authenticated', 'public.enquiries', 'select'), 'users cannot read enquiries');
select ok(not has_function_privilege('anon', 'public.record_enquiry(text,text,text,text)', 'execute'), 'visitors cannot call the function');

set local role service_role;
select public.record_enquiry('A', 'a@example.com', 'Hi', 'ip1') from generate_series(1, 5);
select is(public.record_enquiry('A', 'a@example.com', 'Hi', 'ip1'), null, 'a 6th question from one connection is refused');
select isnt(public.record_enquiry('B', 'b@example.com', 'Hi', 'ip2'), null, 'other people are not affected');
select public.record_enquiry('C', 'c@example.com', 'Hi', 'c' || n) from generate_series(1, 54) n;
select is(public.record_enquiry('D', 'd@example.com', 'Hi', 'ip3'), null, 'the overall limit holds');
reset role;

select * from finish();
rollback;
