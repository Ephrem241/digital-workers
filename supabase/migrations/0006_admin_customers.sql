-- 0006: admin management of customer accounts.
--
-- Admins can list customers, see one customer's purchases, and disable or
-- re-enable an account. The rules live here so the website, the mobile app
-- and any future admin tool get the same answer:
--   * A disabled account cannot start a new contact unlock
--     (start_contact_unlock answers 'account_disabled'). The payment
--     integration (build step 8) must check the same flag before creating a
--     payment.
--   * A disabled account keeps the contacts it already bought: AGENTS.md
--     requires that previously purchased contacts remain accessible, and
--     those numbers are already known to the customer.
--   * Only customer accounts can be disabled here, never admins (so an admin
--     cannot lock themselves or another admin out).
--   * Disabling does not sign the person out or block sign-in: that needs
--     the Supabase Auth admin API (service-role key), which the app never
--     uses. The block is on what the account can do.
--
-- Every admin function is SECURITY DEFINER, starts with an is_admin() check
-- and raises 42501 otherwise.
--
-- Error codes the app maps to messages:
--   42501  not an admin           P0002  customer not found
--   DW004  not a customer account (admins cannot be disabled)
--   23514  reason too long

-- ---------------------------------------------------------------------------
-- Profile columns for the disabled state.
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column disabled_at     timestamptz,
  add column disabled_reason text check (char_length(disabled_reason) <= 300),
  add column disabled_by     uuid references public.profiles (id) on delete set null,
  add constraint profiles_disabled_fields_together
    check (disabled_at is not null or (disabled_reason is null and disabled_by is null));

comment on column public.profiles.disabled_at is
  'Set by an admin. A disabled account cannot start new contact unlocks; bought contacts stay readable.';

-- Customers may read their own row, but not the admin's note or who wrote it.
-- Replace the table-wide select grant from 0001 with column grants.
revoke select on public.profiles from authenticated;
grant select (id, full_name, role, created_at, updated_at, disabled_at)
  on public.profiles to authenticated;

-- Admin customer list: newest first.
create index profiles_customers_created_idx
  on public.profiles (created_at desc)
  where role = 'customer';

-- ---------------------------------------------------------------------------
-- start_contact_unlock: same as 0002, plus the disabled-account check.
-- New status: 'account_disabled'.
-- ---------------------------------------------------------------------------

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

  -- Reads the caller's own row through RLS (disabled_at is granted above).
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

  -- Already bought: access is permanent, even if the profile was later hidden.
  if exists (
    select 1 from public.contact_purchases cp
    where cp.customer_id = (select auth.uid()) and cp.worker_id = p_worker_id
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

-- ---------------------------------------------------------------------------
-- admin_list_customers: one page of customer accounts, newest first.
--   p_search  matches name or email (case-insensitive, literal text)
--   p_status  'active' | 'disabled' | null for all
-- total_count repeats the number of matches on every row.
-- The email search is not indexed (auth.users); fine at this size.
-- ---------------------------------------------------------------------------

create function public.admin_list_customers(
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
    (select count(*) from public.contact_purchases cp where cp.customer_id = p.id),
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

revoke execute on function public.admin_list_customers(text, text, integer, integer) from public, anon;
grant execute on function public.admin_list_customers(text, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- admin_get_customer: one customer account with totals. No row if not found
-- or not a customer.
--   paid_santim  sum of succeeded payments (refunded ones not counted)
-- ---------------------------------------------------------------------------

create function public.admin_get_customer(p_id uuid)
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
    (select count(*) from public.contact_purchases cp where cp.customer_id = p.id),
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

revoke execute on function public.admin_get_customer(uuid) from public, anon;
grant execute on function public.admin_get_customer(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- admin_list_customer_payments: one customer's payments, newest first, with
-- the worker's name and whether the payment bought a contact. No phone numbers.
-- Uses payments_customer_created_idx (0002).
-- ---------------------------------------------------------------------------

create function public.admin_list_customer_payments(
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
    exists (select 1 from public.contact_purchases cp where cp.payment_id = pay.id),
    count(*) over ()
  from public.payments pay
  left join public.workers w on w.id = pay.worker_id
  where pay.customer_id = p_customer_id
  order by pay.created_at desc, pay.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

revoke execute on function public.admin_list_customer_payments(uuid, integer, integer) from public, anon;
grant execute on function public.admin_list_customer_payments(uuid, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- admin_set_customer_disabled: disable (with an optional reason, at most 300
-- characters) or re-enable a customer account. Re-enabling clears the
-- reason. Disabling an already disabled account keeps the original time.
-- Returns the new disabled_at (null when enabled).
-- ---------------------------------------------------------------------------

create function public.admin_set_customer_disabled(
  p_id        uuid,
  p_disabled  boolean,
  p_reason    text default null
)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_disabled_at timestamptz;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  select p.role into v_role from public.profiles p where p.id = p_id for update;
  if not found then
    raise exception 'Customer not found.' using errcode = 'P0002';
  end if;
  if v_role <> 'customer' then
    raise exception 'Only customer accounts can be disabled.' using errcode = 'DW004';
  end if;

  if coalesce(p_disabled, false) then
    update public.profiles p set
      disabled_at     = coalesce(p.disabled_at, now()),
      disabled_reason = nullif(btrim(p_reason), ''),
      disabled_by     = (select auth.uid())
    where p.id = p_id
    returning p.disabled_at into v_disabled_at;
  else
    update public.profiles p set
      disabled_at     = null,
      disabled_reason = null,
      disabled_by     = null
    where p.id = p_id;
    v_disabled_at := null;
  end if;

  return v_disabled_at;
end;
$$;

revoke execute on function public.admin_set_customer_disabled(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_customer_disabled(uuid, boolean, text) to authenticated;
