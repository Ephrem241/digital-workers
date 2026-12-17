-- 0013: checkout, and provider-neutral payment rules (spec 0009).
--
--   * No payment provider is chosen. payment_providers ships empty, so every
--     checkout answers 'payments_unavailable' and no payment can be created.
--   * A verified payment is recorded in one place, record_verified_payment,
--     whatever the provider. It checks the amount, the currency and test or
--     live mode, and it is safe to call twice for the same payment.
--   * Access (contact_purchases) is only ever created there, in the same
--     transaction that marks the payment succeeded.
--   * One open payment per customer and worker. Only the server closes it,
--     after asking the provider, because an old checkout link may still be
--     payable.
--   * Additive: start_contact_unlock and every existing signature keep
--     working. get_my_purchase gains two columns at the end.
--   * Nothing here returns a phone number.
--
-- Before applying, this must return no rows (the unique index needs it):
--   select customer_id, worker_id from public.payments
--   where status = 'pending' group by 1, 2 having count(*) > 1;

-- 1. Providers a customer can choose --------------------------------------------

create table public.payment_providers (
  code         text primary key check (code ~ '^[a-z0-9_]{2,40}$'),
  name         text not null check (char_length(name) between 1 and 60),
  description  text not null default '' check (char_length(description) <= 120),
  -- Test money must never unlock a live contact, so the mode is recorded on
  -- each payment and compared with what the provider reports.
  mode         text not null default 'test' check (mode in ('test', 'live')),
  is_enabled   boolean not null default false,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

comment on table public.payment_providers is
  'Payment methods offered at checkout. Enable one only after real test payments passed. Never store credentials here.';

alter table public.payment_providers enable row level security;

create trigger payment_providers_set_updated_at
  before update on public.payment_providers
  for each row execute function public.set_updated_at();

revoke all on public.payment_providers from anon, authenticated;
grant select on public.payment_providers to authenticated;

create policy "payment_providers: signed-in users read enabled"
  on public.payment_providers for select to authenticated
  using (is_enabled);

-- 2. Payments --------------------------------------------------------------------

alter table public.payments
  add column mode                     text not null default 'live' check (mode in ('test', 'live')),
  add column provider_transaction_id  text check (char_length(provider_transaction_id) between 1 and 200),
  add column received_santim          integer,
  add column issue                    text check (issue in (
    'amount_mismatch', 'currency_mismatch', 'mode_mismatch',
    'transaction_reused', 'duplicate_payment', 'recipient_missing'
  ));

comment on column public.payments.received_santim is
  'What the provider says was paid. Differs from amount_santim only with an issue.';
comment on column public.payments.issue is
  'Set when a verified payment needs an admin. Null for normal payments.';

create unique index payments_provider_transaction_key
  on public.payments (provider, provider_transaction_id)
  where provider_transaction_id is not null;

create unique index payments_open_customer_worker_key
  on public.payments (customer_id, worker_id)
  where status = 'pending';

-- 3. Read the checkout -----------------------------------------------------------

-- Always one row. A worker that is unknown, hidden, rejected or suspended
-- reads the same ('not_available', no details), unless the caller already
-- bought the contact or has an open payment for it.
create function public.get_checkout(p_worker_id uuid)
returns table (
  status text, price_santim integer, open_payment_id uuid, worker_id uuid,
  display_name text, profession text, location text, years_experience integer,
  photo_key text, verification_status text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
  v_status text;
  v_open uuid;
  v_public boolean;
  v_worker public.workers%rowtype;
begin
  if v_user is null then
    raise exception 'Sign in to unlock a contact.' using errcode = '42501';
  end if;

  select w.* into v_worker from public.workers w where w.id = p_worker_id;

  v_public := coalesce(
    v_worker.is_listed
    and v_worker.verification_status in ('pending', 'verified')
    and exists (select 1 from public.categories c where c.id = v_worker.category_id and c.is_active),
    false
  );

  select pay.id into v_open
  from public.payments pay
  where pay.customer_id = v_user and pay.worker_id = p_worker_id and pay.status = 'pending';

  if exists (
    select 1 from public.contact_purchases cp
    where cp.customer_id = v_user and cp.worker_id = p_worker_id and cp.revoked_at is null
  ) then
    v_status := 'already_unlocked';
    v_open := null;
  elsif v_open is not null then
    v_status := 'payment_in_progress';
  elsif not v_public then
    return query select 'not_available'::text, null::integer, null::uuid, null::uuid,
      null::text, null::text, null::text, null::integer, null::text, null::text;
    return;
  elsif exists (
    select 1 from public.profiles p where p.id = v_user and p.disabled_at is not null
  ) then
    v_status := 'account_disabled';
  elsif not exists (select 1 from public.payment_providers pp where pp.is_enabled) then
    v_status := 'payments_unavailable';
  else
    v_status := 'ready';
  end if;

  return query select
    v_status, v_worker.unlock_price_santim, v_open, v_worker.id,
    v_worker.display_name, v_worker.profession, v_worker.location,
    v_worker.years_experience, case when v_public then v_worker.photo_key end,
    v_worker.verification_status;
end;
$$;

-- 4. Start a payment -------------------------------------------------------------

-- Serialises starting and recording a payment for one customer and worker, so
-- a purchase cannot land between "not bought yet" and "new payment".
create function private.lock_contact_payment(p_customer_id text, p_worker_id uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  select pg_advisory_xact_lock(
    hashtextextended('contact_payment:' || coalesce(p_customer_id, '') || ':' || coalesce(p_worker_id::text, ''), 0)
  );
$$;

-- Creates one pending payment at the worker's current price. Returns one row:
--   created              payment_id is the new payment
--   payment_in_progress  payment_id is the payment already open
--   price_changed        price_santim is the new price; nothing was created
--   already_unlocked, not_available, payments_unavailable, rate_limited,
--   account_disabled     nothing was created
-- p_expected_santim is the price the customer saw. It is compared, never charged.
create function public.create_contact_payment(
  p_worker_id uuid,
  p_provider text,
  p_expected_santim integer
)
returns table (status text, payment_id uuid, price_santim integer)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
  v_price integer;
  v_mode text;
  v_id uuid;
begin
  if v_user is null then
    raise exception 'Sign in to unlock a contact.' using errcode = '42501';
  end if;

  perform public.ensure_profile();

  if exists (
    select 1 from public.profiles p where p.id = v_user and p.disabled_at is not null
  ) then
    return query select 'account_disabled'::text, null::uuid, null::integer;
    return;
  end if;

  -- Shared with start_contact_unlock: 20 attempts per account per hour.
  if not private.consume_rate_limit('contact_unlock', 20, interval '1 hour') then
    return query select 'rate_limited'::text, null::uuid, null::integer;
    return;
  end if;

  perform private.lock_contact_payment(v_user, p_worker_id);

  if exists (
    select 1 from public.contact_purchases cp
    where cp.customer_id = v_user and cp.worker_id = p_worker_id and cp.revoked_at is null
  ) then
    return query select 'already_unlocked'::text, null::uuid, null::integer;
    return;
  end if;

  select pay.id, pay.amount_santim into v_id, v_price
  from public.payments pay
  where pay.customer_id = v_user and pay.worker_id = p_worker_id and pay.status = 'pending';
  if found then
    return query select 'payment_in_progress'::text, v_id, v_price;
    return;
  end if;

  select pp.mode into v_mode
  from public.payment_providers pp
  where pp.code = p_provider and pp.is_enabled;
  if not found then
    return query select 'payments_unavailable'::text, null::uuid, null::integer;
    return;
  end if;

  select w.unlock_price_santim into v_price
  from public.workers w
  join public.categories c on c.id = w.category_id
  where w.id = p_worker_id
    and w.is_listed
    and w.verification_status in ('pending', 'verified')
    and c.is_active;
  if not found then
    return query select 'not_available'::text, null::uuid, null::integer;
    return;
  end if;

  if p_expected_santim is distinct from v_price then
    return query select 'price_changed'::text, null::uuid, v_price;
    return;
  end if;

  insert into public.payments (customer_id, worker_id, amount_santim, provider, provider_reference, mode)
  values (
    v_user, p_worker_id, v_price, p_provider,
    'DW-' || upper(left(replace(gen_random_uuid()::text, '-', ''), 20)), v_mode
  )
  returning id into v_id;

  return query select 'created'::text, v_id, v_price;
end;
$$;

-- 5. Record what the provider confirmed ------------------------------------------

-- Called only by server code with the service role, and only with values read
-- from the provider's own API (never from a redirect, a browser or an
-- unchecked webhook body). Returns:
--   recorded           access granted
--   already_recorded   this payment was recorded before; nothing changed
--   needs_review       stored with an issue for an admin
--   unknown_reference  no such payment; nothing was written
-- A verified success counts even after the payment was marked failed or
-- cancelled: the customer paid.
create function public.record_verified_payment(
  p_provider text,
  p_reference text,
  p_transaction_id text,
  p_amount_santim integer,
  p_currency text,
  p_mode text
)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_pay public.payments%rowtype;
  v_issue text;
  v_transaction text := nullif(btrim(p_transaction_id), '');
begin
  select * into v_pay from public.payments pay
  where pay.provider = p_provider and pay.provider_reference = p_reference;
  if not found then
    return 'unknown_reference';
  end if;

  -- Same order as create_contact_payment: the advisory lock, then the row.
  perform private.lock_contact_payment(v_pay.customer_id, v_pay.worker_id);
  select * into v_pay from public.payments pay where pay.id = v_pay.id for update;

  if v_pay.status in ('succeeded', 'refunded') then
    return 'already_recorded';
  end if;

  if p_currency is distinct from v_pay.currency then
    v_issue := 'currency_mismatch';
  elsif p_amount_santim is distinct from v_pay.amount_santim then
    v_issue := 'amount_mismatch';
  elsif p_mode is distinct from v_pay.mode then
    v_issue := 'mode_mismatch';
  elsif exists (
    select 1 from public.payments other
    where other.provider = p_provider
      and other.provider_transaction_id = v_transaction
      and other.id <> v_pay.id
  ) then
    v_issue := 'transaction_reused';
  end if;

  if v_issue is not null then
    update public.payments pay set
      status          = 'failed',
      received_santim = p_amount_santim,
      issue           = v_issue
    where pay.id = v_pay.id;
    return 'needs_review';
  end if;

  if v_pay.customer_id is null or v_pay.worker_id is null then
    v_issue := 'recipient_missing';
  else
    insert into public.contact_purchases (customer_id, worker_id, payment_id, price_santim)
    values (v_pay.customer_id, v_pay.worker_id, v_pay.id, v_pay.amount_santim)
    on conflict (customer_id, worker_id) where revoked_at is null do nothing;
    if not found then
      v_issue := 'duplicate_payment';
    end if;
  end if;

  update public.payments pay set
    status                  = 'succeeded',
    succeeded_at            = now(),
    provider_transaction_id = v_transaction,
    received_santim         = p_amount_santim,
    issue                   = v_issue
  where pay.id = v_pay.id;

  return case when v_issue is null then 'recorded' else 'needs_review' end;
end;
$$;

-- The provider says this payment was not paid. Only an open payment changes;
-- returns whether it did.
create function public.close_unpaid_payment(p_provider text, p_reference text, p_status text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_status is null or p_status not in ('failed', 'cancelled') then
    raise exception 'Unknown status.' using errcode = '22023';
  end if;

  update public.payments pay set status = p_status
  where pay.provider = p_provider
    and pay.provider_reference = p_reference
    and pay.status = 'pending';
  return found;
end;
$$;

-- 6. One purchase: whether an admin is looking at it, and the location -----------

drop function public.get_my_purchase(uuid);

create function public.get_my_purchase(p_payment_id uuid)
returns table (
  payment_id uuid, created_at timestamptz, amount_santim integer, currency text,
  status text, provider_reference text, worker_id uuid, display_name text,
  profession text, is_listed boolean, photo_key text, verification_status text,
  has_contact boolean, needs_review boolean, location text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
begin
  if v_user is null then
    raise exception 'Sign in to view your purchases.' using errcode = '42501';
  end if;

  return query
  select
    p.id, p.created_at, p.amount_santim, p.currency, p.status, p.provider_reference,
    w.id, w.display_name, w.profession, w.is_listed, w.photo_key, w.verification_status,
    exists (
      select 1 from public.contact_purchases cp
      where cp.payment_id = p.id and cp.customer_id = v_user and cp.revoked_at is null
    ),
    p.issue is not null and p.status <> 'refunded',
    w.location
  from public.payments p
  left join public.workers w on w.id = p.worker_id
  where p.id = p_payment_id
    and p.customer_id = v_user;
end;
$$;

-- 7. Grants ----------------------------------------------------------------------

revoke execute on function private.lock_contact_payment(text, uuid) from public, anon, authenticated;

revoke execute on function public.get_checkout(uuid) from public, anon;
grant execute on function public.get_checkout(uuid) to authenticated;
revoke execute on function public.create_contact_payment(uuid, text, integer) from public, anon;
grant execute on function public.create_contact_payment(uuid, text, integer) to authenticated;
revoke execute on function public.get_my_purchase(uuid) from public, anon;
grant execute on function public.get_my_purchase(uuid) to authenticated;

revoke execute on function public.record_verified_payment(text, text, text, integer, text, text)
  from public, anon, authenticated;
grant execute on function public.record_verified_payment(text, text, text, integer, text, text) to service_role;
revoke execute on function public.close_unpaid_payment(text, text, text) from public, anon, authenticated;
grant execute on function public.close_unpaid_payment(text, text, text) to service_role;
