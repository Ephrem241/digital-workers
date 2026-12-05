-- 0002: categories, workers, phone numbers, payments, contact purchases,
-- per-account rate limits and the contact-unlock RPCs.
--
-- The rules that decide who may see a phone number live here, so the website
-- and the future mobile app share them:
--   * Phone numbers are in worker_contacts, never in workers. A customer can
--     read a row only if they have a contact_purchases row for that worker
--     (or they are an admin).
--   * A contact_purchases row is written only after the payment provider has
--     confirmed a payment (build step 8). There is no provider yet, so no
--     customer-facing code path creates one.
--   * Money is integer santim. The price is read from workers on the server,
--     never taken from the client.
--   * Refunds are recorded on payments but do not remove access (decision
--     pending with the project owner).

create extension if not exists pg_trgm with schema extensions;

-- Internal helpers that PostgREST does not expose.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Categories (admins manage them; the list below is the initial seed)
-- ---------------------------------------------------------------------------

create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique
              check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60),
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.categories enable row level security;

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

insert into public.categories (slug, name, sort_order) values
  ('nannies', 'Nannies', 10),
  ('drivers', 'Drivers', 20),
  ('delivery-workers', 'Delivery Workers', 30),
  ('houseworkers', 'Houseworkers', 40),
  ('chefs', 'Chefs', 50),
  ('tutors', 'Tutors', 60),
  ('caregivers', 'Caregivers', 70),
  ('other-professionals', 'Other Professionals', 80);

revoke all on public.categories from anon, authenticated;
grant select on public.categories to anon, authenticated;
grant insert, update, delete on public.categories to authenticated;

create policy "categories: public reads active, admins read all"
  on public.categories for select
  to anon, authenticated
  using (is_active or (select public.is_admin()));

create policy "categories: admins insert"
  on public.categories for insert to authenticated
  with check ((select public.is_admin()));

create policy "categories: admins update"
  on public.categories for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "categories: admins delete"
  on public.categories for delete to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Workers: public profile data only. No phone number in this table, ever.
-- ---------------------------------------------------------------------------

create table public.workers (
  id                   uuid primary key default gen_random_uuid(),
  display_name         text not null check (char_length(btrim(display_name)) between 1 and 80),
  profession           text not null check (char_length(btrim(profession)) between 1 and 80),
  category_id          uuid not null references public.categories (id) on delete restrict,
  location             text not null check (char_length(btrim(location)) between 1 and 80),
  location_slug        text not null
                       check (location_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(location_slug) <= 60),
  years_experience     integer not null default 0 check (years_experience between 0 and 60),
  bio                  text not null default '' check (char_length(bio) <= 2000),
  skills               text[] not null default '{}' check (cardinality(skills) <= 20),
  languages            text[] not null default '{}' check (cardinality(languages) <= 10),
  availability         text not null default 'flexible'
                       check (availability in ('full-time', 'part-time', 'live-in', 'flexible')),
  verification_status  text not null default 'pending'
                       check (verification_status in ('pending', 'verified', 'rejected', 'suspended')),
  -- Price to unlock this worker's contact, in santim. Read by the server when
  -- a payment starts; the browser's copy is display only.
  unlock_price_santim  integer not null check (unlock_price_santim between 100 and 100000000),
  -- Path in Supabase Storage. Only with the worker's consent.
  photo_path           text check (char_length(photo_path) <= 300),
  -- Hidden profiles are invisible to the public and cannot be unlocked.
  is_listed            boolean not null default false,
  -- When an admin recorded the worker's consent to being listed.
  consent_recorded_at  timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint workers_listed_requires_consent
    check (not is_listed or consent_recorded_at is not null)
);

comment on table public.workers is
  'Public worker profiles. Phone numbers live in worker_contacts.';

alter table public.workers enable row level security;

create trigger workers_set_updated_at
  before update on public.workers
  for each row execute function public.set_updated_at();

-- Browse: filter by category and location among listed workers.
create index workers_listed_category_location_idx
  on public.workers (category_id, location_slug)
  where is_listed;
create index workers_listed_location_idx
  on public.workers (location_slug)
  where is_listed;
-- Search by name or profession (ilike '%term%').
create index workers_display_name_trgm_idx
  on public.workers using gin (display_name extensions.gin_trgm_ops);
