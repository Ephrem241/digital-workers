-- 0015: admin worker management (spec 0011).
--
--   * Only published (is_listed) and VERIFIED workers in an active category
--     are public. Pending workers were public until now.
--   * Verify, reject, suspend and restore go through functions that check the
--     move, the checklist and the note, and keep a history.
--   * A bought contact stays available: the worker cannot be deleted and the
--     phone number cannot be removed (it can be changed).
--   * Up to 5 photos per worker. Originals are in the private R2 bucket.
--     workers.photo_key is the public copy of the main photo, and exists only
--     while the worker is public. The outbox worker makes the copy.
--   * Workers are written only through functions. Direct table writes by
--     signed-in users are revoked.
--
-- Error codes added here:
--   DW007 photos need the worker's recorded consent (was: worker is hidden)
--   DW008 customers bought this phone number, so it cannot be removed
--   DW009 this status change is not allowed
--   DW010 the worker cannot be published yet (detail lists what is missing)
--   DW011 a worker has at most 5 photos
--   DW012 a note is required
--   DW013 identity and phone must be checked before verifying

-- 1. Columns and tables ---------------------------------------------------------
-- Column grants on workers are explicit (0002), so the new columns are not
-- readable by anon or authenticated.

alter table public.workers
  add column worker_number bigint generated always as identity,
  add column area text check (char_length(btrim(area)) between 1 and 80),
  add column suspended_from text check (suspended_from in ('pending', 'verified', 'rejected')),
  add constraint workers_worker_number_key unique (worker_number),
  add constraint workers_suspended_from_only_while_suspended
    check (suspended_from is null or verification_status = 'suspended');

comment on column public.workers.worker_number is 'Short number for admins, shown as DW00123.';
comment on column public.workers.area is 'Part of the city. Admin only: with the city it narrows down where a worker lives.';
comment on column public.workers.suspended_from is 'Status to go back to when the suspension is lifted.';

