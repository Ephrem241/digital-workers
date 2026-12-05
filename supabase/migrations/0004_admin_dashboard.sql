-- 0004: admin dashboard. Worker management RPCs, overview stats and the
-- worker photo bucket.
--
-- Every function here is SECURITY DEFINER and starts with an is_admin()
-- check, raising 42501 otherwise. The website's Server Actions call them, and
-- the mobile app or a future admin tool can call the same functions, so the
-- rules live here:
--   * A worker can be listed (public) only with recorded consent.
--   * A worker that customers have bought cannot be deleted, because deleting
--     would cascade to contact_purchases and take away access customers paid
--     for. Admins hide the profile instead (is_listed = false); customers keep
--     the contact (see 0003).
--   * Phone numbers are validated as E.164 and stored only in worker_contacts.
--
-- Categories need no functions: admins write the table directly and its RLS
-- policies (0002) allow only admins. Deleting a category that still has
-- workers fails on the foreign key (23503).
--
-- Error codes the app maps to messages:
--   42501  not an admin            P0002  worker or category not found
--   DW001  worker has purchases    DW002  listing needs consent
--   DW003  invalid phone number    23514  a check constraint failed

-- ---------------------------------------------------------------------------
-- Indexes for the admin lists (newest first over all rows).
-- ---------------------------------------------------------------------------

create index workers_created_idx on public.workers (created_at desc);
create index payments_created_idx on public.payments (created_at desc);

-- ---------------------------------------------------------------------------
-- admin_list_workers: one page of workers (listed and hidden), newest first.
--   p_search   matches name or profession (case-insensitive, literal text)
--   p_status   'listed' | 'hidden' | a verification status | null for all
-- total_count repeats the number of matches on every row.
-- ---------------------------------------------------------------------------