create index workers_profession_trgm_idx
  on public.workers using gin (profession extensions.gin_trgm_ops);

-- The public may read listed workers, but not every column: consent and
-- bookkeeping fields stay with admins. Column grants enforce that.
revoke all on public.workers from anon, authenticated;
grant select (
  id, display_name, profession, category_id, location, location_slug,
  years_experience, bio, skills, languages, availability,
  verification_status, unlock_price_santim, photo_path, created_at
) on public.workers to anon, authenticated;
-- Admin writes (RLS narrows these to admins). Admins read the remaining
-- columns through the admin dashboard's own queries in build step 7.
grant insert, update, delete on public.workers to authenticated;

create policy "workers: public reads listed, admins read all"
  on public.workers for select
  to anon, authenticated
  using (is_listed or (select public.is_admin()));

create policy "workers: admins insert"
  on public.workers for insert to authenticated
  with check ((select public.is_admin()));

create policy "workers: admins update"
  on public.workers for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "workers: admins delete"
  on public.workers for delete to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Payments: one row per checkout with the provider.
-- Written only by the server-side payment integration (build step 8), never
-- by customers, so customers get no insert or update privilege.
-- ---------------------------------------------------------------------------

create table public.payments (
  id                  uuid primary key default gen_random_uuid(),
  -- Kept (set null) if the account is deleted: payments are financial records.
  customer_id         uuid references public.profiles (id) on delete set null,
  worker_id           uuid references public.workers (id) on delete set null,
  -- Decided on the server from workers.unlock_price_santim when the payment starts.
  amount_santim       integer not null check (amount_santim > 0),
  currency            text not null default 'ETB' check (currency = 'ETB'),
  provider            text not null check (char_length(provider) between 1 and 40),
  provider_reference  text not null check (char_length(provider_reference) between 1 and 200),
  status              text not null default 'pending'
                      check (status in ('pending', 'succeeded', 'failed', 'cancelled', 'refunded')),
  succeeded_at        timestamptz,
  refunded_at         timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  -- The webhook can arrive more than once; the reference identifies the event.
  constraint payments_provider_reference_key unique (provider, provider_reference),
  constraint payments_succeeded_has_time check (status <> 'succeeded' or succeeded_at is not null)
);

alter table public.payments enable row level security;

create trigger payments_set_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

create index payments_customer_created_idx on public.payments (customer_id, created_at desc);

revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;

