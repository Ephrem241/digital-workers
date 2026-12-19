-- 0016: worker form completion (spec 0012).
--
--   * specialization: optional, public, shown under the profession.
--   * neighborhood: optional, admin only. With the city and the sub-city
--     (workers.area) it comes close to a home address.
--   * first_published_at: set the first time a worker is published, never
--     cleared. Not published and never published is a Draft; not published
--     but published before is Unpublished.
--   * In Addis Ababa the sub-city must be one of the city's 11 sub-cities.
--     An older value is kept while an admin does not change it.
--
-- Error codes added here:
--   DW014 the sub-city is not one of Addis Ababa's sub-cities

-- 1. Columns ---------------------------------------------------------------------

alter table public.workers
  add column specialization text check (specialization = btrim(specialization) and char_length(specialization) between 1 and 60),
  add column neighborhood text check (neighborhood = btrim(neighborhood) and char_length(neighborhood) between 1 and 80),
  add column first_published_at timestamptz;

comment on column public.workers.specialization is 'Public. A narrower focus within the profession, for example Newborn care.';
comment on column public.workers.neighborhood is 'Admin only: with the city and area it narrows down where a worker lives.';
comment on column public.workers.first_published_at is 'When the worker was first published. Never cleared. Admin only.';

-- Column grants on workers are explicit (0002). Only specialization is public;
-- neighborhood and first_published_at stay with the admin functions.
grant select (specialization) on public.workers to anon, authenticated;

create function private.workers_first_published()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_listed and new.first_published_at is null then
    new.first_published_at := now();
  end if;
  -- Never cleared, also not by a direct write.
  if tg_op = 'UPDATE' and old.first_published_at is not null then
    new.first_published_at := old.first_published_at;
  end if;
  return new;
end;
$$;

create trigger workers_first_published
  before insert or update of is_listed, first_published_at on public.workers
  for each row execute function private.workers_first_published();

-- Workers published today were published at least once. The trigger fills it.
update public.workers set first_published_at = now() where is_listed;

-- 2. Sub-cities ------------------------------------------------------------------------
-- The same list is in lib/constants.ts (ADDIS_SUB_CITIES); a unit test
-- compares the two.
create function private.addis_sub_cities()
returns text[]
language sql
immutable
parallel safe
set search_path = ''
as $$
  select array[
    'Addis Ketema', 'Akaky Kaliti', 'Arada', 'Bole', 'Gullele', 'Kirkos',
    'Kolfe Keranio', 'Lemi Kura', 'Lideta', 'Nifas Silk-Lafto', 'Yeka'
  ]::text[]
$$;

-- 3. Create and edit ------------------------------------------------------------------------

drop function public.admin_save_worker(uuid, text, text, text, text, text, integer, text, text[], text[],
  text, integer, boolean, boolean, text, text, text, text, text, text[], text);

-- The 0015 version, with specialization, neighborhood and the sub-city rule.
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
  p_note                text default null,
  p_specialization      text default null,
  p_neighborhood        text default null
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
  v_area text := nullif(btrim(p_area), '');
  v_specialization text := nullif(btrim(p_specialization), '');
  v_neighborhood text := nullif(btrim(p_neighborhood), '');
  v_listed boolean := coalesce(p_is_listed, false);
  v_old_area text;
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

  if char_length(v_specialization) > 60 then
    raise exception 'Specialization is at most 60 characters.' using errcode = '22001';
  end if;
  if char_length(v_neighborhood) > 80 then
    raise exception 'Neighborhood is at most 80 characters.' using errcode = '22001';
  end if;

  if p_location_slug = 'addis-ababa' and v_area is not null
     and not (v_area = any (private.addis_sub_cities())) then
    -- A value saved before the list stays while nobody changes it.
    if p_id is not null then
      select w.area into v_old_area from public.workers w where w.id = p_id;
    end if;
    if v_old_area is distinct from v_area then
      raise exception 'Pick one of the Addis Ababa sub-cities.' using errcode = 'DW014';
    end if;
  end if;

  if v_id is null then
    insert into public.workers (
      display_name, profession, specialization, category_id, location, location_slug, area,
      neighborhood, years_experience, bio, skills, languages, availability,
      verification_status, unlock_price_santim, consent_recorded_at, is_listed
    )
    values (
      btrim(p_display_name), btrim(p_profession), v_specialization, v_category_id,
      btrim(p_location), p_location_slug, v_area, v_neighborhood, p_years_experience,
      coalesce(btrim(p_bio), ''), coalesce(p_skills, '{}'), coalesce(p_languages, '{}'),
      p_availability, 'pending', p_unlock_price_santim,
      case when p_consent then now() end, v_listed
    )
    returning workers.id into v_id;
  else
    update public.workers w set
      display_name        = btrim(p_display_name),
      profession          = btrim(p_profession),
      specialization      = v_specialization,
      category_id         = v_category_id,
      location            = btrim(p_location),
      location_slug       = p_location_slug,
      area                = v_area,
      neighborhood        = v_neighborhood,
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

-- 4. Admin reads ----------------------------------------------------------------------------

drop function public.admin_list_workers(text, text, text, text, text, integer, integer);
drop function public.admin_get_worker(uuid);

