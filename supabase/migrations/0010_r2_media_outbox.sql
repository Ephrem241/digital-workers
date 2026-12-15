-- 0010: worker photos move to Cloudflare R2, cleanup goes through an outbox
-- (spec 0004).
--
-- workers.photo_key holds the R2 object key ('workers/<worker id>/<hex>.webp').
-- Replacing or removing a photo, hiding a worker or deleting one writes an
-- outbox job in the same transaction (a trigger, so every path is covered).
-- The outbox-worker Edge Function deletes the object from R2 and purges its
-- cached URLs; Supabase Cron calls it every minute while jobs are waiting.

-- 1. photo_path becomes photo_key -------------------------------------------

alter table public.workers drop constraint workers_photo_path_check;
update public.workers set photo_path = null;  -- test photos lived in Supabase Storage
alter table public.workers rename column photo_path to photo_key;  -- column grants follow
alter table public.workers
  add constraint workers_photo_key_format
    check (photo_key ~ '^workers/[0-9a-f-]{36}/[0-9a-f]{32}\.(webp|jpg|png)$'),
  add constraint workers_hidden_has_no_photo
    check (is_listed or photo_key is null);

comment on column public.workers.photo_key is
  'R2 object key in the public media bucket. URLs are built from NEXT_PUBLIC_MEDIA_BASE_URL.';

-- 2. Supabase Storage is no longer used ---------------------------------------
-- The bucket itself is emptied and deleted in the dashboard (manual step).

drop policy if exists "worker-photos: admins read" on storage.objects;
drop policy if exists "worker-photos: admins insert" on storage.objects;
drop policy if exists "worker-photos: admins update" on storage.objects;
drop policy if exists "worker-photos: admins delete" on storage.objects;

-- 3. The outbox ---------------------------------------------------------------

