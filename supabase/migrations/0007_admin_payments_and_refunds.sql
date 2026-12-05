-- 0007: admin view of all payments, and recording refunds.
--
-- What a refund does to access (decided by the project owner on 2026-12-05):
-- the admin chooses per refund. The refund form has a "remove access" option,
-- off by default. When it is on, the contact purchase is marked revoked and
-- every access check below ignores it. The purchase row itself is kept as a
-- record.
--
-- No payment provider is integrated yet, so recording a refund here sends no
-- money. It records a refund the admin has already paid back outside the app.
-- When the provider is integrated (build step 8), the refund call to the
-- provider runs first and this function records the result.
--
-- Rules the database enforces (the website, the mobile app and any other
-- client get the same answer):
--   * Only a 'succeeded' payment can be refunded (DW005 otherwise).
--   * One refund per payment, always the full amount, read from the payment
--     row. The amount never comes from the browser.
--   * A revoked purchase gives no access: has_contact_access (and so the
--     worker_contacts RLS policy), get_worker_contact, list_my_contacts and
--     start_contact_unlock all skip it.
--   * A customer whose access was removed can buy the contact again. The
--     unique (customer_id, worker_id) constraint becomes a partial unique
--     index over purchases that are not revoked. The payment integration
--     must use:  on conflict (customer_id, worker_id) where revoked_at is null
--
-- Error codes the app maps to messages:
--   42501  not an admin       P0002  payment not found
--   DW005  payment cannot be refunded (not 'succeeded')
--   23514  reason or reference empty or too long

-- ---------------------------------------------------------------------------
-- Contact purchases: revocation.
-- ---------------------------------------------------------------------------

alter table public.contact_purchases
  add column revoked_at  timestamptz,
  add column revoked_by  uuid references public.profiles (id) on delete set null,
  add constraint contact_purchases_revoked_by_needs_time
    check (revoked_at is not null or revoked_by is null);

comment on column public.contact_purchases.revoked_at is
  'Set when an admin removes access while recording a refund. A revoked purchase gives no access.';

comment on table public.contact_purchases is
  'Rows exist only for verified payments. A refund keeps the row; access ends only if the admin chose to revoke it (revoked_at).';

alter table public.contact_purchases
  drop constraint contact_purchases_customer_worker_key;

-- Still at most one live purchase per customer and worker, so a customer is
-- never charged twice for access they have.
create unique index contact_purchases_live_customer_worker_key
  on public.contact_purchases (customer_id, worker_id)
  where revoked_at is null;

-- ---------------------------------------------------------------------------
-- Refunds: one per payment. Admins only.
-- ---------------------------------------------------------------------------

create table public.refunds (
  id                  uuid primary key default gen_random_uuid(),
  payment_id          uuid not null unique references public.payments (id) on delete restrict,
  -- Always the payment's full amount, copied by admin_record_refund.
  amount_santim       integer not null check (amount_santim > 0),
  reason              text not null check (char_length(reason) between 1 and 500),
  -- How the money went back, for example a bank transfer reference. Optional.
  external_reference  text check (char_length(external_reference) between 1 and 200),
  revoked_access      boolean not null default false,
  recorded_by         uuid references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now()
);

comment on table public.refunds is
  'Refunds recorded by admins. revoked_access says whether the admin removed the customer''s access to the contact.';

alter table public.refunds enable row level security;

revoke all on public.refunds from anon, authenticated;
grant select on public.refunds to authenticated;

-- Written only through admin_record_refund (security definer), so no insert,
-- update or delete policy.
create policy "refunds: admins read"
  on public.refunds for select to authenticated
  using ((select public.is_admin()));

-- Status filter on the admin payments list.
create index payments_status_created_idx on public.payments (status, created_at desc);

-- ---------------------------------------------------------------------------
-- Access checks: skip revoked purchases. Signatures unchanged, so the grants
-- from earlier migrations stay.
-- ---------------------------------------------------------------------------

