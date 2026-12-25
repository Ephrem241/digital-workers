-- 0017: admin customer management (spec 0013).
--
--   * profiles gains a customer number, an optional phone and the Clerk image.
--   * Admins with the 'customers' permission search, view, edit, suspend,
--     restore, note, message and export customers. Amounts are null without
--     the 'finance' permission.
--   * Suspending (profiles.disabled_at) blocks new activity: unlocks and
--     payments (since 0006 and 0013), and now new favourites and profile
--     edits. Bought contacts stay readable, and no purchase or payment row
--     is ever changed here.
--   * No function in this file returns a worker's phone number.
--
-- Error codes the app maps to messages:
--   42501  no permission              P0002  not found
--   22023  invalid value              PT429  too many requests
--   DW003  invalid phone number       DW004  not a customer account
--   DW012  a reason is required       DW015  the caller's account is suspended
--   DW016  the account was deleted    DW017  too many rows to export

-- 1. Profile columns ------------------------------------------------------------

alter table public.profiles
  add column customer_number bigint generated always as identity unique,
  add column phone_e164 text null check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  add column image_url text null
    check (char_length(image_url) <= 500 and image_url like 'https://img.clerk.com/%');

comment on column public.profiles.customer_number is
  'Shown to admins as CU00123. Not granted to customers.';
comment on column public.profiles.phone_e164 is
  'Optional, typed in and not verified. Written only by set_my_phone and admin_update_customer.';
comment on column public.profiles.image_url is
  'Profile image at Clerk, from the webhook.';

-- The owner (and admins with the customers permission, through RLS) may read
-- these. There is no update grant: writes go through the functions below.
grant select (phone_e164, image_url) on public.profiles to authenticated;

create index profiles_full_name_trgm_idx on public.profiles
  using gin (full_name extensions.gin_trgm_ops);
create index profiles_phone_trgm_idx on public.profiles
  using gin (phone_e164 extensions.gin_trgm_ops);

-- ensure_profile runs on every page view. An insert that ends in "do nothing"
-- still uses up a customer number, so look first.
create or replace function public.ensure_profile()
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

  if exists (select 1 from public.profiles p where p.id = v_user) then
    return;
  end if;

  -- A soft deleted row is left untouched (on conflict do nothing).
  insert into public.profiles (id) values (v_user)
  on conflict (id) do nothing;
end;
$$;

-- 2. Notes and messages -----------------------------------------------------------

create table public.customer_notes (
  id           bigint generated always as identity primary key,
  customer_id  text not null references public.profiles (id) on delete cascade,
  body         text not null check (char_length(body) between 1 and 1000),
  author_id    text null references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);
comment on table public.customer_notes is
  'Private admin notes about a customer. Never shown to the customer.';
create index customer_notes_customer_idx on public.customer_notes (customer_id, id desc);
create index customer_notes_author_idx on public.customer_notes (author_id);

create table public.message_templates (
  key         text primary key check (key ~ '^[a-z_]{3,40}$'),
  title       text not null check (char_length(title) between 1 and 120),
  body        text not null check (char_length(body) between 1 and 1000),
  is_active   boolean not null default true,
  sort_order  integer not null default 0
);
comment on table public.message_templates is
  'Approved texts an admin may send to a customer. Changed only with SQL.';

insert into public.message_templates (key, title, body, sort_order) values
  ('check_details', 'Please check your details',
   'Please open your Profile page and check that your name and phone number are correct.', 1),
  ('payment_review', 'We are checking a payment',
   'We are checking one of your payments. You don''t need to do anything. Your purchase history shows its current status.', 2),
  ('refund_recorded', 'A refund was recorded',
   'We recorded a refund for one of your purchases. See your purchase history for details.', 3),
  ('account_restored', 'Your account is active again',
   'You can unlock contacts and save workers again.', 4);

-- The text is copied, so history keeps what was really sent.
create table public.customer_messages (
  id            uuid primary key default gen_random_uuid(),
  customer_id   text not null references public.profiles (id) on delete cascade,
  template_key  text not null references public.message_templates (key),
  title         text not null,
  body          text not null,
  sent_by       text null references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  read_at       timestamptz null
);
comment on table public.customer_messages is
  'Approved messages shown in the customer''s account. Read and marked through list_my_messages and mark_my_message_read.';