create table private.outbox_jobs (
  id               bigint generated always as identity primary key,
  kind             text not null check (kind in ('r2_delete_public')),
  payload          jsonb not null,
  idempotency_key  text not null unique,
  status           text not null default 'pending'
                     check (status in ('pending', 'running', 'done', 'failed')),
  attempts         integer not null default 0,
  max_attempts     integer not null default 8,
  next_attempt_at  timestamptz not null default now(),
  last_error       text null check (char_length(last_error) <= 500),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

comment on table private.outbox_jobs is
  'Slow or third party work (R2 deletes, cache purges). Only the outbox-worker Edge Function processes it.';

create index outbox_jobs_due_idx on private.outbox_jobs (status, next_attempt_at);

alter table private.outbox_jobs enable row level security;
revoke all on private.outbox_jobs from public, anon, authenticated;

create trigger outbox_jobs_set_updated_at
  before update on private.outbox_jobs
  for each row execute function public.set_updated_at();

create function private.enqueue_r2_delete(p_key text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.outbox_jobs (kind, payload, idempotency_key)
  values ('r2_delete_public', jsonb_build_object('key', p_key), 'r2_delete_public:' || p_key)
  on conflict (idempotency_key) do nothing;
$$;

revoke execute on function private.enqueue_r2_delete(text) from public, anon, authenticated;

-- 4. Triggers on workers --------------------------------------------------------

create function private.workers_photo_before_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not new.is_listed then
    -- A hidden worker never keeps a photo (consent): delete old and new.
    if old.photo_key is not null then
      perform private.enqueue_r2_delete(old.photo_key);
    end if;
    if new.photo_key is not null and new.photo_key is distinct from old.photo_key then
      perform private.enqueue_r2_delete(new.photo_key);
    end if;
    new.photo_key := null;
  elsif old.photo_key is not null and new.photo_key is distinct from old.photo_key then
    perform private.enqueue_r2_delete(old.photo_key);
  end if;
  return new;
end;
$$;

create function private.workers_photo_after_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.photo_key is not null then
    perform private.enqueue_r2_delete(old.photo_key);
  end if;
  return old;
end;
$$;

revoke execute on function private.workers_photo_before_update() from public, anon, authenticated;
revoke execute on function private.workers_photo_after_delete() from public, anon, authenticated;

create trigger workers_photo_before_update
  before update of photo_key, is_listed on public.workers
  for each row execute function private.workers_photo_before_update();

create trigger workers_photo_after_delete
  after delete on public.workers
  for each row execute function private.workers_photo_after_delete();

-- 5. Functions that named photo_path --------------------------------------------

drop function public.admin_list_workers(text, text, text, integer, integer);
drop function public.admin_get_worker(uuid);
drop function public.admin_delete_worker(uuid);
drop function public.admin_set_worker_photo(uuid, text);
drop function public.search_public_workers(text, text[], text, boolean, integer, text, text, uuid, integer, integer);

create function public.admin_list_workers(
  p_search text default null,
  p_category_slug text default null,
  p_status text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id uuid, display_name text, profession text, category_slug text, category_name text,
  location text, years_experience integer, verification_status text,
  unlock_price_santim integer, photo_key text, is_listed boolean, has_phone boolean,
  created_at timestamptz, total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  -- The search text is matched literally: escape the ilike wildcards.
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
    w.id, w.display_name, w.profession, c.slug, c.name, w.location,
    w.years_experience, w.verification_status, w.unlock_price_santim,
    w.photo_key, w.is_listed,
    exists (select 1 from public.worker_contacts wc where wc.worker_id = w.id),
    w.created_at,
    count(*) over ()
  from public.workers w
  join public.categories c on c.id = w.category_id
  where (v_pattern is null or w.display_name ilike v_pattern or w.profession ilike v_pattern)
    and (nullif(p_category_slug, '') is null or c.slug = p_category_slug)
    and (
      nullif(p_status, '') is null
      or (p_status = 'listed' and w.is_listed)
      or (p_status = 'hidden' and not w.is_listed)
      or w.verification_status = p_status
    )
  order by w.created_at desc, w.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

create function public.admin_get_worker(p_id uuid)
returns table (
  id uuid, display_name text, profession text, category_slug text, location text,
  location_slug text, years_experience integer, bio text, skills text[], languages text[],
  availability text, verification_status text, unlock_price_santim integer, photo_key text,
  is_listed boolean, consent_recorded_at timestamptz, phone_e164 text, purchase_count bigint,
  created_at timestamptz, updated_at timestamptz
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
    w.id, w.display_name, w.profession, c.slug, w.location, w.location_slug,
    w.years_experience, w.bio, w.skills, w.languages, w.availability,
    w.verification_status, w.unlock_price_santim, w.photo_key, w.is_listed,
    w.consent_recorded_at, wc.phone_e164,
    (select count(*) from public.contact_purchases cp where cp.worker_id = w.id),
    w.created_at, w.updated_at
  from public.workers w
  join public.categories c on c.id = w.category_id
  left join public.worker_contacts wc on wc.worker_id = w.id
  where w.id = p_id;
end;
$$;

-- The delete trigger enqueues the photo cleanup.
create function public.admin_delete_worker(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  -- Lock the worker so a purchase cannot be recorded between check and delete.
  perform 1 from public.workers w where w.id = p_id for update;
  if not found then
    raise exception 'Worker not found.' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.contact_purchases cp where cp.worker_id = p_id) then
    raise exception 'Customers have bought this contact. Hide the profile instead.' using errcode = 'DW001';
  end if;

  delete from public.workers w where w.id = p_id;
end;
$$;

-- p_key null removes the photo. The update trigger enqueues the old object.
create function public.admin_set_worker_photo(p_id uuid, p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_listed boolean;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if p_key is not null and p_key !~ ('^workers/' || p_id::text || '/[0-9a-f]{32}\.(webp|jpg|png)$') then
    raise exception 'This photo does not belong to this worker.' using errcode = 'DW006';
  end if;

  select w.is_listed into v_listed from public.workers w where w.id = p_id for update;
  if not found then
    raise exception 'Worker not found.' using errcode = 'P0002';
  end if;

  if p_key is not null and not v_listed then
    raise exception 'List the worker before adding a photo.' using errcode = 'DW007';
  end if;

  update public.workers w set photo_key = p_key where w.id = p_id;
end;
$$;

create function public.search_public_workers(
  p_query text default '',
  p_categories text[] default null,
  p_location text default null,
  p_verified_only boolean default false,
  p_min_experience integer default 0,
  p_availability text default null,
  p_sort text default 'recommended',
  p_exclude_id uuid default null,
  p_limit integer default 12,
  p_offset integer default 0
)
returns table (
  id uuid, display_name text, profession text, category_slug text, location text,
  location_slug text, years_experience integer, availability text,
  verification_status text, unlock_price_santim integer, photo_key text, total_count bigint
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_patterns text[] := public.worker_search_patterns(p_query);
  v_categories text[] := nullif(coalesce(p_categories, '{}'), '{}');
  v_min_exp integer := least(greatest(coalesce(p_min_experience, 0), 0), 60);
  v_availability text := case
    when p_availability in ('full-time', 'part-time', 'live-in', 'flexible') then p_availability
  end;
  v_limit integer := least(greatest(coalesce(p_limit, 12), 1), 48);
  v_offset integer := least(greatest(coalesce(p_offset, 0), 0), 10000);
  v_sort text := coalesce(p_sort, 'recommended');
begin
  if v_sort not in ('recommended', 'experience', 'price-low', 'price-high') then
    v_sort := 'recommended';
  end if;

  return query
  select
    w.id, w.display_name, w.profession, c.slug, w.location, w.location_slug,
    w.years_experience, w.availability, w.verification_status, w.unlock_price_santim,
    w.photo_key, count(*) over ()
  from public.workers w
  join public.categories c on c.id = w.category_id
  where (v_categories is null or c.slug = any (v_categories))
    and (p_location is null or w.location_slug = p_location)
    and (not coalesce(p_verified_only, false) or w.verification_status = 'verified')
    and w.years_experience >= v_min_exp
    and (v_availability is null or w.availability = v_availability)
    and (p_exclude_id is null or w.id <> p_exclude_id)
    and public.worker_matches_patterns(v_patterns, w.display_name, w.profession, c.name)
  order by
    case when v_sort = 'recommended' then (w.verification_status = 'verified') end desc nulls last,
    case when v_sort in ('recommended', 'experience') then w.years_experience end desc nulls last,
    case when v_sort = 'price-low' then w.unlock_price_santim end asc nulls last,
    case when v_sort = 'price-high' then w.unlock_price_santim end desc nulls last,
    w.created_at desc,
    w.id
  limit v_limit
  offset v_offset;
end;
$$;

revoke execute on function public.admin_list_workers(text, text, text, integer, integer) from public, anon;
revoke execute on function public.admin_get_worker(uuid) from public, anon;
revoke execute on function public.admin_delete_worker(uuid) from public, anon;
revoke execute on function public.admin_set_worker_photo(uuid, text) from public, anon;
revoke execute on function public.search_public_workers(text, text[], text, boolean, integer, text, text, uuid, integer, integer) from public;

grant execute on function public.admin_list_workers(text, text, text, integer, integer) to authenticated;
grant execute on function public.admin_get_worker(uuid) to authenticated;
grant execute on function public.admin_delete_worker(uuid) to authenticated;
grant execute on function public.admin_set_worker_photo(uuid, text) to authenticated;
grant execute on function public.search_public_workers(text, text[], text, boolean, integer, text, text, uuid, integer, integer) to anon, authenticated;

-- 6. Worker side of the outbox (service role only) -------------------------------

-- Claims due jobs. Each claim counts as an attempt, so a worker that keeps
-- crashing still ends in 'failed'. A job left 'running' for 10 minutes is
-- claimable again.
create function public.claim_outbox_jobs(p_limit integer default 10)
returns table (id bigint, kind text, payload jsonb, attempts integer)
language plpgsql
security definer
set search_path = ''
as $$
begin
  update private.outbox_jobs j set
    status = 'failed',
    last_error = coalesce(j.last_error, 'Stopped while running too many times.')
  where j.status = 'running'
    and j.updated_at < now() - interval '10 minutes'
    and j.attempts >= j.max_attempts;

  return query
  with due as (
    select j.id from private.outbox_jobs j
    where (j.status = 'pending' and j.next_attempt_at <= now())
       or (j.status = 'running' and j.updated_at < now() - interval '10 minutes')
    order by j.next_attempt_at, j.id
    limit least(greatest(coalesce(p_limit, 10), 1), 50)
    for update skip locked
  )
  update private.outbox_jobs j set
    status = 'running',
    attempts = j.attempts + 1
  from due
  where j.id = due.id
  returning j.id, j.kind, j.payload, j.attempts;
end;
$$;

create function public.finish_outbox_job(p_id bigint, p_ok boolean, p_error text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_ok then
    update private.outbox_jobs j set status = 'done', last_error = null
    where j.id = p_id and j.status = 'running';
  else
    update private.outbox_jobs j set
      status = case when j.attempts >= j.max_attempts then 'failed' else 'pending' end,
      next_attempt_at = now() + make_interval(mins => power(2, j.attempts)::integer),
      last_error = left(coalesce(p_error, 'Unknown error'), 500)
    where j.id = p_id and j.status = 'running';
  end if;
end;
$$;

revoke execute on function public.claim_outbox_jobs(integer) from public, anon, authenticated;
revoke execute on function public.finish_outbox_job(bigint, boolean, text) from public, anon, authenticated;
grant execute on function public.claim_outbox_jobs(integer) to service_role;
grant execute on function public.finish_outbox_job(bigint, boolean, text) to service_role;

-- Failed jobs, shown on the admin dashboard.
create function public.admin_list_failed_jobs()
returns table (
  id bigint, kind text, subject text, attempts integer, last_error text,
  created_at timestamptz, updated_at timestamptz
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
  select j.id, j.kind, j.payload ->> 'key', j.attempts, j.last_error, j.created_at, j.updated_at
  from private.outbox_jobs j
  where j.status = 'failed'
  order by j.updated_at desc, j.id desc
  limit 50;
end;
$$;

revoke execute on function public.admin_list_failed_jobs() from public, anon;
grant execute on function public.admin_list_failed_jobs() to authenticated;

-- 7. Supabase Cron calls the outbox worker every minute ----------------------------
-- The URL and the shared secret are read from Vault at run time (set them per
-- environment, see docs/admin.md). Nothing is sent while no job is waiting or
-- while the secrets are missing.

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

select cron.schedule(
  'outbox-worker-every-minute',
  '* * * * *',
  $cron$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'outbox_worker_url'),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-outbox-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'outbox_worker_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 30000
    )
    where exists (select 1 from vault.decrypted_secrets where name = 'outbox_worker_url')
      and exists (select 1 from vault.decrypted_secrets where name = 'outbox_worker_secret')
      and exists (
        select 1 from private.outbox_jobs
        where (status = 'pending' and next_attempt_at <= now())
           or (status = 'running' and updated_at < now() - interval '10 minutes')
      );
  $cron$
);
