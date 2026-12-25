-- What a document costs, set by admins. The newest row is the price, and the older ones
-- stay. A payment keeps its own price, so nothing that was started ever changes.
create table public.prices (
  id bigint generated always as identity primary key,
  usd_cents int not null check (usd_cents between 100 and 10000),
  created_at timestamptz not null default now()
);
insert into public.prices (usd_cents) values (800);
create trigger prices_locked before update or delete on public.prices
  for each row execute function private.reject_change();
alter table public.prices enable row level security;
revoke all on public.prices from anon, authenticated, service_role;
grant select on public.prices to service_role;

alter table public.admin_actions
  drop constraint admin_actions_action_check,
  add constraint admin_actions_action_check
    check (action in ('reopen_discovery', 'resend_document', 'open_project', 'set_price'));

-- p_from is the price the admin saw, so that two admins cannot undo each other unseen.
create function public.admin_set_price(
  p_admin uuid, p_email text, p_from int, p_to int, p_reason text
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_now int;
begin
  -- One change at a time. Reading the price goes on meanwhile.
  lock table public.prices in share row exclusive mode;
  select p.usd_cents into v_now from public.prices p order by p.id desc limit 1;
  if v_now is distinct from p_from then
    return 'stale';
  end if;
  if v_now = p_to then
    return 'same';
  end if;
  insert into public.prices (usd_cents) values (p_to);
  insert into public.admin_actions (admin_id, admin_email, action, reason, detail)
    values (p_admin, p_email, 'set_price', coalesce(p_reason, ''),
      jsonb_build_object('from', v_now, 'to', p_to));
  return 'ok';
end;
$$;
revoke execute on function public.admin_set_price(uuid, text, int, int, text)
  from public, anon, authenticated;
grant execute on function public.admin_set_price(uuid, text, int, int, text) to service_role;