create index customer_messages_customer_idx on public.customer_messages (customer_id, created_at desc, id);
create index customer_messages_sent_by_idx on public.customer_messages (sent_by);

-- No policies and no grants: only the functions below reach these tables.
alter table public.customer_notes enable row level security;
alter table public.message_templates enable row level security;
alter table public.customer_messages enable row level security;
revoke all on public.customer_notes, public.message_templates, public.customer_messages
  from public, anon, authenticated;

-- 3. What suspension blocks ---------------------------------------------------------

create function private.refuse_if_suspended()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.profiles p
    where p.id = (select public.current_user_id()) and p.disabled_at is not null
  ) then
    raise exception 'This account is suspended.' using errcode = 'DW015';
  end if;
end;
$$;
revoke execute on function private.refuse_if_suspended() from public, anon, authenticated;

drop policy "profiles: update own name" on public.profiles;
create policy "profiles: update own name unless suspended"
  on public.profiles for update
  to authenticated
  using (id = (select public.current_user_id()))
  with check (id = (select public.current_user_id()) and disabled_at is null);

-- The 0015 version, plus the suspended check. Removing a favourite stays allowed.
create or replace function public.save_worker(p_worker_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
begin
  if v_user is null then
    raise exception 'Sign in to save workers.' using errcode = '42501';
  end if;

  perform private.refuse_if_suspended();

  if not private.consume_rate_limit('save_worker', 120, interval '1 hour') then
    raise exception 'Too many changes. Try again later.' using errcode = 'PT429';
  end if;

  if not exists (
    select 1
    from public.workers w
    join public.categories c on c.id = w.category_id
    where w.id = p_worker_id
      and w.is_listed
      and w.verification_status = 'verified'
      and c.is_active
  ) then
    raise exception 'This worker is not available.' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.saved_workers s
    where s.customer_id = v_user and s.worker_id = p_worker_id
  ) then
    return true;
  end if;

  if (select count(*) from public.saved_workers s where s.customer_id = v_user) >= 200 then
    raise exception 'Your saved list is full.' using errcode = 'PT400';
  end if;

  insert into public.saved_workers (customer_id, worker_id)
  values (v_user, p_worker_id)
  on conflict (customer_id, worker_id) do nothing;

  return true;
end;
$$;

-- 4. Customer functions ---------------------------------------------------------------

