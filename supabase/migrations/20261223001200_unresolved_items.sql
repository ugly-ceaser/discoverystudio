-- "unresolved": still not clear, and we have stopped asking. The review lists it.
alter table public.session_items
  drop constraint session_items_state_check,
  add constraint session_items_state_check check (state in ('open', 'answered', 'partly', 'unclear',
    'conflict', 'covered', 'unsure', 'not_applicable', 'skipped', 'unresolved'));

-- Which response a call was for, so a turn that starts again cannot call AI without end.
grant update (response_id) on public.ai_calls to service_role;
create index ai_calls_response on public.ai_calls (response_id);