create function public.admin_list_workers(
  p_search        text default null,
  p_category_slug text default null,
  p_status        text default null,
  p_limit         integer default 20,
  p_offset        integer default 0
)
returns table (
  id                   uuid,
  display_name         text,
  profession           text,
  category_slug        text,
  category_name        text,
  location             text,
  years_experience     integer,
  verification_status  text,
  unlock_price_santim  integer,
  photo_path           text,
  is_listed            boolean,
  has_phone            boolean,
  created_at           timestamptz,
  total_count          bigint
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
    w.photo_path, w.is_listed,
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

revoke execute on function public.admin_list_workers(text, text, text, integer, integer) from public, anon;
grant execute on function public.admin_list_workers(text, text, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- admin_get_worker: everything the edit form needs, including the phone
-- number and how many customers bought the contact. No row if not found.
-- ---------------------------------------------------------------------------

create function public.admin_get_worker(p_id uuid)
returns table (
  id                   uuid,
  display_name         text,
  profession           text,
  category_slug        text,
  location             text,
  location_slug        text,
  years_experience     integer,
  bio                  text,
  skills               text[],
  languages            text[],
  availability         text,
  verification_status  text,
  unlock_price_santim  integer,
  photo_path           text,
  is_listed            boolean,
  consent_recorded_at  timestamptz,
  phone_e164           text,
  purchase_count       bigint,
  created_at           timestamptz,
  updated_at           timestamptz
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
    w.verification_status, w.unlock_price_santim, w.photo_path, w.is_listed,
    w.consent_recorded_at, wc.phone_e164,
    (select count(*) from public.contact_purchases cp where cp.worker_id = w.id),
    w.created_at, w.updated_at
  from public.workers w
  join public.categories c on c.id = w.category_id
  left join public.worker_contacts wc on wc.worker_id = w.id
  where w.id = p_id;
end;
$$;

revoke execute on function public.admin_get_worker(uuid) from public, anon;
grant execute on function public.admin_get_worker(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- admin_save_worker: create (p_id null) or replace a worker's details and
-- phone number in one transaction. Returns the worker id.
--   p_consent    the worker agreed to be listed. Turning it off clears the
--                recorded consent time and hides the profile.
--   p_is_listed  show the profile publicly. Needs consent (DW002).
--   p_phone_e164 null or '' removes the number; otherwise must be E.164.
-- Field limits are the table's check constraints (23514).
-- ---------------------------------------------------------------------------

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
  p_verification_status text,
  p_unlock_price_santim integer,
  p_consent             boolean,
  p_is_listed           boolean,
  p_phone_e164          text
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
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  select c.id into v_category_id from public.categories c where c.slug = p_category_slug;
  if v_category_id is null then
    raise exception 'Category not found.' using errcode = 'P0002';
  end if;

  if coalesce(p_is_listed, false) and not coalesce(p_consent, false) then
    raise exception 'A worker can be listed only with recorded consent.' using errcode = 'DW002';
  end if;

  if v_phone is not null and v_phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Phone number must be in E.164 format.' using errcode = 'DW003';
  end if;

  if v_id is null then
    insert into public.workers (
      display_name, profession, category_id, location, location_slug,
      years_experience, bio, skills, languages, availability,
      verification_status, unlock_price_santim, consent_recorded_at, is_listed
    )
    values (
      btrim(p_display_name), btrim(p_profession), v_category_id,
      btrim(p_location), p_location_slug, p_years_experience,
      coalesce(btrim(p_bio), ''), coalesce(p_skills, '{}'), coalesce(p_languages, '{}'),
      p_availability, p_verification_status, p_unlock_price_santim,
      case when p_consent then now() end,
      coalesce(p_is_listed, false)
    )
    returning workers.id into v_id;
  else
    update public.workers w set
      display_name        = btrim(p_display_name),
      profession          = btrim(p_profession),
      category_id         = v_category_id,
      location            = btrim(p_location),
      location_slug       = p_location_slug,
      years_experience    = p_years_experience,
      bio                 = coalesce(btrim(p_bio), ''),
      skills              = coalesce(p_skills, '{}'),
      languages           = coalesce(p_languages, '{}'),
      availability        = p_availability,
      verification_status = p_verification_status,
      unlock_price_santim = p_unlock_price_santim,
      -- Keep the original consent time while consent stays on.
      consent_recorded_at = case when p_consent then coalesce(w.consent_recorded_at, now()) end,
      is_listed           = coalesce(p_is_listed, false)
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

  return v_id;
end;
$$;

revoke execute on function public.admin_save_worker(
  uuid, text, text, text, text, text, integer, text, text[], text[], text, text, integer, boolean, boolean, text
) from public, anon;
grant execute on function public.admin_save_worker(
  uuid, text, text, text, text, text, integer, text, text[], text[], text, text, integer, boolean, boolean, text
) to authenticated;

-- ---------------------------------------------------------------------------
-- admin_delete_worker: delete a worker nobody has bought (DW001 otherwise).
-- Returns the photo path so the caller can remove the stored file.
-- ---------------------------------------------------------------------------

create function public.admin_delete_worker(p_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_photo text;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  -- Lock the worker so a purchase cannot be recorded between check and delete.
  select w.photo_path into v_photo from public.workers w where w.id = p_id for update;
  if not found then
    raise exception 'Worker not found.' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.contact_purchases cp where cp.worker_id = p_id) then
    raise exception 'Customers have bought this contact. Hide the profile instead.' using errcode = 'DW001';
  end if;

  delete from public.workers w where w.id = p_id;
  return v_photo;
end;
$$;

revoke execute on function public.admin_delete_worker(uuid) from public, anon;
grant execute on function public.admin_delete_worker(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- admin_set_worker_photo: point a worker at an uploaded photo (or null to
-- remove it). The path must be inside the worker's own folder. Returns the
-- previous path so the caller can delete the old file.
-- ---------------------------------------------------------------------------

create function public.admin_set_worker_photo(p_id uuid, p_path text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old text;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if p_path is not null and p_path !~ ('^workers/' || p_id::text || '/[a-z0-9-]{1,64}\.(jpg|png|webp)$') then
    raise exception 'Invalid photo path.' using errcode = '22023';
  end if;

  select w.photo_path into v_old from public.workers w where w.id = p_id for update;
  if not found then
    raise exception 'Worker not found.' using errcode = 'P0002';
  end if;

  update public.workers w set photo_path = p_path where w.id = p_id;
  return v_old;
end;
$$;

revoke execute on function public.admin_set_worker_photo(uuid, text) from public, anon;
grant execute on function public.admin_set_worker_photo(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- admin_stats: counts and recent activity for the overview page.
-- ---------------------------------------------------------------------------

create function public.admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'total_workers',     (select count(*) from public.workers),
    'listed_workers',    (select count(*) from public.workers where is_listed),
    'verified_workers',  (select count(*) from public.workers where verification_status = 'verified'),
    'pending_workers',   (select count(*) from public.workers where verification_status = 'pending'),
    'active_categories', (select count(*) from public.categories where is_active),
    'total_customers',   (select count(*) from public.profiles where role = 'customer'),
    'recent_workers', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]'::jsonb)
      from (
        select w.id, w.display_name, w.profession, w.is_listed, w.verification_status, w.created_at
        from public.workers w
        order by w.created_at desc
        limit 5
      ) r
    ),
    'recent_payments', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]'::jsonb)
      from (
        select p.id, p.amount_santim, p.status, p.created_at, w.display_name as worker_name
        from public.payments p
        left join public.workers w on w.id = p.worker_id
        order by p.created_at desc
        limit 10
      ) r
    )
  );
end;
$$;

revoke execute on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;

-- ---------------------------------------------------------------------------
-- Worker photos: public bucket (photos appear on public profiles), admin-only
-- writes. Files live at workers/<worker id>/<random>.<ext>; a new name per
-- upload so CDN copies of an old photo are never served for a new one.
-- Only upload a photo with the worker's consent.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('worker-photos', 'worker-photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "worker-photos: admins read"
  on storage.objects for select to authenticated
  using (bucket_id = 'worker-photos' and (select public.is_admin()));

create policy "worker-photos: admins insert"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'worker-photos' and (select public.is_admin()));

create policy "worker-photos: admins update"
  on storage.objects for update to authenticated
  using (bucket_id = 'worker-photos' and (select public.is_admin()))
  with check (bucket_id = 'worker-photos' and (select public.is_admin()));

create policy "worker-photos: admins delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'worker-photos' and (select public.is_admin()));