create policy "payments: customers read own, admins read all"
  on public.payments for select to authenticated
  using (customer_id = (select auth.uid()) or (select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Contact purchases: permanent access to one worker's contact.
-- ---------------------------------------------------------------------------

create table public.contact_purchases (
  id             uuid primary key default gen_random_uuid(),
  customer_id    uuid not null references public.profiles (id) on delete cascade,
  worker_id      uuid not null references public.workers (id) on delete cascade,
  -- The verified payment that paid for it. One payment buys one contact.
  payment_id     uuid not null unique references public.payments (id) on delete restrict,
  price_santim   integer not null check (price_santim > 0),
  created_at     timestamptz not null default now(),
  -- A customer is never recorded (or charged) twice for the same contact.
  constraint contact_purchases_customer_worker_key unique (customer_id, worker_id)
);

comment on table public.contact_purchases is
  'Rows exist only for verified payments. Refunds do not delete them (access is kept until decided otherwise).';

alter table public.contact_purchases enable row level security;

create index contact_purchases_customer_created_idx
  on public.contact_purchases (customer_id, created_at desc);
create index contact_purchases_worker_idx on public.contact_purchases (worker_id);

revoke all on public.contact_purchases from anon, authenticated;
grant select on public.contact_purchases to authenticated;

create policy "contact_purchases: customers read own, admins read all"
  on public.contact_purchases for select to authenticated
  using (customer_id = (select auth.uid()) or (select public.is_admin()));

-- has_contact_access(): has the signed-in customer bought this contact?
-- security definer so the worker_contacts policy can check purchases without
-- depending on contact_purchases' own policies.
create function public.has_contact_access(p_worker_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.contact_purchases
    where customer_id = (select auth.uid()) and worker_id = p_worker_id
  );
$$;

revoke execute on function public.has_contact_access(uuid) from public, anon;
grant execute on function public.has_contact_access(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Worker contacts: the phone numbers. Admin-managed, purchase-gated.
-- ---------------------------------------------------------------------------

create table public.worker_contacts (
  worker_id   uuid primary key references public.workers (id) on delete cascade,
  -- E.164, for example +251911234567.
  phone_e164  text not null check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.worker_contacts is
  'Phone numbers. Readable only by admins and by customers who bought the contact. Never cache.';

alter table public.worker_contacts enable row level security;

create trigger worker_contacts_set_updated_at
  before update on public.worker_contacts
  for each row execute function public.set_updated_at();

-- anon gets nothing: a signed-out visitor can never read a phone number.
revoke all on public.worker_contacts from anon, authenticated;
grant select, insert, update, delete on public.worker_contacts to authenticated;

create policy "worker_contacts: buyers and admins read"
  on public.worker_contacts for select to authenticated
  using ((select public.is_admin()) or public.has_contact_access(worker_id));

create policy "worker_contacts: admins insert"
  on public.worker_contacts for insert to authenticated
  with check ((select public.is_admin()));

create policy "worker_contacts: admins update"
  on public.worker_contacts for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy "worker_contacts: admins delete"
  on public.worker_contacts for delete to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------
-- Per-account rate limits, kept in Postgres (app servers hold no state).
-- Fixed windows: one counter row per (user, action, window).
-- ---------------------------------------------------------------------------

create table private.rate_limit_counters (
  user_id       uuid not null references auth.users (id) on delete cascade,
  action        text not null,
  window_start  timestamptz not null,
  hits          integer not null default 0,
  primary key (user_id, action, window_start)
);

alter table private.rate_limit_counters enable row level security;
-- No policies and no grants: only the definer function below touches it.
revoke all on private.rate_limit_counters from public, anon, authenticated;

-- Count one hit for the signed-in user and return whether it is within
-- p_max hits per p_window. Also deletes this user's expired windows for the
-- action, so the table stays small.
create function private.consume_rate_limit(p_action text, p_max integer, p_window interval)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_window timestamptz := date_bin(p_window, now(), timestamptz '2000-01-01 00:00:00+00');
  v_hits integer;
begin
  if v_user is null then
    return false;
  end if;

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

revoke execute on function private.consume_rate_limit(text, integer, interval) from public, anon;
-- The RPCs below run as the caller (security invoker), so the caller needs
-- these. The private schema is not exposed over the API, so customers cannot
-- call it directly.
grant usage on schema private to authenticated;
grant execute on function private.consume_rate_limit(text, integer, interval) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: start_contact_unlock(worker)
-- Called when a customer selects "Unlock Contact". Returns one row:
--   status: 'already_unlocked' | 'payments_unavailable' | 'not_available'
--           | 'rate_limited'
--   price_santim: the server-decided price (null unless payments_unavailable)
-- Raises 42501 when not signed in.
--
-- No payment provider is integrated, so this never creates a payment and
-- never grants access. Build step 8 replaces 'payments_unavailable' with
-- creating a pending payment at the server-decided price and returning the
-- provider's checkout details.
-- ---------------------------------------------------------------------------

create function public.start_contact_unlock(p_worker_id uuid)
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

  -- 20 unlock attempts per account per hour.
  if not private.consume_rate_limit('contact_unlock', 20, interval '1 hour') then
    return query select 'rate_limited'::text, null::integer;
    return;
  end if;

  -- Reads through RLS: only listed workers are visible to customers.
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

revoke execute on function public.start_contact_unlock(uuid) from public, anon;
grant execute on function public.start_contact_unlock(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: get_worker_contact(worker)
-- The app's way to read a phone number. Returns one row:
--   status: 'unlocked' | 'locked' | 'missing' | 'rate_limited'
--   phone_e164: only when status = 'unlocked'
-- Raises 42501 when not signed in.
--
-- Runs as the caller, so worker_contacts' RLS decides access. Each successful
-- read counts towards a per-account limit (300 per hour) to slow scraping.
-- Reading the table directly is still limited by RLS to contacts the customer
-- bought; the counter is on this path, which every client uses.
-- ---------------------------------------------------------------------------

create function public.get_worker_contact(p_worker_id uuid)
returns table (status text, phone_e164 text)
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_phone text;
begin
  if (select auth.uid()) is null then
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

revoke execute on function public.get_worker_contact(uuid) from public, anon;
grant execute on function public.get_worker_contact(uuid) to authenticated;