create or replace function public.has_contact_access(p_worker_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.contact_purchases
    where customer_id = (select auth.uid())
      and worker_id = p_worker_id
      and revoked_at is null
  );
$$;

-- Same as 0006, except that a revoked purchase does not count as unlocked.
create or replace function public.start_contact_unlock(p_worker_id uuid)
returns table (status text, price_santim integer)
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_price integer;
  v_verification text;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in to unlock a contact.' using errcode = '42501';
  end if;

  -- Reads the caller's own row through RLS (disabled_at is granted in 0006).
  if exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.disabled_at is not null
  ) then
    return query select 'account_disabled'::text, null::integer;
    return;
  end if;

  -- 20 unlock attempts per account per hour.
  if not private.consume_rate_limit('contact_unlock', 20, interval '1 hour') then
    return query select 'rate_limited'::text, null::integer;
    return;
  end if;

  -- Reads through RLS: only public workers are visible to customers.
  select w.unlock_price_santim, w.verification_status
    into v_price, v_verification
  from public.workers w
  where w.id = p_worker_id;

  -- Already bought: access is permanent, even if the profile was later
  -- hidden, unless an admin revoked it with a refund.
  if exists (
    select 1 from public.contact_purchases cp
    where cp.customer_id = (select auth.uid())
      and cp.worker_id = p_worker_id
      and cp.revoked_at is null
  ) then
    return query select 'already_unlocked'::text, null::integer;
    return;
  end if;

  if v_price is null or v_verification in ('rejected', 'suspended') then
    return query select 'not_available'::text, null::integer;
    return;
  end if;

  return query select 'payments_unavailable'::text, v_price;
end;
$$;