-- Set or clear (null or empty) the caller's own phone number.
create function public.set_my_phone(p_phone text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
  v_phone text := nullif(btrim(p_phone), '');
begin
  if v_user is null then
    raise exception 'Sign in to change your phone number.' using errcode = '42501';
  end if;
  perform private.refuse_if_suspended();
  if not private.consume_rate_limit('set_phone', 20, interval '1 hour') then
    raise exception 'Too many changes. Try again later.' using errcode = 'PT429';
  end if;
  if v_phone is not null and v_phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Invalid phone number.' using errcode = 'DW003';
  end if;

  update public.profiles p set phone_e164 = v_phone where p.id = v_user;
  return v_phone;
end;
$$;

-- The caller's newest 20 messages.
create function public.list_my_messages()
returns table (id uuid, title text, body text, created_at timestamptz, read_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
begin
  if v_user is null then
    raise exception 'Sign in to view your messages.' using errcode = '42501';
  end if;
  return query
  select m.id, m.title, m.body, m.created_at, m.read_at
  from public.customer_messages m
  where m.customer_id = v_user
  order by m.created_at desc, m.id
  limit 20;
end;
$$;

create function public.mark_my_message_read(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
begin
  if v_user is null then
    raise exception 'Sign in to view your messages.' using errcode = '42501';
  end if;
  update public.customer_messages m
  set read_at = coalesce(m.read_at, now())
  where m.id = p_id and m.customer_id = v_user;
  if not found then
    raise exception 'Message not found.' using errcode = 'P0002';
  end if;
end;
$$;

-- 5. Clerk webhook ----------------------------------------------------------------------

-- The 0009 version, plus the image. The new argument has a default, so the
-- webhook that is live today keeps working until it is redeployed.
drop function public.sync_clerk_user(text, text, text, text, bigint);
create function public.sync_clerk_user(
  p_event text,
  p_id text,
  p_email text,
  p_full_name text,
  p_updated_at bigint,
  p_image_url text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := nullif(left(lower(btrim(coalesce(p_email, ''))), 320), '');
  v_name text := left(btrim(coalesce(p_full_name, '')), 80);
  v_image text := case
    when char_length(p_image_url) <= 500 and p_image_url like 'https://img.clerk.com/%' then p_image_url
  end;
begin
  if p_id is null or p_id !~ '^user_[A-Za-z0-9]+$' then
    raise exception 'Invalid Clerk user id.' using errcode = '22023';
  end if;

  if p_event = 'deleted' then
    -- Keep the row (a tombstone if it never existed) so a late created or
    -- updated event cannot bring the account back. Purchases and payments
    -- stay; everything personal goes.
    insert into public.profiles (id, deleted_at)
    values (p_id, now())
    on conflict (id) do update set
      deleted_at      = coalesce(public.profiles.deleted_at, now()),
      full_name       = '',
      email           = null,
      phone_e164      = null,
      image_url       = null,
      disabled_reason = null;
    delete from public.customer_notes n where n.customer_id = p_id;
    delete from public.customer_messages m where m.customer_id = p_id;
    return;
  end if;

  if p_event not in ('created', 'updated') then
    raise exception 'Unknown event.' using errcode = '22023';
  end if;

  insert into public.profiles (id, email, full_name, clerk_updated_at, image_url)
  values (p_id, v_email, v_name, p_updated_at, v_image)
  on conflict (id) do update set
    email            = excluded.email,
    full_name        = case when public.profiles.full_name = ''
                            then excluded.full_name
                            else public.profiles.full_name end,
    image_url        = excluded.image_url,
    clerk_updated_at = excluded.clerk_updated_at
  where public.profiles.deleted_at is null
    and (
      public.profiles.clerk_updated_at is null
      or (excluded.clerk_updated_at is not null
          and excluded.clerk_updated_at > public.profiles.clerk_updated_at)
    );
end;
$$;
revoke execute on function public.sync_clerk_user(text, text, text, text, bigint, text)
  from public, anon, authenticated;
grant execute on function public.sync_clerk_user(text, text, text, text, bigint, text)
  to service_role;

-- 6. Finding customers --------------------------------------------------------------------

-- A customer with at least this many contacts is "frequent". Only place.
create function private.frequent_customer_min()
returns integer language sql immutable set search_path = ''
as $$ select 3 $$;

-- The search and filters shared by the list and the export.
--   p_search    name, email, phone (local or +251 form) or CU number
--   p_status    active | suspended (or the older 'disabled') | deleted;
--               otherwise every account that was not deleted
--   p_activity  none | bought | frequent
-- Spending counts live, succeeded payments and is null unless p_finance.
create function private.find_customers(
  p_search text, p_status text, p_joined_from date, p_joined_to date,
  p_activity text, p_ids text[], p_finance boolean
)
returns table (
  id text, customer_number bigint, full_name text, email text, phone_e164 text, image_url text,
  created_at timestamptz, deleted_at timestamptz, disabled_at timestamptz,
  purchase_count bigint, spent_santim bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_zone constant text := 'Africa/Addis_Ababa';
  v_search text := nullif(left(btrim(p_search), 80), '');
  -- Matched literally: escape the ilike wildcards.
  v_pattern text := '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  v_digits text;
  v_number bigint := (regexp_match(v_search, '^#?cu0*([0-9]{1,9})$', 'i'))[1]::bigint;
  v_from timestamptz := p_joined_from::timestamp at time zone c_zone;
  v_to timestamptz := (p_joined_to + 1)::timestamp at time zone c_zone;
begin
  if v_search ~ '^[+0-9 ()./-]+$' then
    v_digits := regexp_replace(v_search, '[^0-9]', '', 'g');
    -- "0911..." is how the same number is written inside Ethiopia.
    if v_digits like '0%' and v_digits not like '00%' then
      v_digits := '251' || substr(v_digits, 2);
    end if;
    if char_length(v_digits) < 3 then
      v_digits := null;
    end if;
  end if;

  return query
  select
    p.id, p.customer_number, p.full_name, p.email, p.phone_e164, p.image_url,
    p.created_at, p.deleted_at, p.disabled_at, bought.n, spent.total
  from public.profiles p
  cross join lateral (
    select count(*) as n from public.contact_purchases cp
    where cp.customer_id = p.id and cp.revoked_at is null
  ) bought
  cross join lateral (
    select case when p_finance then coalesce(sum(pay.amount_santim), 0)::bigint end as total
    from public.payments pay
    where p_finance and pay.customer_id = p.id and pay.status = 'succeeded' and pay.mode = 'live'
  ) spent
  where p.role = 'customer'
    and (p_ids is null or p.id = any (p_ids))
    and (
      v_search is null
      or p.full_name ilike v_pattern
      or p.email ilike v_pattern
      or p.phone_e164 like '%' || v_digits || '%'
      or p.customer_number = v_number
    )
    and case
      when p_status = 'deleted' then p.deleted_at is not null
      when p_status = 'active' then p.deleted_at is null and p.disabled_at is null
      when p_status in ('suspended', 'disabled') then p.deleted_at is null and p.disabled_at is not null
      else p.deleted_at is null
    end
    and (v_from is null or p.created_at >= v_from)
    and (v_to is null or p.created_at < v_to)
    and case p_activity
      when 'none' then bought.n = 0
      when 'bought' then bought.n > 0
      when 'frequent' then bought.n >= private.frequent_customer_min()
      else true
    end;
end;
$$;
revoke execute on function private.find_customers(text, text, date, date, text, text[], boolean)
  from public, anon, authenticated;
revoke execute on function private.frequent_customer_min() from public, anon, authenticated;

drop function public.admin_list_customers(text, text, integer, integer);
create function public.admin_list_customers(
  p_search text default null,
  p_status text default null,
  p_joined_from date default null,
  p_joined_to date default null,
  p_activity text default null,
  p_sort text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id text, customer_number bigint, full_name text, email text, phone_e164 text, image_url text,
  created_at timestamptz, deleted_at timestamptz, disabled_at timestamptz,
  purchase_count bigint, spent_santim bigint, total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_finance boolean := public.has_admin_permission('finance');
  -- Without finance, 'spent' is not a sort: the order itself would tell.
  v_sort text := case when p_sort = 'spent' and not v_finance then 'recent' else coalesce(p_sort, 'recent') end;
begin
  if not public.has_admin_permission('customers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return query
  select f.*, count(*) over ()
  from private.find_customers(p_search, p_status, p_joined_from, p_joined_to, p_activity, null, v_finance) f
  order by
    case when v_sort = 'oldest' then f.created_at end asc,
    case when v_sort = 'name' then lower(nullif(f.full_name, '')) end asc nulls last,
    case when v_sort = 'purchases' then f.purchase_count end desc,
    case when v_sort = 'spent' then f.spent_santim end desc,
    f.created_at desc,
    f.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

-- Deleted accounts are in none of these. 'current' and 'previous' are new
-- registrations in the period and in the one just before, of the same length.
create function public.admin_customer_stats(p_from date, p_to date)
returns table (
  total bigint, active bigint, frequent bigint, frequent_min integer,
  current_count bigint, previous_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_zone constant text := 'Africa/Addis_Ababa';
  v_start timestamptz;
  v_end timestamptz;
  v_prev timestamptz;
begin
  if not public.has_admin_permission('customers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to)
     or p_from > p_to or p_from < date '2000-01-01' or p_to > date '2100-01-01' then
    raise exception 'Invalid date range.' using errcode = '22023';
  end if;
  v_start := p_from::timestamp at time zone c_zone;
  v_end := (p_to + 1)::timestamp at time zone c_zone;
  v_prev := (p_from - (p_to - p_from + 1))::timestamp at time zone c_zone;

  return query
  select
    count(*),
    count(*) filter (where p.disabled_at is null),
    (select count(*) from (
       select cp.customer_id
       from public.contact_purchases cp
       join public.profiles b on b.id = cp.customer_id
       where cp.revoked_at is null and b.role = 'customer' and b.deleted_at is null
       group by cp.customer_id
       having count(*) >= private.frequent_customer_min()
     ) often),
    private.frequent_customer_min(),
    count(*) filter (where p.created_at >= v_start and p.created_at < v_end),
    count(*) filter (where p.created_at >= v_prev and p.created_at < v_start)
  from public.profiles p
  where p.role = 'customer' and p.deleted_at is null;
end;
$$;

-- 7. One customer ---------------------------------------------------------------------------

drop function public.admin_get_customer(text);
create function public.admin_get_customer(p_id text)
returns table (
  id text, customer_number bigint, full_name text, email text, phone_e164 text, image_url text,
  created_at timestamptz, deleted_at timestamptz,
  disabled_at timestamptz, disabled_reason text, disabled_by_name text,
  purchase_count bigint, saved_count bigint, payment_count bigint, paid_santim bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('customers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return query
  select
    p.id, p.customer_number, p.full_name, p.email, p.phone_e164, p.image_url,
    p.created_at, p.deleted_at,
    p.disabled_at, p.disabled_reason, a.full_name,
    (select count(*) from public.contact_purchases cp
      where cp.customer_id = p.id and cp.revoked_at is null),
    (select count(*) from public.saved_workers s where s.customer_id = p.id),
    (select count(*) from public.payments pay where pay.customer_id = p.id),
    -- Money is for the finance permission; null means "not yours to see".
    case when public.has_admin_permission('finance') then
      (select coalesce(sum(pay.amount_santim), 0)::bigint
         from public.payments pay
        where pay.customer_id = p.id and pay.status = 'succeeded' and pay.mode = 'live')
    end
  from public.profiles p
  left join public.profiles a on a.id = p.disabled_by
  where p.id = p_id and p.role = 'customer';
end;
$$;

-- Contacts this customer bought. Never the phone number.
create function public.admin_list_customer_contacts(p_id text, p_limit integer default 20, p_offset integer default 0)
returns table (
  worker_id uuid, worker_name text, worker_profession text, worker_photo_key text,
  bought_at timestamptz, revoked_at timestamptz,
  price_santim integer, payment_id uuid, total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_finance boolean := public.has_admin_permission('finance');
begin
  if not public.has_admin_permission('customers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  return query
  select
    w.id, w.display_name, w.profession, w.photo_key, cp.created_at, cp.revoked_at,
    case when v_finance then cp.price_santim end,
    case when v_finance then cp.payment_id end,
    count(*) over ()
  from public.contact_purchases cp
  join public.workers w on w.id = cp.worker_id
  join public.profiles p on p.id = cp.customer_id and p.role = 'customer'
  where cp.customer_id = p_id
  order by cp.created_at desc, cp.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

create function public.admin_list_customer_favorites(p_id text, p_limit integer default 20, p_offset integer default 0)
returns table (
  worker_id uuid, worker_name text, worker_profession text, worker_photo_key text,
  saved_at timestamptz, total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('customers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  return query
  select w.id, w.display_name, w.profession, w.photo_key, s.created_at, count(*) over ()
  from public.saved_workers s
  join public.workers w on w.id = s.worker_id
  join public.profiles p on p.id = s.customer_id and p.role = 'customer'
  where s.customer_id = p_id
  order by s.created_at desc, w.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

-- The audit log about one customer, plus the workers they have saved now (a
-- removed favourite leaves no trace). Finance events need that permission.
create index audit_events_profile_idx
  on private.audit_events (profile_id, occurred_at desc, id desc) where profile_id is not null;

create function public.admin_list_customer_activity(p_id text, p_limit integer default 20, p_offset integer default 0)
returns table (
  event_key text, occurred_at timestamptz, kind text,
  actor_id text, actor_name text, actor_role text,
  worker_id uuid, worker_name text, amount_santim integer, details jsonb, total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_finance boolean := public.has_admin_permission('finance');
  v_areas text[] := case when v_finance then array['customer', 'purchase', 'finance'] else array['customer', 'purchase'] end;
begin
  if not public.has_admin_permission('customers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_id and p.role = 'customer') then
    return;
  end if;

  return query
  with everything as (
    select 'e' || e.id as key, e.occurred_at as at, e.kind as what, e.actor_id as actor, e.actor_role as a_role,
           e.worker_id as worker, e.amount_santim as amount, e.details as info, e.id as seq
    from private.audit_events e
    where e.profile_id = p_id and e.area = any (v_areas)
    union all
    select 'f' || s.worker_id, s.created_at, 'favorite_added', s.customer_id, 'customer',
           s.worker_id, null, '{}'::jsonb, 0
    from public.saved_workers s
    where s.customer_id = p_id
  )
  select
    x.key, x.at, x.what, x.actor, a.full_name, x.a_role, w.id, w.display_name,
    case when v_finance then x.amount end, x.info, count(*) over ()
  from everything x
  left join public.profiles a on a.id = x.actor
  left join public.workers w on w.id = x.worker
  order by x.at desc, x.seq desc, x.key
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 10000);
end;
$$;

-- 8. Changing a customer -----------------------------------------------------------------------

-- Checks the permission and locks the row. Every write below starts here.
create function private.lock_customer(p_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_deleted_at timestamptz;
begin
  if not public.has_admin_permission('customers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  select p.role, p.deleted_at into v_role, v_deleted_at
  from public.profiles p where p.id = p_id for update;
  if not found then
    raise exception 'Customer not found.' using errcode = 'P0002';
  end if;
  if v_role <> 'customer' then
    raise exception 'Only customer accounts can be managed here.' using errcode = 'DW004';
  end if;
  if v_deleted_at is not null then
    raise exception 'This account was deleted.' using errcode = 'DW016';
  end if;
end;
$$;
revoke execute on function private.lock_customer(text) from public, anon, authenticated;

-- Email belongs to Clerk and the role is changed only with SQL, so neither is here.
create function public.admin_update_customer(p_id text, p_full_name text, p_phone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(regexp_replace(coalesce(p_full_name, ''), '\s+', ' ', 'g'));
  v_phone text := nullif(btrim(p_phone), '');
begin
  perform private.lock_customer(p_id);
  if char_length(v_name) not between 1 and 80 then
    raise exception 'The name must have 1 to 80 characters.' using errcode = '22023';
  end if;
  if v_phone is not null and v_phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Invalid phone number.' using errcode = 'DW003';
  end if;
  update public.profiles p set full_name = v_name, phone_e164 = v_phone where p.id = p_id;
end;
$$;

-- Suspend (a reason is required) or restore. Suspending twice keeps the first
-- date. Purchases and payments are never touched.
create or replace function public.admin_set_customer_disabled(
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
  v_reason text := nullif(btrim(p_reason), '');
  v_disabled_at timestamptz;
begin
  perform private.lock_customer(p_id);

  if coalesce(p_disabled, false) then
    if v_reason is null then
      raise exception 'A reason is required.' using errcode = 'DW012';
    end if;
    update public.profiles p set
      disabled_at     = coalesce(p.disabled_at, now()),
      disabled_reason = v_reason,
      disabled_by     = (select public.current_user_id())
    where p.id = p_id
    returning p.disabled_at into v_disabled_at;
  else
    update public.profiles p set
      disabled_at     = null,
      disabled_reason = null,
      disabled_by     = null
    where p.id = p_id;
  end if;

  return v_disabled_at;
end;
$$;

-- 9. Notes and messages ---------------------------------------------------------------------------

create function public.admin_list_customer_notes(p_id text, p_limit integer default 20, p_offset integer default 0)
returns table (
  id bigint, body text, author_name text, created_at timestamptz, can_delete boolean, total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
  v_super boolean := public.has_admin_permission('roles');
begin
  if not public.has_admin_permission('customers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  return query
  select n.id, n.body, a.full_name, n.created_at,
         v_super or coalesce(n.author_id = v_user, false), count(*) over ()
  from public.customer_notes n
  left join public.profiles a on a.id = n.author_id
  where n.customer_id = p_id
  order by n.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

create function public.admin_add_customer_note(p_id text, p_body text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_body text := btrim(coalesce(p_body, ''), E' \t\r\n');
  v_note bigint;
begin
  perform private.lock_customer(p_id);
  if char_length(v_body) not between 1 and 1000 then
    raise exception 'A note must have 1 to 1,000 characters.' using errcode = '22023';
  end if;
  insert into public.customer_notes (customer_id, body, author_id)
  values (p_id, v_body, (select public.current_user_id()))
  returning id into v_note;
  return v_note;
end;
$$;

-- Only the author or a Super Admin.
create function public.admin_delete_customer_note(p_note_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_author text;
begin
  if not public.has_admin_permission('customers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  select n.author_id into v_author from public.customer_notes n where n.id = p_note_id for update;
  if not found then
    raise exception 'Note not found.' using errcode = 'P0002';
  end if;
  if v_author is distinct from (select public.current_user_id()) and not public.has_admin_permission('roles') then
    raise exception 'Only the author or a Super Admin can delete this note.' using errcode = '42501';
  end if;
  delete from public.customer_notes n where n.id = p_note_id;
end;
$$;

create function public.admin_list_message_templates()
returns table (key text, title text, body text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('customers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  return query
  select t.key, t.title, t.body from public.message_templates t
  where t.is_active order by t.sort_order, t.key;
end;
$$;

create function public.admin_list_customer_messages(p_id text, p_limit integer default 20, p_offset integer default 0)
returns table (
  id uuid, title text, sent_by_name text, created_at timestamptz, read_at timestamptz, total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('customers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  return query
  select m.id, m.title, a.full_name, m.created_at, m.read_at, count(*) over ()
  from public.customer_messages m
  left join public.profiles a on a.id = m.sent_by
  where m.customer_id = p_id
  order by m.created_at desc, m.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

-- The row lock makes the daily limit hold when two admins send at once.
create function public.admin_send_customer_message(p_id text, p_template_key text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_message uuid;
begin
  perform private.lock_customer(p_id);
  if not exists (select 1 from public.message_templates t where t.key = p_template_key and t.is_active) then
    raise exception 'Unknown message.' using errcode = '22023';
  end if;
  if (select count(*) from public.customer_messages m
       where m.customer_id = p_id and m.created_at > now() - interval '1 day') >= 5 then
    raise exception 'This customer already got 5 messages today.' using errcode = 'PT429';
  end if;
  insert into public.customer_messages (customer_id, template_key, title, body, sent_by)
  select p_id, t.key, t.title, t.body, (select public.current_user_id())
  from public.message_templates t where t.key = p_template_key
  returning id into v_message;
  return v_message;
end;
$$;

-- 10. Export ------------------------------------------------------------------------------------------

-- One JSON value, because the API cuts a result made of rows at its own limit.
-- p_ids (the ticked rows, at most 100) narrows the same filters.
create function public.admin_export_customers(
  p_search text default null,
  p_status text default null,
  p_joined_from date default null,
  p_joined_to date default null,
  p_activity text default null,
  p_ids text[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_finance boolean := public.has_admin_permission('finance');
  v_rows jsonb;
  v_count bigint;
begin
  if not public.has_admin_permission('customers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if p_ids is not null and cardinality(p_ids) not between 1 and 100 then
    raise exception 'Choose 1 to 100 customers.' using errcode = '22023';
  end if;
  if not private.consume_rate_limit('export_customers', 10, interval '1 hour') then
    raise exception 'Too many exports. Try again later.' using errcode = 'PT429';
  end if;

  select count(*), coalesce(jsonb_agg(to_jsonb(f) - 'id' - 'image_url' order by f.created_at desc, f.id), '[]'::jsonb)
    into v_count, v_rows
  from (
    select * from private.find_customers(p_search, p_status, p_joined_from, p_joined_to, p_activity, p_ids, v_finance)
    limit 5001
  ) f;
  if v_count > 5000 then
    raise exception 'More than 5,000 customers match. Narrow the filters.' using errcode = 'DW017';
  end if;

  perform private.log_event('customer', 'customers_exported',
    p_details => jsonb_build_object('rows', v_count));
  return v_rows;
end;
$$;

-- 11. Audit ---------------------------------------------------------------------------------------------

-- The 0014 version, plus changed details. Only a signed-in person's change is
-- logged: the webhook would otherwise fill the log. Field names, never values.
create or replace function private.audit_profiles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_changed text[];
begin
  if tg_op = 'INSERT' then
    -- A row created already deleted is the webhook's tombstone, not a customer.
    if new.role <> 'customer' then
      perform private.log_event('role', 'role_changed', p_profile_id => new.id,
        p_details => jsonb_build_object('old_role', null, 'role', new.role));
    elsif new.deleted_at is null then
      perform private.log_event('customer', 'customer_registered', p_profile_id => new.id);
    end if;
    return null;
  end if;

  if new.role is distinct from old.role then
    perform private.log_event('role', 'role_changed', p_profile_id => new.id,
      p_details => jsonb_build_object('old_role', old.role, 'role', new.role));
  end if;
  if new.deleted_at is not null and old.deleted_at is null then
    perform private.log_event('customer', 'customer_deleted', p_profile_id => new.id);
  end if;
  if new.disabled_at is not null and old.disabled_at is null then
    perform private.log_event('customer', 'customer_disabled', p_profile_id => new.id);
  elsif new.disabled_at is null and old.disabled_at is not null then
    perform private.log_event('customer', 'customer_enabled', p_profile_id => new.id);
  end if;

  v_changed := array_remove(array[
    case when new.full_name is distinct from old.full_name then 'name' end,
    case when new.phone_e164 is distinct from old.phone_e164 then 'phone' end
  ], null);
  if new.role = 'customer' and cardinality(v_changed) > 0 and (select public.current_user_id()) is not null then
    perform private.log_event('customer', 'customer_details_changed', p_profile_id => new.id,
      p_details => jsonb_build_object('changed', to_jsonb(v_changed)));
  end if;
  return null;
end;
$$;

-- Notes deleted with their account (by the webhook) are covered by
-- 'customer_deleted', so only a person's delete is logged.
create function private.audit_customer_notes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.log_event('customer', 'customer_note_added', p_profile_id => new.customer_id);
  elsif (select public.current_user_id()) is not null then
    perform private.log_event('customer', 'customer_note_deleted', p_profile_id => old.customer_id);
  end if;
  return null;
end;
$$;

create function private.audit_customer_messages()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.log_event('customer', 'customer_message_sent', p_profile_id => new.customer_id,
    p_details => jsonb_build_object('template', new.template_key));
  return null;
end;
$$;

revoke execute on function private.audit_customer_notes() from public, anon, authenticated;
revoke execute on function private.audit_customer_messages() from public, anon, authenticated;

create trigger customer_notes_audit
  after insert or delete on public.customer_notes
  for each row execute function private.audit_customer_notes();
create trigger customer_messages_audit
  after insert on public.customer_messages
  for each row execute function private.audit_customer_messages();

-- 12. Grants -----------------------------------------------------------------------------------------------

do $$
declare
  v_fn regprocedure;
begin
  for v_fn in
    select p.oid::regprocedure
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in (
        'set_my_phone', 'list_my_messages', 'mark_my_message_read',
        'admin_list_customers', 'admin_customer_stats', 'admin_get_customer',
        'admin_list_customer_contacts', 'admin_list_customer_favorites', 'admin_list_customer_activity',
        'admin_update_customer', 'admin_set_customer_disabled',
        'admin_list_customer_notes', 'admin_add_customer_note', 'admin_delete_customer_note',
        'admin_list_message_templates', 'admin_list_customer_messages', 'admin_send_customer_message',
        'admin_export_customers')
  loop
    execute format('revoke execute on function %s from public, anon', v_fn);
    execute format('grant execute on function %s to authenticated', v_fn);
  end loop;
end;
$$;
