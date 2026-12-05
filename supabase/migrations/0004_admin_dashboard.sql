-- 0004: admin dashboard RPCs for worker and category management.
--
-- Every function here runs as SECURITY DEFINER and calls is_admin(),
-- so the frontend (Next.js Server Actions) calls these RPCs instead of
-- issuing broad PostgREST writes. The mobile app can call the same RPCs.

-- ---------------------------------------------------------------------------
-- Workers RPCs
-- ---------------------------------------------------------------------------

create function public.admin_create_worker(
  p_display_name       text,
  p_profession          text,
  p_category_slug       text,
  p_location            text,
  p_location_slug       text,
  p_years_experience    integer default 0,
  p_bio                 text default '',
  p_skills              text[] default '{}',
  p_languages           text[] default '{}',
  p_availability        text default 'flexible',
  p_verification_status text default 'pending',
  p_unlock_price_santim integer default 5000,
  p_consent             boolean default false,
  p_phone_e164          text default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_worker_id uuid;
  v_category_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  select id into v_category_id from public.categories where slug = p_category_slug;
  if v_category_id is null then
    raise exception 'Category not found.' using errcode = 'P0002';
  end if;

  insert into public.workers (
    display_name, profession, category_id, location, location_slug,
    years_experience, bio, skills, languages, availability,
    verification_status, unlock_price_santim,
    consent_recorded_at, is_listed
  )
  values (
    btrim(p_display_name), btrim(p_profession), v_category_id,
    btrim(p_location), p_location_slug,
    greatest(0, least(p_years_experience, 60)),
    left(btrim(p_bio), 2000),
    p_skills, p_languages,
    p_availability,
    p_verification_status,
    greatest(100, least(p_unlock_price_santim, 100000000)),
    case when p_consent then now() else null end,
    p_consent
  )
  returning id into v_worker_id;

  if p_phone_e164 is not null and p_phone_e164 ~ '^\+[1-9][0-9]{7,14}$' then
    insert into public.worker_contacts (worker_id, phone_e164)
    values (v_worker_id, p_phone_e164)
    on conflict (worker_id) do update set phone_e164 = excluded.phone_e164;
  end if;

  return v_worker_id;
end;
$$;

revoke execute on function public.admin_create_worker(...) from public, anon;
grant execute on function public.admin_create_worker(...) to authenticated;

-- ---------------------------------------------------------------------------

create function public.admin_update_worker(
  p_id                  uuid,
  p_display_name        text default null,
  p_profession          text default null,
  p_category_slug       text default null,
  p_location            text default null,
  p_location_slug       text default null,
  p_years_experience    integer default null,
  p_bio                 text default null,
  p_skills              text[] default null,
  p_languages           text[] default null,
  p_availability        text default null,
  p_verification_status text default null,
  p_unlock_price_santim integer default null,
  p_consent             boolean default null,
  p_phone_e164          text default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_category_id uuid;
  v_is_listed boolean;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  select is_listed into v_is_listed from public.workers where id = p_id;
  if not found then
    raise exception 'Worker not found.' using errcode = 'P0002';
  end if;

  if p_category_slug is not null then
    select id into v_category_id from public.categories where slug = p_category_slug;
    if v_category_id is null then
      raise exception 'Category not found.' using errcode = 'P0002';
    end if;
  end if;

  update public.workers set
    display_name = coalesce(p_display_name, display_name),
    profession   = coalesce(p_profession, profession),
    category_id  = coalesce(v_category_id, category_id),
    location     = coalesce(p_location, location),
    location_slug = coalesce(p_location_slug, location_slug),
    years_experience = coalesce(p_years_experience, years_experience),
    bio = coalesce(p_bio, bio),
    skills = coalesce(p_skills, skills),
    languages = coalesce(p_languages, languages),
    availability = coalesce(p_availability, availability),
    verification_status = coalesce(p_verification_status, verification_status),
    unlock_price_santim = coalesce(greatest(100, least(p_unlock_price_santim, 100000000)), unlock_price_santim),
    is_listed = case
      when p_consent is not null then (consent_recorded_at is not null)
      else is_listed
    end,
    consent_recorded_at = case
      when p_consent = true and consent_recorded_at is null then now()
      when p_consent = false and consent_recorded_at is not null then null
      else consent_recorded_at
    end
  where id = p_id;

  if p_phone_e164 is not null and p_phone_e164 ~ '^\+[1-9][0-9]{7,14}$' then
    insert into public.worker_contacts (worker_id, phone_e164)
    values (p_id, p_phone_e164)
    on conflict (worker_id) do update set phone_e164 = excluded.phone_e164;
  elsif p_phone_e164 is not null and length(trim(p_phone_e164)) = 0 then
    delete from public.worker_contacts where worker_id = p_id;
  end if;

  return p_id;
end;
$$;

revoke execute on function public.admin_update_worker(...) from public, anon;
grant execute on function public.admin_update_worker(...) to authenticated;

-- ---------------------------------------------------------------------------

create function public.admin_delete_worker(p_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  delete from public.workers where id = p_id;
end;
$$;

revoke execute on function public.admin_delete_worker(uuid) from public, anon;
grant execute on function public.admin_delete_worker(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Categories RPCs
-- ---------------------------------------------------------------------------

create function public.admin_create_category(p_slug text, p_name text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_max integer;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  select coalesce(max(sort_order), 0) + 10 into v_max from public.categories;

  insert into public.categories (slug, name, sort_order)
  values (lower(regexp_replace(btrim(p_slug), '[^a-z0-9]+', '-', 'g')), btrim(p_name), v_max)
  returning id;
end;
$$;

revoke execute on function public.admin_create_category(text, text) from public, anon;
grant execute on function public.admin_create_category(text, text) to authenticated;

-- ---------------------------------------------------------------------------

create function public.admin_update_category(p_id uuid, p_name text default null, p_is_active boolean default null)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  update public.categories set
    name = coalesce(p_name, name),
    is_active = coalesce(p_is_active, is_active)
  where id = p_id;

  return p_id;
end;
$$;

revoke execute on function public.admin_update_category(uuid, text, boolean) from public, anon;
grant execute on function public.admin_update_category(uuid, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------

create function public.admin_delete_category(p_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  select count(*) into v_count from public.workers where category_id = p_id;
  if v_count > 0 then
    raise exception 'Cannot delete a category that has workers. Reassign or remove them first.' using errcode = 'P0001';
  end if;

  delete from public.categories where id = p_id;
end;
$$;

revoke execute on function public.admin_delete_category(uuid) from public, anon;
grant execute on function public.admin_delete_category(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin stats: one-stop function for the dashboard overview
-- ---------------------------------------------------------------------------

create function public.admin_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'totalWorkers', (select count(*) from public.workers),
    'listedWorkers', (select count(*) from public.workers where is_listed),
    'unlistedWorkers', (select count(*) from public.workers where not is_listed),
    'categories', (select count(*) from public.categories),
    'activeCategories', (select count(*) from public.categories where is_active),
    'verifiedWorkers', (select count(*) from public.workers where verification_status = 'verified'),
    'pendingWorkers', (select count(*) from public.workers where verification_status = 'pending'),
    'totalCustomers', (select count(*) from public.profiles where role = 'customer'),
    'recentWorkers', (
      select coalesce(jsonb_agg(row_to_json(w)), '[]'::jsonb)
      from (
        select id, display_name, profession, is_listed, verification_status, created_at
        from public.workers
        order by created_at desc
        limit 5
      ) w
    ),
    'recentPayments', (
      select coalesce(jsonb_agg(row_to_json(p)), '[]'::jsonb)
      from (
        select p.id, p.amount_santim, p.status, p.created_at,
               w.display_name as worker_name
        from public.payments p
        left join public.workers w on w.id = p.worker_id
        order by p.created_at desc
        limit 10
      ) p
    )
  )
  where public.is_admin();
$$;

revoke execute on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;
