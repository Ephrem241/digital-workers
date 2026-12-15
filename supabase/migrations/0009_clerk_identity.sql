-- 0009: Clerk is the identity provider (spec 0004).
--
-- Supabase verifies Clerk session tokens (third party auth). The Clerk user
-- id arrives as auth.jwt() ->> 'sub' (text, for example 'user_2abc...'), so
-- every user id column becomes text and every rule reads
-- public.current_user_id() instead of auth.uid(). Roles stay in
-- profiles.role and are changed only by SQL.
--
-- Production held test data only, so identity data is wiped, not migrated.
-- Categories, workers and worker_contacts are kept.

-- 1. Wipe test identity data ------------------------------------------------

truncate table public.contact_purchases, public.refunds, public.payments,
  private.rate_limit_counters, public.profiles cascade;
delete from auth.users;

-- 2. Supabase Auth no longer creates profiles -------------------------------

drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();

-- 3. Drop what blocks the column type change --------------------------------

drop policy "profiles: read own, admins read all" on public.profiles;
drop policy "profiles: update own name" on public.profiles;
drop policy "payments: customers read own, admins read all" on public.payments;
drop policy "contact_purchases: customers read own, admins read all" on public.contact_purchases;

alter table public.profiles drop constraint profiles_id_fkey;
alter table public.profiles drop constraint profiles_disabled_by_fkey;
alter table public.payments drop constraint payments_customer_id_fkey;
alter table public.contact_purchases drop constraint contact_purchases_customer_id_fkey;
alter table public.contact_purchases drop constraint contact_purchases_revoked_by_fkey;
alter table public.refunds drop constraint refunds_recorded_by_fkey;
alter table private.rate_limit_counters drop constraint rate_limit_counters_user_id_fkey;

-- Functions whose argument or result types change must be dropped first.
drop function public.admin_list_customers(text, text, integer, integer);
drop function public.admin_get_customer(uuid);
drop function public.admin_list_customer_payments(uuid, integer, integer);
drop function public.admin_set_customer_disabled(uuid, boolean, text);
drop function public.admin_list_payments(text, text, integer, integer);
drop function public.admin_get_payment(uuid);

-- 4. User ids become Clerk ids (text) ---------------------------------------

alter table public.profiles alter column id type text;
alter table public.profiles alter column disabled_by type text;
alter table public.payments alter column customer_id type text;
alter table public.contact_purchases alter column customer_id type text;
alter table public.contact_purchases alter column revoked_by type text;
alter table public.refunds alter column recorded_by type text;
alter table private.rate_limit_counters alter column user_id type text;

alter table public.profiles
  add constraint profiles_id_is_clerk_id check (id ~ '^user_[A-Za-z0-9]+$'),
  add column email text null
    check (char_length(email) <= 320 and email = lower(email)),
  add column clerk_updated_at bigint null,
  add column deleted_at timestamptz null;

comment on column public.profiles.email is
  'Primary verified email from Clerk (webhook), lowercased. Display and admin search only.';
comment on column public.profiles.clerk_updated_at is
  'Clerk updated_at (ms) of the last applied webhook event; orders out of order events.';
comment on column public.profiles.deleted_at is
  'Set when the user is deleted in Clerk. The row stays so purchases keep their customer.';

alter table public.profiles
  add constraint profiles_disabled_by_fkey
    foreign key (disabled_by) references public.profiles (id) on delete set null;
alter table public.payments
  add constraint payments_customer_id_fkey
    foreign key (customer_id) references public.profiles (id) on delete set null;
alter table public.contact_purchases
  add constraint contact_purchases_customer_id_fkey
    foreign key (customer_id) references public.profiles (id) on delete cascade,
  add constraint contact_purchases_revoked_by_fkey
    foreign key (revoked_by) references public.profiles (id) on delete set null;
alter table public.refunds
  add constraint refunds_recorded_by_fkey
    foreign key (recorded_by) references public.profiles (id) on delete set null;
alter table private.rate_limit_counters
  add constraint rate_limit_counters_user_id_fkey
    foreign key (user_id) references public.profiles (id) on delete cascade;

-- Admin customer search matches email with ilike '%...%' (pg_trgm).
create index profiles_email_trgm_idx on public.profiles
  using gin (email extensions.gin_trgm_ops);

-- Column grants: the caller reads its own row; only the name is editable.
revoke all on public.profiles from anon, authenticated;
grant select (id, full_name, email, role, created_at, updated_at, disabled_at, deleted_at)
  on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;

-- 5. Who is calling ---------------------------------------------------------