-- Same as 0003, except that revoked purchases are left out.
create or replace function public.list_my_contacts(p_limit integer default 20, p_offset integer default 0)
returns table (
  worker_id     uuid,
  display_name  text,
  profession    text,
  location      text,
  is_listed     boolean,
  unlocked_at   timestamptz,
  phone_e164    text,
  total_count   bigint
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'Sign in to view your contacts.' using errcode = '42501';
  end if;

  if not private.consume_rate_limit('contact_read', 300, interval '1 hour') then
    raise exception 'Too many contact views. Try again later.' using errcode = 'PT429';
  end if;

  return query
  select
    w.id,
    w.display_name,
    w.profession,
    w.location,
    w.is_listed,
    cp.created_at,
    wc.phone_e164,
    count(*) over ()
  from public.contact_purchases cp
  join public.workers w on w.id = cp.worker_id
  left join public.worker_contacts wc on wc.worker_id = cp.worker_id
  where cp.customer_id = v_user
    and cp.revoked_at is null
  order by cp.created_at desc, cp.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin customer pages (0006): count and flag live purchases only.
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_customers(
  p_search  text default null,
  p_status  text default null,
  p_limit   integer default 20,
  p_offset  integer default 0
)
returns table (
  id               uuid,
  full_name        text,
  email            text,
  created_at       timestamptz,
  last_sign_in_at  timestamptz,
  disabled_at      timestamptz,
  purchase_count   bigint,
  total_count      bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_pattern text := case
    when nullif(btrim(p_search), '') is null then null
    else '%' || replace(replace(replace(left(btrim(p_search), 80), '\', '\\'), '%', '\%'), '_', '\_') || '%'
  end;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return query
  select
    p.id,
    p.full_name,
    u.email::text,
    p.created_at,
    u.last_sign_in_at,
    p.disabled_at,
    (select count(*) from public.contact_purchases cp
      where cp.customer_id = p.id and cp.revoked_at is null),
    count(*) over ()
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.role = 'customer'
    and (v_pattern is null or p.full_name ilike v_pattern or u.email ilike v_pattern)
    and (
      nullif(p_status, '') is null
      or (p_status = 'active' and p.disabled_at is null)
      or (p_status = 'disabled' and p.disabled_at is not null)
    )
  order by p.created_at desc, p.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

create or replace function public.admin_get_customer(p_id uuid)
returns table (
  id                uuid,
  full_name         text,
  email             text,
  created_at        timestamptz,
  last_sign_in_at   timestamptz,
  disabled_at       timestamptz,
  disabled_reason   text,
  disabled_by_name  text,
  purchase_count    bigint,
  payment_count     bigint,
  paid_santim       bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return query
  select
    p.id,
    p.full_name,
    u.email::text,
    p.created_at,
    u.last_sign_in_at,
    p.disabled_at,
    p.disabled_reason,
    a.full_name,
    (select count(*) from public.contact_purchases cp
      where cp.customer_id = p.id and cp.revoked_at is null),
    (select count(*) from public.payments pay where pay.customer_id = p.id),
    (select coalesce(sum(pay.amount_santim), 0)::bigint
       from public.payments pay
      where pay.customer_id = p.id and pay.status = 'succeeded')
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.profiles a on a.id = p.disabled_by
  where p.id = p_id and p.role = 'customer';
end;
$$;

create or replace function public.admin_list_customer_payments(
  p_customer_id uuid,
  p_limit       integer default 20,
  p_offset      integer default 0
)
returns table (
  payment_id          uuid,
  created_at          timestamptz,
  amount_santim       integer,
  status              text,
  provider            text,
  provider_reference  text,
  worker_id           uuid,
  worker_name         text,
  unlocked            boolean,
  total_count         bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return query
  select
    pay.id,
    pay.created_at,
    pay.amount_santim,
    pay.status,
    pay.provider,
    pay.provider_reference,
    w.id,
    w.display_name,
    exists (select 1 from public.contact_purchases cp
             where cp.payment_id = pay.id and cp.revoked_at is null),
    count(*) over ()
  from public.payments pay
  left join public.workers w on w.id = pay.worker_id
  where pay.customer_id = p_customer_id
  order by pay.created_at desc, pay.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_list_payments: every payment, newest first.
--   p_search  matches the provider reference, the customer's name or email,
--             or the worker's name (case-insensitive, literal text)
--   p_status  one payment status, or null for all
-- access: 'unlocked' | 'revoked' | 'none' (no purchase recorded)
-- total_count repeats the number of matches on every row.
-- Uses payments_created_idx (0004) and payments_status_created_idx (above).
-- The text search is not indexed; fine at this size.
-- ---------------------------------------------------------------------------

create function public.admin_list_payments(
  p_search  text default null,
  p_status  text default null,
  p_limit   integer default 20,
  p_offset  integer default 0
)
returns table (
  payment_id          uuid,
  created_at          timestamptz,
  amount_santim       integer,
  status              text,
  provider            text,
  provider_reference  text,
  customer_id         uuid,
  customer_name       text,
  customer_email      text,
  worker_id           uuid,
  worker_name         text,
  access              text,
  total_count         bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_pattern text := case
    when nullif(btrim(p_search), '') is null then null
    else '%' || replace(replace(replace(left(btrim(p_search), 80), '\', '\\'), '%', '\%'), '_', '\_') || '%'
  end;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return query
  select
    pay.id,
    pay.created_at,
    pay.amount_santim,
    pay.status,
    pay.provider,
    pay.provider_reference,
    c.id,
    c.full_name,
    u.email::text,
    w.id,
    w.display_name,
    case
      when cp.id is null then 'none'
      when cp.revoked_at is null then 'unlocked'
      else 'revoked'
    end,
    count(*) over ()
  from public.payments pay
  left join public.profiles c on c.id = pay.customer_id
  left join auth.users u on u.id = pay.customer_id
  left join public.workers w on w.id = pay.worker_id
  left join public.contact_purchases cp on cp.payment_id = pay.id
  where (nullif(p_status, '') is null or pay.status = p_status)
    and (
      v_pattern is null
      or pay.provider_reference ilike v_pattern
      or c.full_name ilike v_pattern
      or u.email ilike v_pattern
      or w.display_name ilike v_pattern
    )
  order by pay.created_at desc, pay.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

revoke execute on function public.admin_list_payments(text, text, integer, integer) from public, anon;
grant execute on function public.admin_list_payments(text, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- admin_get_payment: one payment with its customer, worker, contact purchase
-- and refund. No row if not found. No phone numbers.
-- ---------------------------------------------------------------------------

create function public.admin_get_payment(p_id uuid)
returns table (
  payment_id                uuid,
  created_at                timestamptz,
  updated_at                timestamptz,
  succeeded_at              timestamptz,
  refunded_at               timestamptz,
  amount_santim             integer,
  currency                  text,
  status                    text,
  provider                  text,
  provider_reference        text,
  customer_id               uuid,
  customer_name             text,
  customer_email            text,
  worker_id                 uuid,
  worker_name               text,
  purchase_created_at       timestamptz,
  purchase_revoked_at       timestamptz,
  refund_amount_santim      integer,
  refund_reason             text,
  refund_reference          text,
  refund_revoked_access     boolean,
  refund_recorded_by_name   text,
  refund_created_at         timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return query
  select
    pay.id,
    pay.created_at,
    pay.updated_at,
    pay.succeeded_at,
    pay.refunded_at,
    pay.amount_santim,
    pay.currency,
    pay.status,
    pay.provider,
    pay.provider_reference,
    c.id,
    c.full_name,
    u.email::text,
    w.id,
    w.display_name,
    cp.created_at,
    cp.revoked_at,
    r.amount_santim,
    r.reason,
    r.external_reference,
    r.revoked_access,
    a.full_name,
    r.created_at
  from public.payments pay
  left join public.profiles c on c.id = pay.customer_id
  left join auth.users u on u.id = pay.customer_id
  left join public.workers w on w.id = pay.worker_id
  left join public.contact_purchases cp on cp.payment_id = pay.id
  left join public.refunds r on r.payment_id = pay.id
  left join public.profiles a on a.id = r.recorded_by
  where pay.id = p_id;
end;
$$;

revoke execute on function public.admin_get_payment(uuid) from public, anon;
grant execute on function public.admin_get_payment(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- admin_record_refund: record a full refund of a succeeded payment and,
-- if p_revoke_access, remove the customer's access to the contact it bought.
-- All in one transaction; the payment row is locked, so two admins cannot
-- refund the same payment twice. Returns the refund id.
-- ---------------------------------------------------------------------------

create function public.admin_record_refund(
  p_payment_id     uuid,
  p_reason         text,
  p_reference      text default null,
  p_revoke_access  boolean default false
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_amount integer;
  v_refund_id uuid;
  v_revoke boolean := coalesce(p_revoke_access, false);
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  select pay.status, pay.amount_santim into v_status, v_amount
  from public.payments pay
  where pay.id = p_payment_id
  for update;
  if not found then
    raise exception 'Payment not found.' using errcode = 'P0002';
  end if;
  if v_status <> 'succeeded' then
    raise exception 'Only a paid payment can be refunded.' using errcode = 'DW005';
  end if;

  -- The check constraints reject an empty or too long reason or reference (23514).
  insert into public.refunds (payment_id, amount_santim, reason, external_reference, revoked_access, recorded_by)
  values (
    p_payment_id,
    v_amount,
    btrim(coalesce(p_reason, '')),
    nullif(btrim(p_reference), ''),
    v_revoke,
    (select auth.uid())
  )
  returning id into v_refund_id;

  update public.payments pay set
    status      = 'refunded',
    refunded_at = now()
  where pay.id = p_payment_id;

  if v_revoke then
    update public.contact_purchases cp set
      revoked_at = now(),
      revoked_by = (select auth.uid())
    where cp.payment_id = p_payment_id and cp.revoked_at is null;
  end if;

  return v_refund_id;
end;
$$;

revoke execute on function public.admin_record_refund(uuid, text, text, boolean) from public, anon;
grant execute on function public.admin_record_refund(uuid, text, text, boolean) to authenticated;
