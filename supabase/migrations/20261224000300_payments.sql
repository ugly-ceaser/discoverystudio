-- One payment for one approved version of a PRD. The price is in dollars, and Paystack
-- charges the naira amount that was fixed when the payment started.
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  -- Ours, and the only thing that ties a Paystack payment to a document.
  reference text not null unique check (reference ~ '^ds-[0-9a-f]{32}$'),
  -- The record of a payment outlives what was paid for.
  project_id uuid references public.projects (id) on delete set null,
  document_id uuid references public.documents (id) on delete set null,
  user_id uuid references auth.users (id) on delete set null,
  version int not null,
  usd_cents int not null check (usd_cents > 0),
  -- Naira for one dollar.
  rate numeric not null check (rate > 0),
  -- In kobo.
  amount bigint not null check (amount > 0),
  currency text not null default 'NGN' check (currency = 'NGN'),
  -- False when it was made with a test key, so no money moved.
  live boolean not null,
  status text not null default 'started' check (status in ('started', 'failed', 'paid')),
  checkout_url text,
  provider_id text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  -- Sending the PDF. A second try waits until the first one had its time.
  email_tried_at timestamptz,
  emailed_at timestamptz,
  constraint paid_has_a_time check ((status = 'paid') = (paid_at is not null)),
  constraint emailed_after_payment check (emailed_at is null or status = 'paid')
);
create index payments_project on public.payments (project_id);
create index payments_document on public.payments (document_id);
create index payments_user on public.payments (user_id, created_at);
alter table public.payments enable row level security;
create policy "people read their own payments" on public.payments for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.payments from anon, authenticated, service_role;
grant select on public.payments to authenticated, service_role;

-- Records a payment before anybody is sent to Paystack.
create function public.start_payment(
  p_project uuid, p_user uuid, p_version int, p_reference text,
  p_usd_cents int, p_rate numeric, p_amount bigint, p_live boolean
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_document uuid;
begin
  -- One at a time for each project.
  perform 1 from public.projects p where p.id = p_project and p.owner_id = p_user for update;
  if not found then
    return 'stale';
  end if;
  select d.id into v_document from public.documents d
    where d.project_id = p_project and d.version = p_version;
  if not found then
    return 'stale';
  end if;
  if exists (
    select 1 from public.payments y
     where y.document_id = v_document and y.status = 'paid' and y.live = p_live
  ) then
    return 'paid';
  end if;
  if (select count(*) from public.payments y
       where y.user_id = p_user and y.created_at > now() - interval '1 hour') >= 20 then
    return 'limited';
  end if;
  insert into public.payments
    (reference, project_id, document_id, user_id, version, usd_cents, rate, amount, live)
    values (p_reference, p_project, v_document, p_user, p_version, p_usd_cents, p_rate, p_amount, p_live);
  return 'ok';
end;
$$;

create function public.save_checkout(p_reference text, p_url text) returns void
language sql security definer set search_path = '' as $$
  update public.payments y set checkout_url = p_url
   where y.reference = p_reference and y.status = 'started';
$$;

-- What Paystack said when our server asked. Only the exact amount, currency and mode count.
create function public.settle_payment(
  p_reference text, p_amount bigint, p_currency text, p_live boolean,
  p_provider_id text, p_paid_at timestamptz
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  y public.payments;
begin
  select * into y from public.payments x where x.reference = p_reference for update;
  if not found then
    return 'unknown';
  end if;
  if y.status = 'paid' then
    return 'ok';
  end if;
  if y.amount <> p_amount or y.currency <> p_currency or y.live <> p_live then
    return 'mismatch';
  end if;
  update public.payments x
     set status = 'paid', provider_id = p_provider_id, paid_at = coalesce(p_paid_at, now())
   where x.id = y.id;
  return 'ok';
end;
$$;

create function public.fail_payment(p_reference text) returns void
language sql security definer set search_path = '' as $$
  update public.payments y set status = 'failed' where y.reference = p_reference and y.status = 'started';
$$;

-- True for exactly one sender. If it never reports back, another may try after 2 minutes.
create function public.claim_delivery(p_reference text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.payments y set email_tried_at = now()
   where y.reference = p_reference and y.status = 'paid' and y.emailed_at is null
     and (y.email_tried_at is null or y.email_tried_at < now() - interval '2 minutes');
  return found;
end;
$$;

-- After a failure the next try may start at once.
create function public.finish_delivery(p_reference text, p_sent boolean) returns void
language sql security definer set search_path = '' as $$
  update public.payments y
     set emailed_at = case when p_sent then now() end,
         email_tried_at = case when p_sent then y.email_tried_at end
   where y.reference = p_reference and y.status = 'paid' and y.emailed_at is null;
$$;

revoke execute on function
  public.start_payment(uuid, uuid, int, text, int, numeric, bigint, boolean),
  public.save_checkout(text, text),
  public.settle_payment(text, bigint, text, boolean, text, timestamptz),
  public.fail_payment(text),
  public.claim_delivery(text),
  public.finish_delivery(text, boolean)
  from public, anon, authenticated;
grant execute on function
  public.start_payment(uuid, uuid, int, text, int, numeric, bigint, boolean),
  public.save_checkout(text, text),
  public.settle_payment(text, bigint, text, boolean, text, timestamptz),
  public.fail_payment(text),
  public.claim_delivery(text),
  public.finish_delivery(text, boolean)
  to service_role;