-- The Clerk user id of the caller, or null when signed out. A profile that
-- was deleted in Clerk counts as signed out, so every rule built on this
-- function denies it (spec 0004: a deleted profile gets no access).
create function public.current_user_id()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (
      select 1 from public.profiles p
      where p.id = nullif(auth.jwt() ->> 'sub', '') and p.deleted_at is not null
    ) then null
    else nullif(auth.jwt() ->> 'sub', '')
  end;
$$;

revoke execute on function public.current_user_id() from public;
grant execute on function public.current_user_id() to anon, authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select public.current_user_id())
      and role = 'admin'
      and deleted_at is null
  );
$$;

-- Creates the caller's profile when Clerk's webhook has not arrived yet.
-- The role always starts as the column default ('customer').
create function public.ensure_profile()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user text := nullif(auth.jwt() ->> 'sub', '');
begin
  if v_user is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;

  -- A soft deleted row is left untouched (on conflict do nothing).
  insert into public.profiles (id) values (v_user)
  on conflict (id) do nothing;
end;
$$;

revoke execute on function public.ensure_profile() from public, anon;
grant execute on function public.ensure_profile() to authenticated;

-- Applies one Clerk webhook event. Called only by the clerk-webhook Edge
-- Function with the service role, after the Svix signature is checked.
create function public.sync_clerk_user(
  p_event text,
  p_id text,
  p_email text,
  p_full_name text,
  p_updated_at bigint
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := nullif(left(lower(btrim(coalesce(p_email, ''))), 320), '');
  v_name text := left(btrim(coalesce(p_full_name, '')), 80);
begin
  if p_id is null or p_id !~ '^user_[A-Za-z0-9]+$' then
    raise exception 'Invalid Clerk user id.' using errcode = '22023';
  end if;

  if p_event = 'deleted' then
    -- Keep the row (a tombstone if it never existed) so a late created or
    -- updated event cannot bring the account back.
    insert into public.profiles (id, deleted_at)
    values (p_id, now())
    on conflict (id) do update set
      deleted_at = coalesce(public.profiles.deleted_at, now()),
      full_name  = '',
      email      = null;
    return;
  end if;

  if p_event not in ('created', 'updated') then
    raise exception 'Unknown event.' using errcode = '22023';
  end if;

  insert into public.profiles (id, email, full_name, clerk_updated_at)
  values (p_id, v_email, v_name, p_updated_at)
  on conflict (id) do update set
    email            = excluded.email,
    full_name        = case when public.profiles.full_name = ''
                            then excluded.full_name
                            else public.profiles.full_name end,
    clerk_updated_at = excluded.clerk_updated_at
  where public.profiles.deleted_at is null
    and (
      public.profiles.clerk_updated_at is null
      or (excluded.clerk_updated_at is not null
          and excluded.clerk_updated_at > public.profiles.clerk_updated_at)
    );
end;
$$;

revoke execute on function public.sync_clerk_user(text, text, text, text, bigint)
  from public, anon, authenticated;
grant execute on function public.sync_clerk_user(text, text, text, text, bigint)
  to service_role;

-- 6. Policies, keyed by the Clerk id ----------------------------------------

create policy "profiles: read own, admins read all"
  on public.profiles for select
  to authenticated
  using (id = (select public.current_user_id()) or (select public.is_admin()));

create policy "profiles: update own name"
  on public.profiles for update
  to authenticated
  using (id = (select public.current_user_id()))
  with check (id = (select public.current_user_id()));

create policy "payments: customers read own, admins read all"
  on public.payments for select
  to authenticated
  using (customer_id = (select public.current_user_id()) or (select public.is_admin()));

create policy "contact_purchases: customers read own, admins read all"
  on public.contact_purchases for select
  to authenticated
  using (customer_id = (select public.current_user_id()) or (select public.is_admin()));

-- 7. Customer functions (same behaviour, Clerk ids) -------------------------

create or replace function private.consume_rate_limit(p_action text, p_max integer, p_window interval)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
  v_window timestamptz := date_bin(p_window, now(), timestamptz '2000-01-01 00:00:00+00');
  v_hits integer;
begin
  if v_user is null then
    return false;
  end if;

  -- The counter row references profiles, so the profile must exist.
  perform public.ensure_profile();

  delete from private.rate_limit_counters
  where user_id = v_user and action = p_action and window_start < v_window;

  insert into private.rate_limit_counters as c (user_id, action, window_start, hits)
  values (v_user, p_action, v_window, 1)
  on conflict (user_id, action, window_start)
  do update set hits = c.hits + 1
  returning c.hits into v_hits;

  return v_hits <= p_max;
end;
$$;

create or replace function public.has_contact_access(p_worker_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.contact_purchases
    where customer_id = (select public.current_user_id())
      and worker_id = p_worker_id
      and revoked_at is null
  );
$$;

create or replace function public.get_worker_contact(p_worker_id uuid)
returns table (status text, phone_e164 text)
language plpgsql
set search_path = ''
as $$
declare
  v_phone text;
begin
  if (select public.current_user_id()) is null then
    raise exception 'Sign in to view contacts.' using errcode = '42501';
  end if;

  if not ((select public.is_admin()) or public.has_contact_access(p_worker_id)) then
    return query select 'locked'::text, null::text;
    return;
  end if;

  if not private.consume_rate_limit('contact_read', 300, interval '1 hour') then
    return query select 'rate_limited'::text, null::text;
    return;
  end if;

  select wc.phone_e164 into v_phone
  from public.worker_contacts wc
  where wc.worker_id = p_worker_id;

  if v_phone is null then
    return query select 'missing'::text, null::text;
    return;
  end if;

  return query select 'unlocked'::text, v_phone;
end;
$$;

create or replace function public.start_contact_unlock(p_worker_id uuid)
returns table (status text, price_santim integer)
language plpgsql
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
  v_price integer;
  v_verification text;
begin
  if v_user is null then
    raise exception 'Sign in to unlock a contact.' using errcode = '42501';
  end if;

  perform public.ensure_profile();

  -- Reads the caller's own row through RLS.
  if exists (
    select 1 from public.profiles p
    where p.id = v_user and p.disabled_at is not null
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
    where cp.customer_id = v_user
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

create or replace function public.list_my_contacts(p_limit integer default 20, p_offset integer default 0)
returns table (
  worker_id uuid, display_name text, profession text, location text,
  is_listed boolean, unlocked_at timestamptz, phone_e164 text, total_count bigint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
begin
  if v_user is null then
    raise exception 'Sign in to view your contacts.' using errcode = '42501';
  end if;

  if not private.consume_rate_limit('contact_read', 300, interval '1 hour') then
    raise exception 'Too many contact views. Try again later.' using errcode = 'PT429';
  end if;

  return query
  select
    w.id, w.display_name, w.profession, w.location, w.is_listed,
    cp.created_at, wc.phone_e164, count(*) over ()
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

create or replace function public.list_my_purchases(p_limit integer default 20, p_offset integer default 0)
returns table (
  payment_id uuid, created_at timestamptz, amount_santim integer, currency text,
  status text, provider_reference text, worker_id uuid, display_name text,
  profession text, is_listed boolean, total_count bigint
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
    w.id, w.display_name, w.profession, w.is_listed, count(*) over ()
  from public.payments p
  left join public.workers w on w.id = p.worker_id
  where p.customer_id = v_user
  order by p.created_at desc, p.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

-- 8. Admin functions (email from profiles, never auth.users) ----------------

create function public.admin_list_customers(
  p_search text default null,
  p_status text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id text, full_name text, email text, created_at timestamptz,
  deleted_at timestamptz, disabled_at timestamptz, purchase_count bigint, total_count bigint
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
    p.id, p.full_name, p.email, p.created_at, p.deleted_at, p.disabled_at,
    (select count(*) from public.contact_purchases cp
      where cp.customer_id = p.id and cp.revoked_at is null),
    count(*) over ()
  from public.profiles p
  where p.role = 'customer'
    and (v_pattern is null or p.full_name ilike v_pattern or p.email ilike v_pattern)
    and (
      nullif(p_status, '') is null
      or (p_status = 'active' and p.disabled_at is null and p.deleted_at is null)
      or (p_status = 'disabled' and p.disabled_at is not null)
    )
  order by p.created_at desc, p.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

create function public.admin_get_customer(p_id text)
returns table (
  id text, full_name text, email text, created_at timestamptz, deleted_at timestamptz,
  disabled_at timestamptz, disabled_reason text, disabled_by_name text,
  purchase_count bigint, payment_count bigint, paid_santim bigint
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
    p.id, p.full_name, p.email, p.created_at, p.deleted_at,
    p.disabled_at, p.disabled_reason, a.full_name,
    (select count(*) from public.contact_purchases cp
      where cp.customer_id = p.id and cp.revoked_at is null),
    (select count(*) from public.payments pay where pay.customer_id = p.id),
    (select coalesce(sum(pay.amount_santim), 0)::bigint
       from public.payments pay
      where pay.customer_id = p.id and pay.status = 'succeeded')
  from public.profiles p
  left join public.profiles a on a.id = p.disabled_by
  where p.id = p_id and p.role = 'customer';
end;
$$;

create function public.admin_list_customer_payments(
  p_customer_id text,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  payment_id uuid, created_at timestamptz, amount_santim integer, status text,
  provider text, provider_reference text, worker_id uuid, worker_name text,
  unlocked boolean, total_count bigint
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
    pay.id, pay.created_at, pay.amount_santim, pay.status, pay.provider,
    pay.provider_reference, w.id, w.display_name,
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

create function public.admin_set_customer_disabled(
  p_id text,
  p_disabled boolean,
  p_reason text default null
)
returns timestamptz
language plpgsql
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
      disabled_by     = (select public.current_user_id())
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

create function public.admin_list_payments(
  p_search text default null,
  p_status text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  payment_id uuid, created_at timestamptz, amount_santim integer, status text,
  provider text, provider_reference text, customer_id text, customer_name text,
  customer_email text, worker_id uuid, worker_name text, access text, total_count bigint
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
    pay.id, pay.created_at, pay.amount_santim, pay.status, pay.provider,
    pay.provider_reference, c.id, c.full_name, c.email, w.id, w.display_name,
    case
      when cp.id is null then 'none'
      when cp.revoked_at is null then 'unlocked'
      else 'revoked'
    end,
    count(*) over ()
  from public.payments pay
  left join public.profiles c on c.id = pay.customer_id
  left join public.workers w on w.id = pay.worker_id
  left join public.contact_purchases cp on cp.payment_id = pay.id
  where (nullif(p_status, '') is null or pay.status = p_status)
    and (
      v_pattern is null
      or pay.provider_reference ilike v_pattern
      or c.full_name ilike v_pattern
      or c.email ilike v_pattern
      or w.display_name ilike v_pattern
    )
  order by pay.created_at desc, pay.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

create function public.admin_get_payment(p_id uuid)
returns table (
  payment_id uuid, created_at timestamptz, updated_at timestamptz,
  succeeded_at timestamptz, refunded_at timestamptz, amount_santim integer,
  currency text, status text, provider text, provider_reference text,
  customer_id text, customer_name text, customer_email text,
  worker_id uuid, worker_name text,
  purchase_created_at timestamptz, purchase_revoked_at timestamptz,
  refund_amount_santim integer, refund_reason text, refund_reference text,
  refund_revoked_access boolean, refund_recorded_by_name text, refund_created_at timestamptz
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
    pay.id, pay.created_at, pay.updated_at, pay.succeeded_at, pay.refunded_at,
    pay.amount_santim, pay.currency, pay.status, pay.provider, pay.provider_reference,
    c.id, c.full_name, c.email,
    w.id, w.display_name,
    cp.created_at, cp.revoked_at,
    r.amount_santim, r.reason, r.external_reference, r.revoked_access,
    a.full_name, r.created_at
  from public.payments pay
  left join public.profiles c on c.id = pay.customer_id
  left join public.workers w on w.id = pay.worker_id
  left join public.contact_purchases cp on cp.payment_id = pay.id
  left join public.refunds r on r.payment_id = pay.id
  left join public.profiles a on a.id = r.recorded_by
  where pay.id = p_id;
end;
$$;

create or replace function public.admin_record_refund(
  p_payment_id uuid,
  p_reason text,
  p_reference text default null,
  p_revoke_access boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_amount integer;
  v_refund_id uuid;
  v_revoke boolean := coalesce(p_revoke_access, false);
  v_admin text := (select public.current_user_id());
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
    p_payment_id, v_amount, btrim(coalesce(p_reason, '')),
    nullif(btrim(p_reference), ''), v_revoke, v_admin
  )
  returning id into v_refund_id;

  update public.payments pay set
    status      = 'refunded',
    refunded_at = now()
  where pay.id = p_payment_id;

  if v_revoke then
    update public.contact_purchases cp set
      revoked_at = now(),
      revoked_by = v_admin
    where cp.payment_id = p_payment_id and cp.revoked_at is null;
  end if;

  return v_refund_id;
end;
$$;

-- 9. Execute grants (recreated functions start with the PUBLIC default) ------

revoke execute on function public.admin_list_customers(text, text, integer, integer) from public, anon;
revoke execute on function public.admin_get_customer(text) from public, anon;
revoke execute on function public.admin_list_customer_payments(text, integer, integer) from public, anon;
revoke execute on function public.admin_set_customer_disabled(text, boolean, text) from public, anon;
revoke execute on function public.admin_list_payments(text, text, integer, integer) from public, anon;
revoke execute on function public.admin_get_payment(uuid) from public, anon;

grant execute on function public.admin_list_customers(text, text, integer, integer) to authenticated;
grant execute on function public.admin_get_customer(text) to authenticated;
grant execute on function public.admin_list_customer_payments(text, integer, integer) to authenticated;
grant execute on function public.admin_set_customer_disabled(text, boolean, text) to authenticated;
grant execute on function public.admin_list_payments(text, text, integer, integer) to authenticated;
grant execute on function public.admin_get_payment(uuid) to authenticated;