create table public.worker_private_details (
  worker_id   uuid primary key references public.workers (id) on delete cascade,
  full_name   text check (char_length(btrim(full_name)) between 1 and 120),
  email       text check (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.worker_private_details is
  'Personal details for admins only. Never public, never shown to buyers.';

create table public.worker_photos (
  id          uuid primary key default gen_random_uuid(),
  worker_id   uuid not null references public.workers (id) on delete cascade,
  -- The original, in the private bucket.
  photo_key   text not null unique
              check (photo_key ~ '^workers/[0-9a-f-]{36}/[0-9a-f]{32}\.(webp|jpg|png)$'),
  is_main     boolean not null default false,
  -- Key of the public copy that was asked for. workers.photo_key gets the same
  -- value once the copy exists. Null while the photo should not be public.
  public_key  text unique
              check (public_key ~ '^workers/[0-9a-f-]{36}/[0-9a-f]{32}\.(webp|jpg|png)$'),
  created_at  timestamptz not null default now(),
  constraint worker_photos_only_main_is_public check (is_main or public_key is null)
);
create index worker_photos_worker_idx on public.worker_photos (worker_id, created_at);
create unique index worker_photos_one_main_idx on public.worker_photos (worker_id) where is_main;

create table public.worker_status_history (
  id          bigint generated always as identity primary key,
  worker_id   uuid not null references public.workers (id) on delete cascade,
  old_status  text check (old_status in ('pending', 'verified', 'rejected', 'suspended')),
  new_status  text not null check (new_status in ('pending', 'verified', 'rejected', 'suspended')),
  checks      text[] not null default '{}'
              check (checks <@ array['id_seen', 'phone_confirmed', 'references_called']),
  note        text check (char_length(btrim(note)) between 1 and 500),
  -- Who decided. No foreign key: the decision outlives the account.
  actor_id    text,
  created_at  timestamptz not null default now()
);
create index worker_status_history_worker_idx on public.worker_status_history (worker_id, id desc);
comment on table public.worker_status_history is
  'Append-only: every verification decision, suspension and restore. Notes stay here, never in the audit log.';

-- No policies and no grants: only the functions below reach these tables.
alter table public.worker_private_details enable row level security;
alter table public.worker_photos enable row level security;
alter table public.worker_status_history enable row level security;
revoke all on public.worker_private_details, public.worker_photos, public.worker_status_history
  from public, anon, authenticated, service_role;

create trigger worker_private_details_set_updated_at
  before update on public.worker_private_details
  for each row execute function public.set_updated_at();

-- 2. Indexes for the admin list ---------------------------------------------------

-- array_to_string is only "stable" in general; for text[] it never varies.
create function private.skills_text(p_skills text[])
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$ select pg_catalog.array_to_string(p_skills, ' ') $$;
revoke execute on function private.skills_text(text[]) from public, anon, authenticated;

create index workers_status_created_idx on public.workers (verification_status, created_at desc, id);
create index workers_location_created_idx on public.workers (location_slug, created_at desc, id);
create index workers_skills_trgm_idx
  on public.workers using gin (private.skills_text(skills) extensions.gin_trgm_ops);
create index worker_private_details_full_name_trgm_idx
  on public.worker_private_details using gin (full_name extensions.gin_trgm_ops);

-- 3. Purchased contacts are permanent ----------------------------------------------

alter table public.contact_purchases drop constraint contact_purchases_worker_id_fkey;
alter table public.contact_purchases
  add constraint contact_purchases_worker_id_fkey
    foreign key (worker_id) references public.workers (id) on delete restrict;

create function private.worker_contacts_before_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.contact_purchases cp
    where cp.worker_id = old.worker_id and cp.revoked_at is null
  ) then
    raise exception 'Customers have bought this phone number. Change it instead of removing it.' using errcode = 'DW008';
  end if;
  return old;
end;
$$;
revoke execute on function private.worker_contacts_before_delete() from public, anon, authenticated;
create trigger worker_contacts_before_delete
  before delete on public.worker_contacts
  for each row execute function private.worker_contacts_before_delete();

-- Direct writes would skip the checklist, the notes and the publishing rules.
drop policy "workers: worker admins insert" on public.workers;
drop policy "workers: worker admins update" on public.workers;
drop policy "workers: worker admins delete" on public.workers;
drop policy "worker_contacts: worker admins insert" on public.worker_contacts;
drop policy "worker_contacts: worker admins update" on public.worker_contacts;
drop policy "worker_contacts: worker admins delete" on public.worker_contacts;
revoke insert, update, delete on public.workers, public.worker_contacts from authenticated;

-- 4. The public rule ---------------------------------------------------------------

drop policy "workers: public reads public workers, worker admins read all" on public.workers;
create policy "workers: public reads public workers, worker admins read all"
  on public.workers for select to anon, authenticated
  using (
    (
      is_listed
      and verification_status = 'verified'
      and exists (
        select 1 from public.categories c
        where c.id = category_id and c.is_active
      )
    )
    or (select public.has_admin_permission('workers'))
  );

-- The functions below are the latest versions (0009, 0012, 0013) with only
-- that rule changed. Their grants stay.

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

  -- Reads through RLS: only public workers are visible to customers. The
  -- status is checked again below because worker admins see every worker.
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

  if v_price is null or v_verification <> 'verified' then
    return query select 'not_available'::text, null::integer;
    return;
  end if;

  return query select 'payments_unavailable'::text, v_price;
end;
$$;

create or replace function public.list_my_saved_workers(
  p_limit      integer default 20,
  p_offset     integer default 0,
  p_query      text    default '',
  p_sort       text    default 'recent',
  p_worker_ids uuid[]  default null
)
returns table (
  worker_id uuid, display_name text, profession text, location text,
  photo_key text, verification_status text, unlock_price_santim integer,
  years_experience integer, skills text[], languages text[], availability text,
  has_contact boolean, saved_at timestamptz, total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
  v_patterns text[] := public.worker_search_patterns(p_query);
  v_sort text := coalesce(p_sort, 'recent');
begin
  if v_user is null then
    raise exception 'Sign in to view your saved workers.' using errcode = '42501';
  end if;

  if cardinality(p_worker_ids) > 3 then
    raise exception 'Compare at most 3 workers.' using errcode = '22023';
  end if;

  if v_sort not in ('recent', 'name', 'experience', 'price-low', 'price-high') then
    v_sort := 'recent';
  end if;

  return query
  select
    w.id, w.display_name, w.profession, w.location, w.photo_key,
    w.verification_status, w.unlock_price_santim, w.years_experience,
    w.skills, w.languages, w.availability,
    exists (
      select 1 from public.contact_purchases cp
      where cp.customer_id = v_user and cp.worker_id = w.id and cp.revoked_at is null
    ),
    s.created_at, count(*) over ()
  from public.saved_workers s
  join public.workers w on w.id = s.worker_id
  join public.categories c on c.id = w.category_id
  where s.customer_id = v_user
    and w.is_listed
    and w.verification_status = 'verified'
    and c.is_active
    and (p_worker_ids is null or w.id = any (p_worker_ids))
    and public.worker_matches_patterns(v_patterns, w.display_name, w.profession, c.name)
  order by
    case when v_sort = 'name' then lower(w.display_name) end asc nulls last,
    case when v_sort = 'experience' then w.years_experience end desc nulls last,
    case when v_sort = 'price-low' then w.unlock_price_santim end asc nulls last,
    case when v_sort = 'price-high' then w.unlock_price_santim end desc nulls last,
    s.created_at desc,
    w.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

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

create or replace function public.get_my_dashboard_summary()
returns table (
  contacts_count bigint, saved_count bigint,
  succeeded_payments_count bigint, total_spent_santim bigint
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
    raise exception 'Sign in to view your account.' using errcode = '42501';
  end if;

  return query
  select
    (select count(*) from public.contact_purchases cp
      where cp.customer_id = v_user and cp.revoked_at is null),
    (select count(*) from public.saved_workers s
      join public.workers w on w.id = s.worker_id
      join public.categories c on c.id = w.category_id
      where s.customer_id = v_user
        and w.is_listed
        and w.verification_status = 'verified'
        and c.is_active),
    (select count(*) from public.payments p
      where p.customer_id = v_user and p.status = 'succeeded'),
    (select coalesce(sum(p.amount_santim), 0)::bigint from public.payments p
      where p.customer_id = v_user and p.status = 'succeeded');
end;
$$;

create or replace function public.get_checkout(p_worker_id uuid)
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
    and v_worker.verification_status = 'verified'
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

create or replace function public.create_contact_payment(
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
    and w.verification_status = 'verified'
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

-- 5. Photos ------------------------------------------------------------------------

alter table private.outbox_jobs drop constraint outbox_jobs_kind_check;
alter table private.outbox_jobs add constraint outbox_jobs_kind_check
  check (kind in ('r2_delete_public', 'r2_delete_private', 'r2_publish_photo'));

-- Replaced below by workers_only_public_has_photo.
alter table public.workers drop constraint workers_hidden_has_no_photo;

-- Deleting the same public key again must run again: the copy may have been
-- finished after the first delete ran (see finish_photo_publish).
create function private.enqueue_r2_delete_again(p_key text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.outbox_jobs (kind, payload, idempotency_key)
  values ('r2_delete_public', jsonb_build_object('key', p_key), 'r2_delete_public:' || p_key)
  on conflict (idempotency_key) do update
    set status = 'pending', attempts = 0, next_attempt_at = now(), last_error = null;
$$;

create function private.enqueue_r2_delete_private(p_key text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.outbox_jobs (kind, payload, idempotency_key)
  values ('r2_delete_private', jsonb_build_object('key', p_key), 'r2_delete_private:' || p_key)
  on conflict (idempotency_key) do nothing;
$$;

-- Make the public copy match what should be public: the main photo of a
-- published, verified worker. Callers hold the worker's row lock.
create function private.sync_public_photo(p_worker_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_public boolean;
  v_photo record;
  v_key text;
begin
  select w.is_listed and w.verification_status = 'verified' into v_public
  from public.workers w where w.id = p_worker_id;

  if not coalesce(v_public, false) then
    for v_photo in
      select p.id, p.public_key from public.worker_photos p
      where p.worker_id = p_worker_id and p.public_key is not null
    loop
      perform private.enqueue_r2_delete(v_photo.public_key);
      update public.worker_photos p set public_key = null where p.id = v_photo.id;
    end loop;
    return;
  end if;

  select p.id, p.photo_key, p.public_key into v_photo
  from public.worker_photos p where p.worker_id = p_worker_id and p.is_main;
  if not found or v_photo.public_key is not null then
    return;
  end if;

  v_key := 'workers/' || p_worker_id::text || '/' || replace(gen_random_uuid()::text, '-', '')
           || substring(v_photo.photo_key from '\.[a-z]+$');
  update public.worker_photos p set public_key = v_key where p.id = v_photo.id;
  insert into private.outbox_jobs (kind, payload, idempotency_key)
  values ('r2_publish_photo', jsonb_build_object('key', v_key, 'source', v_photo.photo_key), 'r2_publish_photo:' || v_key);
end;
$$;

-- photo_key never outlives being public. Replaces the 0010 version, which
-- looked only at is_listed.
create or replace function private.workers_photo_before_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (new.is_listed and new.verification_status = 'verified') then
    if new.photo_key is not null and new.photo_key is distinct from old.photo_key then
      perform private.enqueue_r2_delete(new.photo_key);
    end if;
    new.photo_key := null;
  end if;
  if old.photo_key is not null and new.photo_key is distinct from old.photo_key then
    perform private.enqueue_r2_delete(old.photo_key);
  end if;
  return new;
end;
$$;
drop trigger workers_photo_before_update on public.workers;
create trigger workers_photo_before_update
  before update of photo_key, is_listed, verification_status on public.workers
  for each row execute function private.workers_photo_before_update();

create function private.workers_photo_after_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Photos are kept only with the worker's consent.
  if new.consent_recorded_at is null and old.consent_recorded_at is not null then
    delete from public.worker_photos p where p.worker_id = new.id;
  end if;
  perform private.sync_public_photo(new.id);
  return null;
end;
$$;
create trigger workers_photo_after_update
  after update of is_listed, verification_status, consent_recorded_at on public.workers
  for each row execute function private.workers_photo_after_update();

update public.workers set photo_key = null
where photo_key is not null and not (is_listed and verification_status = 'verified');
alter table public.workers add constraint workers_only_public_has_photo
  check (photo_key is null or (is_listed and verification_status = 'verified'));

create function private.worker_photos_after_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.enqueue_r2_delete_private(old.photo_key);
    if old.public_key is not null then
      perform private.enqueue_r2_delete(old.public_key);
      update public.workers w set photo_key = null
      where w.id = old.worker_id and w.photo_key = old.public_key;
    end if;
    return null;
  end if;
  if new.is_main then
    perform private.sync_public_photo(new.worker_id);
  end if;
  return null;
end;
$$;
create trigger worker_photos_after_change
  after insert or delete or update of is_main on public.worker_photos
  for each row execute function private.worker_photos_after_change();

-- The main photo is changing: take its public copy away first, because only
-- the main photo may have one (worker_photos_only_main_is_public).
create function private.clear_main_photo(p_worker_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text;
begin
  select p.public_key into v_key from public.worker_photos p
  where p.worker_id = p_worker_id and p.is_main;
  if v_key is not null then
    perform private.enqueue_r2_delete(v_key);
    update public.workers w set photo_key = null where w.id = p_worker_id and w.photo_key = v_key;
  end if;
  update public.worker_photos p set is_main = false, public_key = null
  where p.worker_id = p_worker_id and p.is_main;
end;
$$;

revoke execute on function private.enqueue_r2_delete_again(text) from public, anon, authenticated;
revoke execute on function private.enqueue_r2_delete_private(text) from public, anon, authenticated;
revoke execute on function private.sync_public_photo(uuid) from public, anon, authenticated;
revoke execute on function private.workers_photo_after_update() from public, anon, authenticated;
revoke execute on function private.worker_photos_after_change() from public, anon, authenticated;
revoke execute on function private.clear_main_photo(uuid) from public, anon, authenticated;

-- The outbox worker copied the photo to p_key in the public bucket. Use it if
-- it is still wanted; otherwise (suspended, hidden or replaced meanwhile)
-- delete the copy. Returns whether it is in use.
create function public.finish_photo_publish(p_key text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_worker uuid;
begin
  select p.worker_id into v_worker from public.worker_photos p where p.public_key = p_key;
  if found then
    -- Same order as every admin write: the worker row first.
    perform 1 from public.workers w where w.id = v_worker for update;
    if exists (select 1 from public.worker_photos p where p.public_key = p_key) then
      update public.workers w set photo_key = p_key
      where w.id = v_worker and w.photo_key is distinct from p_key;
      return true;
    end if;
  end if;
  perform private.enqueue_r2_delete_again(p_key);
  return false;
end;
$$;
revoke execute on function public.finish_photo_publish(text) from public, anon, authenticated;
grant execute on function public.finish_photo_publish(text) to service_role;

drop function public.admin_set_worker_photo(uuid, text);

create function public.admin_add_worker_photo(p_worker_id uuid, p_key text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_consent timestamptz;
  v_count integer;
  v_id uuid;
begin
  if not public.has_admin_permission('workers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if p_key is null or p_worker_id is null
     or p_key !~ ('^workers/' || p_worker_id::text || '/[0-9a-f]{32}\.(webp|jpg|png)$') then
    raise exception 'This photo does not belong to this worker.' using errcode = 'DW006';
  end if;

  select w.consent_recorded_at into v_consent from public.workers w where w.id = p_worker_id for update;
  if not found then
    raise exception 'Worker not found.' using errcode = 'P0002';
  end if;
  if v_consent is null then
    raise exception 'Record the worker''s consent before adding photos.' using errcode = 'DW007';
  end if;

  select count(*) into v_count from public.worker_photos p where p.worker_id = p_worker_id;
  if v_count >= 5 then
    raise exception 'A worker has at most 5 photos.' using errcode = 'DW011';
  end if;

  insert into public.worker_photos (worker_id, photo_key, is_main)
  values (p_worker_id, p_key, v_count = 0)
  returning id into v_id;
  return v_id;
end;
$$;

create function public.admin_set_main_photo(p_worker_id uuid, p_photo_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_main boolean;
begin
  if not public.has_admin_permission('workers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  perform 1 from public.workers w where w.id = p_worker_id for update;
  select p.is_main into v_main from public.worker_photos p
  where p.id = p_photo_id and p.worker_id = p_worker_id;
  if not found then
    raise exception 'Photo not found.' using errcode = 'P0002';
  end if;
  if v_main then
    return;
  end if;

  perform private.clear_main_photo(p_worker_id);
  update public.worker_photos p set is_main = true where p.id = p_photo_id;
end;
$$;

-- Removing the main photo makes the oldest one left the main photo.
create function public.admin_remove_worker_photo(p_worker_id uuid, p_photo_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_main boolean;
begin
  if not public.has_admin_permission('workers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  perform 1 from public.workers w where w.id = p_worker_id for update;
  delete from public.worker_photos p
  where p.id = p_photo_id and p.worker_id = p_worker_id
  returning p.is_main into v_main;
  if not found then
    raise exception 'Photo not found.' using errcode = 'P0002';
  end if;

  if v_main then
    update public.worker_photos p set is_main = true
    where p.id = (
      select x.id from public.worker_photos x
      where x.worker_id = p_worker_id order by x.created_at, x.id limit 1
    );
  end if;
end;
$$;

-- For the media-view-url Edge Function, which signs short-lived links.
create function public.admin_photo_keys(p_ids uuid[])
returns table (id uuid, photo_key text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('workers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_ids), 0) not between 1 and 100 then
    raise exception 'Ask for 1 to 100 photos.' using errcode = '22023';
  end if;
  return query select p.id, p.photo_key from public.worker_photos p where p.id = any (p_ids);
end;
$$;

-- 6. Status, publishing and price -----------------------------------------------------

-- What a worker still needs before it can be published, by field name.
create function private.missing_to_publish(p_worker_id uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select array_remove(array[
    case when not exists (select 1 from public.worker_contacts wc where wc.worker_id = w.id) then 'phone' end,
    case when btrim(w.bio) = '' then 'bio' end,
    case when cardinality(w.skills) = 0 then 'skills' end,
    case when cardinality(w.languages) = 0 then 'languages' end,
    case when w.consent_recorded_at is null then 'consent' end
  ], null)
  from public.workers w where w.id = p_worker_id;
$$;

create function private.require_publishable(p_worker_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_missing text[] := private.missing_to_publish(p_worker_id);
begin
  if cardinality(v_missing) > 0 then
    raise exception 'This worker cannot be published yet.'
      using errcode = 'DW010', detail = array_to_string(v_missing, ',');
  end if;
end;
$$;

-- The only place a status changes. p_restore lifts a suspension; otherwise
-- p_to is the decision. Writes one history row.
create function private.change_worker_status(
  p_worker_id uuid, p_to text, p_checks text[], p_note text, p_restore boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from text;
  v_before text;
  v_to text := p_to;
  v_note text := nullif(btrim(p_note), '');
  v_checks text[] := array(select distinct c from unnest(coalesce(p_checks, '{}')) c where c is not null order by c);
begin
  select w.verification_status, w.suspended_from into v_from, v_before
  from public.workers w where w.id = p_worker_id for update;
  if not found then
    raise exception 'Worker not found.' using errcode = 'P0002';
  end if;

  if p_restore then
    -- Suspensions from before this migration have no earlier status.
    v_to := coalesce(v_before, 'pending');
  end if;
  if v_to is null or v_to not in ('pending', 'verified', 'rejected', 'suspended')
     or v_to = v_from or (v_from = 'suspended') <> p_restore then
    raise exception 'This status change is not allowed.' using errcode = 'DW009';
  end if;

  if not p_restore then
    if v_to = 'verified' and not (v_checks @> array['id_seen', 'phone_confirmed']) then
      raise exception 'Check the identity and the phone number first.' using errcode = 'DW013';
    end if;
    if v_to in ('rejected', 'suspended') and v_note is null then
      raise exception 'A note is required.' using errcode = 'DW012';
    end if;
  end if;

  update public.workers w set
    verification_status = v_to,
    suspended_from = case when v_to = 'suspended' then v_from end
  where w.id = p_worker_id;

  insert into public.worker_status_history (worker_id, old_status, new_status, checks, note, actor_id)
  values (p_worker_id, v_from, v_to, v_checks, v_note, (select public.current_user_id()));
end;
$$;

revoke execute on function private.missing_to_publish(uuid) from public, anon, authenticated;
revoke execute on function private.require_publishable(uuid) from public, anon, authenticated;
revoke execute on function private.change_worker_status(uuid, text, text[], text, boolean) from public, anon, authenticated;

-- A verification decision on one worker.
create function public.admin_review_worker(
  p_id uuid, p_decision text, p_checks text[] default '{}', p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('workers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('pending', 'verified', 'rejected') then
    raise exception 'Unknown decision.' using errcode = '22023';
  end if;
  perform private.change_worker_status(p_id, p_decision, p_checks, p_note);
end;
$$;

-- publish, unpublish, suspend, restore or set_price, for 1 to 100 workers.
-- Each worker succeeds or fails alone; a failed one is returned with its code.
create function public.admin_update_workers(
  p_ids uuid[], p_action text, p_note text default null, p_price_santim integer default null
)
returns table (id uuid, ok boolean, code text, detail text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_detail text;
begin
  if not public.has_admin_permission('workers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_ids), 0) not between 1 and 100 or array_position(p_ids, null) is not null then
    raise exception 'Choose 1 to 100 workers.' using errcode = '22023';
  end if;
  if p_action is null or p_action not in ('publish', 'unpublish', 'suspend', 'restore', 'set_price') then
    raise exception 'Unknown action.' using errcode = '22023';
  end if;
  if p_action = 'set_price' and (p_price_santim is null or p_price_santim not between 100 and 100000000) then
    raise exception 'The price is out of range.' using errcode = '22023';
  end if;
  if p_action = 'suspend' and nullif(btrim(p_note), '') is null then
    raise exception 'A note is required.' using errcode = 'DW012';
  end if;
  if char_length(btrim(p_note)) > 500 then
    raise exception 'The note is too long.' using errcode = '22023';
  end if;

  -- One order for everyone, so two bulk actions cannot deadlock.
  for v_id in select distinct x from unnest(p_ids) x order by x loop
    begin
      perform 1 from public.workers w where w.id = v_id for update;
      if not found then
        raise exception 'Worker not found.' using errcode = 'P0002';
      end if;
      case p_action
        when 'publish' then
          perform private.require_publishable(v_id);
          update public.workers w set is_listed = true where w.id = v_id and not w.is_listed;
        when 'unpublish' then
          update public.workers w set is_listed = false where w.id = v_id and w.is_listed;
        when 'suspend' then
          perform private.change_worker_status(v_id, 'suspended', '{}', p_note);
        when 'restore' then
          perform private.change_worker_status(v_id, null, '{}', p_note, true);
        when 'set_price' then
          update public.workers w set unlock_price_santim = p_price_santim
          where w.id = v_id and w.unlock_price_santim <> p_price_santim;
      end case;
      id := v_id; ok := true; code := null; detail := null;
    exception when sqlstate 'P0002' or sqlstate 'DW009' or sqlstate 'DW010' then
      get stacked diagnostics v_detail = pg_exception_detail;
      id := v_id; ok := false; code := sqlstate; detail := nullif(v_detail, '');
    end;
    return next;
  end loop;
end;
$$;

-- 7. Create and edit --------------------------------------------------------------------

drop function public.admin_save_worker(uuid, text, text, text, text, text, integer, text, text[], text[],
  text, text, integer, boolean, boolean, text);

-- p_id null creates a worker, and may include the first decision. Editing
-- never changes the status: admin_review_worker does, with its checks.
create function public.admin_save_worker(
  p_id                  uuid,
  p_display_name        text,
  p_profession          text,
  p_category_slug       text,
  p_location            text,
  p_location_slug       text,
  p_years_experience    integer,
  p_bio                 text,
  p_skills              text[],
  p_languages           text[],
  p_availability        text,
  p_unlock_price_santim integer,
  p_consent             boolean,
  p_is_listed           boolean,
  p_phone_e164          text,
  p_full_name           text default null,
  p_email               text default null,
  p_area                text default null,
  p_decision            text default null,
  p_checks              text[] default '{}',
  p_note                text default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_category_id uuid;
  v_phone text := nullif(btrim(p_phone_e164), '');
  v_full_name text := nullif(btrim(p_full_name), '');
  v_email text := nullif(btrim(p_email), '');
  v_listed boolean := coalesce(p_is_listed, false);
begin
  if not public.has_admin_permission('workers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  select c.id into v_category_id from public.categories c where c.slug = p_category_slug;
  if v_category_id is null then
    raise exception 'Category not found.' using errcode = 'P0002';
  end if;

  if v_listed and not coalesce(p_consent, false) then
    raise exception 'A worker can be listed only with recorded consent.' using errcode = 'DW002';
  end if;

  if v_phone is not null and v_phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Phone number must be in E.164 format.' using errcode = 'DW003';
  end if;

  if p_decision is not null and (p_id is not null or p_decision not in ('pending', 'verified', 'rejected')) then
    raise exception 'The status cannot be set here.' using errcode = '22023';
  end if;

  if v_id is null then
    insert into public.workers (
      display_name, profession, category_id, location, location_slug, area,
      years_experience, bio, skills, languages, availability,
      verification_status, unlock_price_santim, consent_recorded_at, is_listed
    )
    values (
      btrim(p_display_name), btrim(p_profession), v_category_id,
      btrim(p_location), p_location_slug, nullif(btrim(p_area), ''), p_years_experience,
      coalesce(btrim(p_bio), ''), coalesce(p_skills, '{}'), coalesce(p_languages, '{}'),
      p_availability, 'pending', p_unlock_price_santim,
      case when p_consent then now() end, v_listed
    )
    returning workers.id into v_id;
  else
    update public.workers w set
      display_name        = btrim(p_display_name),
      profession          = btrim(p_profession),
      category_id         = v_category_id,
      location            = btrim(p_location),
      location_slug       = p_location_slug,
      area                = nullif(btrim(p_area), ''),
      years_experience    = p_years_experience,
      bio                 = coalesce(btrim(p_bio), ''),
      skills              = coalesce(p_skills, '{}'),
      languages           = coalesce(p_languages, '{}'),
      availability        = p_availability,
      unlock_price_santim = p_unlock_price_santim,
      -- Keep the original consent time while consent stays on.
      consent_recorded_at = case when p_consent then coalesce(w.consent_recorded_at, now()) end,
      is_listed           = v_listed
    where w.id = v_id;

    if not found then
      raise exception 'Worker not found.' using errcode = 'P0002';
    end if;
  end if;

  if v_phone is null then
    delete from public.worker_contacts wc where wc.worker_id = v_id;
  else
    insert into public.worker_contacts (worker_id, phone_e164)
    values (v_id, v_phone)
    on conflict (worker_id) do update set phone_e164 = excluded.phone_e164;
  end if;

  if v_full_name is null and v_email is null then
    delete from public.worker_private_details d where d.worker_id = v_id;
  else
    insert into public.worker_private_details (worker_id, full_name, email)
    values (v_id, v_full_name, v_email)
    on conflict (worker_id) do update set full_name = excluded.full_name, email = excluded.email;
  end if;

  -- After the phone number is stored. Failing here undoes everything above.
  if v_listed then
    perform private.require_publishable(v_id);
  end if;

  if p_decision in ('verified', 'rejected') then
    perform private.change_worker_status(v_id, p_decision, p_checks, p_note);
  end if;

  return v_id;
end;
$$;

-- 8. Reads -------------------------------------------------------------------------------

drop function public.admin_list_workers(text, text, text, integer, integer);
drop function public.admin_get_worker(uuid);

create function public.admin_list_workers(
  p_search text default null,
  p_category_slug text default null,
  p_location_slug text default null,
  p_status text default null,
  p_sort text default 'recent',
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id uuid, worker_number bigint, display_name text, profession text, category_slug text,
  category_name text, location text, years_experience integer, verification_status text,
  unlock_price_santim integer, photo_key text, main_photo_id uuid, is_listed boolean,
  has_phone boolean, created_at timestamptz, total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_search text := nullif(btrim(left(btrim(p_search), 80)), '');
  -- The search text is matched literally: escape the ilike wildcards.
  v_pattern text := '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  -- "DW00123", "dw123" or "123".
  v_number bigint := substring(upper(v_search) from '^(?:DW)?0*([1-9][0-9]{0,9})$')::bigint;
  v_category text := nullif(p_category_slug, '');
  v_location text := nullif(p_location_slug, '');
  v_status text := nullif(p_status, '');
  v_sort text := coalesce(p_sort, 'recent');
begin
  if not public.has_admin_permission('workers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if v_sort not in ('recent', 'oldest', 'name', 'experience', 'price-low', 'price-high') then
    v_sort := 'recent';
  end if;

  return query
  select
    w.id, w.worker_number, w.display_name, w.profession, c.slug, c.name, w.location,
    w.years_experience, w.verification_status, w.unlock_price_santim,
    w.photo_key,
    (select p.id from public.worker_photos p where p.worker_id = w.id and p.is_main),
    w.is_listed,
    exists (select 1 from public.worker_contacts wc where wc.worker_id = w.id),
    w.created_at,
    count(*) over ()
  from public.workers w
  join public.categories c on c.id = w.category_id
  where (v_search is null or w.id in (
      -- Separate lookups, so each can use its own index.
      select x.id from public.workers x where x.display_name ilike v_pattern
      union all
      select x.id from public.workers x where x.profession ilike v_pattern
      union all
      select x.id from public.workers x where private.skills_text(x.skills) ilike v_pattern
      union all
      select d.worker_id from public.worker_private_details d where d.full_name ilike v_pattern
      union all
      select x.id from public.workers x where x.worker_number = v_number
    ))
    and (v_category is null or c.slug = v_category)
    and (v_location is null or w.location_slug = v_location)
    and (
      v_status is null
      or (v_status = 'published' and w.is_listed)
      or (v_status = 'draft' and not w.is_listed)
      or w.verification_status = v_status
    )
  order by
    case when v_sort = 'oldest' then w.created_at end asc nulls last,
    case when v_sort = 'name' then lower(w.display_name) end asc nulls last,
    case when v_sort = 'experience' then w.years_experience end desc nulls last,
    case when v_sort = 'price-low' then w.unlock_price_santim end asc nulls last,
    case when v_sort = 'price-high' then w.unlock_price_santim end desc nulls last,
    w.created_at desc, w.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

create function public.admin_worker_counts()
returns table (total bigint, verified bigint, pending bigint, rejected bigint, suspended bigint, drafts bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('workers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  return query
  select count(*),
    count(*) filter (where w.verification_status = 'verified'),
    count(*) filter (where w.verification_status = 'pending'),
    count(*) filter (where w.verification_status = 'rejected'),
    count(*) filter (where w.verification_status = 'suspended'),
    count(*) filter (where not w.is_listed)
  from public.workers w;
end;
$$;

-- Cities in use, for the filter.
create function public.admin_worker_locations()
returns table (slug text, name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('workers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  return query
  select w.location_slug, min(w.location) from public.workers w group by w.location_slug order by 2 limit 200;
end;
$$;

create function public.admin_get_worker(p_id uuid)
returns table (
  id uuid, worker_number bigint, display_name text, full_name text, email text,
  profession text, category_slug text, category_name text, location text, location_slug text,
  area text, years_experience integer, bio text, skills text[], languages text[],
  availability text, verification_status text, suspended_from text, unlock_price_santim integer,
  photo_key text, photos jsonb, is_listed boolean, consent_recorded_at timestamptz,
  phone_e164 text, purchase_count bigint, created_at timestamptz, updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('workers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return query
  select
    w.id, w.worker_number, w.display_name, d.full_name, d.email,
    w.profession, c.slug, c.name, w.location, w.location_slug,
    w.area, w.years_experience, w.bio, w.skills, w.languages,
    w.availability, w.verification_status, w.suspended_from, w.unlock_price_santim,
    w.photo_key,
    (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'is_main', p.is_main)
              order by p.is_main desc, p.created_at, p.id), '[]'::jsonb)
       from public.worker_photos p where p.worker_id = w.id),
    w.is_listed, w.consent_recorded_at, wc.phone_e164,
    (select count(*) from public.contact_purchases cp where cp.worker_id = w.id),
    w.created_at, w.updated_at
  from public.workers w
  join public.categories c on c.id = w.category_id
  left join public.worker_contacts wc on wc.worker_id = w.id
  left join public.worker_private_details d on d.worker_id = w.id
  where w.id = p_id;
end;
$$;

create function public.admin_list_worker_history(p_id uuid)
returns table (
  id bigint, old_status text, new_status text, checks text[], note text,
  actor_name text, created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('workers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  return query
  select h.id, h.old_status, h.new_status, h.checks, h.note, a.full_name, h.created_at
  from public.worker_status_history h
  left join public.profiles a on a.id = h.actor_id
  where h.worker_id = p_id
  order by h.id desc
  limit 50;
end;
$$;

-- 9. Grants --------------------------------------------------------------------------------

do $$
declare
  v_fn regprocedure;
begin
  for v_fn in
    select p.oid::regprocedure from pg_catalog.pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in (
        'admin_add_worker_photo', 'admin_set_main_photo', 'admin_remove_worker_photo', 'admin_photo_keys',
        'admin_review_worker', 'admin_update_workers', 'admin_save_worker', 'admin_list_workers',
        'admin_worker_counts', 'admin_worker_locations', 'admin_get_worker', 'admin_list_worker_history')
  loop
    execute format('revoke execute on function %s from public, anon', v_fn);
    execute format('grant execute on function %s to authenticated', v_fn);
  end loop;
end;
$$;

-- 10. Audit ---------------------------------------------------------------------------------

-- The 0014 version, with area, rejected and restored. It no longer reports
-- photo_key: the outbox sets that, not a person. worker_photos has its own.
create or replace function private.audit_workers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_changed text[];
  v_details jsonb;
  v_kind text;
begin
  if tg_op = 'INSERT' then
    perform private.log_event('worker', 'worker_created', p_worker_id => new.id,
      p_details => jsonb_build_object('status', new.verification_status));
    return null;
  elsif tg_op = 'DELETE' then
    perform private.log_event('worker', 'worker_deleted', p_worker_id => old.id);
    return null;
  end if;

  v_changed := array_remove(array[
    case when new.display_name is distinct from old.display_name then 'name' end,
    case when new.profession is distinct from old.profession then 'profession' end,
    case when new.category_id is distinct from old.category_id then 'category' end,
    case when new.location is distinct from old.location
           or new.location_slug is distinct from old.location_slug then 'location' end,
    case when new.area is distinct from old.area then 'area' end,
    case when new.years_experience is distinct from old.years_experience then 'experience' end,
    case when new.bio is distinct from old.bio then 'about' end,
    case when new.skills is distinct from old.skills then 'skills' end,
    case when new.languages is distinct from old.languages then 'languages' end,
    case when new.availability is distinct from old.availability then 'availability' end,
    case when new.verification_status is distinct from old.verification_status then 'status' end,
    case when new.unlock_price_santim is distinct from old.unlock_price_santim then 'price' end,
    case when new.consent_recorded_at is distinct from old.consent_recorded_at then 'consent' end,
    case when new.is_listed is distinct from old.is_listed then 'listing' end
  ], null);
  if cardinality(v_changed) = 0 then
    return null;
  end if;

  v_kind := case
    when old.verification_status = 'suspended' and new.verification_status <> 'suspended' then 'worker_restored'
    when new.verification_status is distinct from old.verification_status then
      case new.verification_status
        when 'verified' then 'worker_verified'
        when 'rejected' then 'worker_rejected'
        when 'suspended' then 'worker_suspended'
        else 'worker_status_changed'
      end
    when new.is_listed and not old.is_listed then 'worker_listed'
    when old.is_listed and not new.is_listed then 'worker_hidden'
    when new.unlock_price_santim is distinct from old.unlock_price_santim then 'worker_price_changed'
    else 'worker_updated'
  end;

  v_details := jsonb_build_object('changed', to_jsonb(v_changed));
  if 'status' = any (v_changed) then
    v_details := v_details || jsonb_build_object('old_status', old.verification_status, 'status', new.verification_status);
  end if;
  if 'price' = any (v_changed) then
    v_details := v_details || jsonb_build_object('old_price_santim', old.unlock_price_santim, 'price_santim', new.unlock_price_santim);
  end if;

  perform private.log_event('worker', v_kind, p_worker_id => new.id, p_details => v_details);
  return null;
end;
$$;

create function private.audit_worker_photos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.log_event('worker', 'worker_photo_added', p_worker_id => new.worker_id);
  elsif tg_op = 'UPDATE' then
    if new.is_main and not old.is_main then
      perform private.log_event('worker', 'worker_main_photo_changed', p_worker_id => new.worker_id);
    end if;
  -- Deleting a worker removes its photos too: worker_deleted already says it.
  elsif exists (select 1 from public.workers w where w.id = old.worker_id) then
    perform private.log_event('worker', 'worker_photo_removed', p_worker_id => old.worker_id);
  end if;
  return null;
end;
$$;

-- Says which field changed, never its value.
create function private.audit_worker_private_details()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_worker uuid := case when tg_op = 'DELETE' then old.worker_id else new.worker_id end;
  v_changed text[];
begin
  -- Part of creating or deleting the worker: those events already say it.
  if not exists (
    select 1 from public.workers w
    where w.id = v_worker and (tg_op <> 'INSERT' or w.created_at <> now())
  ) then
    return null;
  end if;
  -- In INSERT, old is null, and in DELETE, new is.
  v_changed := array_remove(array[
    case when new.full_name is distinct from old.full_name then 'full name' end,
    case when new.email is distinct from old.email then 'email' end
  ], null);
  if cardinality(v_changed) > 0 then
    perform private.log_event('worker', 'worker_private_details_changed', p_worker_id => v_worker,
      p_details => jsonb_build_object('changed', to_jsonb(v_changed)));
  end if;
  return null;
end;
$$;

revoke execute on function private.audit_worker_photos() from public, anon, authenticated;
revoke execute on function private.audit_worker_private_details() from public, anon, authenticated;

create trigger worker_photos_audit
  after insert or update or delete on public.worker_photos
  for each row execute function private.audit_worker_photos();
create trigger worker_private_details_audit
  after insert or update or delete on public.worker_private_details
  for each row execute function private.audit_worker_private_details();