-- The 0015 version, with specialization and first_published_at. Search also
-- covers the specialization.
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
  id uuid, worker_number bigint, display_name text, profession text, specialization text,
  category_slug text, category_name text, location text, years_experience integer,
  verification_status text, unlock_price_santim integer, photo_key text, main_photo_id uuid,
  is_listed boolean, first_published_at timestamptz, has_phone boolean, created_at timestamptz,
  total_count bigint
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
    w.id, w.worker_number, w.display_name, w.profession, w.specialization, c.slug, c.name,
    w.location, w.years_experience, w.verification_status, w.unlock_price_santim,
    w.photo_key,
    (select p.id from public.worker_photos p where p.worker_id = w.id and p.is_main),
    w.is_listed, w.first_published_at,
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
      select x.id from public.workers x where x.specialization ilike v_pattern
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

-- The 0015 version, with specialization, neighborhood and first_published_at.
create function public.admin_get_worker(p_id uuid)
returns table (
  id uuid, worker_number bigint, display_name text, full_name text, email text,
  profession text, specialization text, category_slug text, category_name text, location text,
  location_slug text, area text, neighborhood text, years_experience integer, bio text,
  skills text[], languages text[], availability text, verification_status text,
  suspended_from text, unlock_price_santim integer, photo_key text, photos jsonb,
  is_listed boolean, first_published_at timestamptz, consent_recorded_at timestamptz,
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
    w.profession, w.specialization, c.slug, c.name, w.location,
    w.location_slug, w.area, w.neighborhood, w.years_experience, w.bio,
    w.skills, w.languages, w.availability, w.verification_status,
    w.suspended_from, w.unlock_price_santim, w.photo_key,
    (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'is_main', p.is_main)
              order by p.is_main desc, p.created_at, p.id), '[]'::jsonb)
       from public.worker_photos p where p.worker_id = w.id),
    w.is_listed, w.first_published_at, w.consent_recorded_at, wc.phone_e164,
    (select count(*) from public.contact_purchases cp where cp.worker_id = w.id),
    w.created_at, w.updated_at
  from public.workers w
  join public.categories c on c.id = w.category_id
  left join public.worker_contacts wc on wc.worker_id = w.id
  left join public.worker_private_details d on d.worker_id = w.id
  where w.id = p_id;
end;
$$;

do $$
declare
  v_fn regprocedure;
begin
  for v_fn in
    select p.oid::regprocedure from pg_catalog.pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('admin_save_worker', 'admin_list_workers', 'admin_get_worker')
  loop
    execute format('revoke execute on function %s from public, anon', v_fn);
    execute format('grant execute on function %s to authenticated', v_fn);
  end loop;
end;
$$;

-- 5. Public reads ------------------------------------------------------------------------------
-- Both gain specialization, and the search words may also match it. Passing
-- it joined to the profession keeps worker_matches_patterns as it is: every
-- pattern is one word, so it cannot match across the space.

drop function public.search_public_workers(text, text[], text, boolean, integer, text, text, uuid, integer, integer);

-- The 0010 version (the public rule comes from the RLS policy of 0015).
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
  id uuid, display_name text, profession text, specialization text, category_slug text,
  location text, location_slug text, years_experience integer, availability text,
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
    w.id, w.display_name, w.profession, w.specialization, c.slug, w.location, w.location_slug,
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
    and public.worker_matches_patterns(v_patterns, w.display_name,
          w.profession || coalesce(' ' || w.specialization, ''), c.name)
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

revoke execute on function public.search_public_workers(text, text[], text, boolean, integer, text, text, uuid, integer, integer) from public;
grant execute on function public.search_public_workers(text, text[], text, boolean, integer, text, text, uuid, integer, integer) to anon, authenticated;

drop function public.list_my_saved_workers(integer, integer, text, text, uuid[]);

-- The 0015 version, with specialization.
create function public.list_my_saved_workers(
  p_limit      integer default 20,
  p_offset     integer default 0,
  p_query      text    default '',
  p_sort       text    default 'recent',
  p_worker_ids uuid[]  default null
)
returns table (
  worker_id uuid, display_name text, profession text, specialization text, location text,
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
    w.id, w.display_name, w.profession, w.specialization, w.location, w.photo_key,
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
    and public.worker_matches_patterns(v_patterns, w.display_name,
          w.profession || coalesce(' ' || w.specialization, ''), c.name)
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

revoke execute on function public.list_my_saved_workers(integer, integer, text, text, uuid[]) from public, anon;
grant execute on function public.list_my_saved_workers(integer, integer, text, text, uuid[]) to authenticated;

-- 6. Audit ---------------------------------------------------------------------------------
-- The 0015 version, also naming specialization and neighborhood (names only,
-- never values). first_published_at is set by a trigger, so it is not reported.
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
    case when new.specialization is distinct from old.specialization then 'specialization' end,
    case when new.category_id is distinct from old.category_id then 'category' end,
    case when new.location is distinct from old.location
           or new.location_slug is distinct from old.location_slug then 'location' end,
    case when new.area is distinct from old.area then 'area' end,
    case when new.neighborhood is distinct from old.neighborhood then 'neighborhood' end,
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
