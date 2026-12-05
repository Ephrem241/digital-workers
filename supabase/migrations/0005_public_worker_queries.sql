-- 0005: public worker reads for the website and the mobile app.
--
-- The public pages (landing, browse, profile) stop using demo data and read
-- real workers. The rule for "who is public" lives here so every client gets
-- the same answer:
--   * listed (is_listed, which already requires recorded consent),
--   * not rejected or suspended,
--   * in an active category.
-- Admins still see every worker. Customers keep contacts they bought from
-- workers that later stop being public (list_my_contacts is security definer).
--
-- search_public_workers() does text search, filters, sorting and paging in
-- SQL. It runs as the caller, so the policy below decides what it can return.

-- ---------------------------------------------------------------------------
-- Visibility: replace the 0002 select policy with the full public rule.
-- ---------------------------------------------------------------------------

drop policy "workers: public reads listed, admins read all" on public.workers;

create policy "workers: public reads public workers, admins read all"
  on public.workers for select
  to anon, authenticated
  using (
    (
      is_listed
      and verification_status in ('pending', 'verified')
      and exists (
        select 1 from public.categories c
        where c.id = category_id and c.is_active
      )
    )
    or (select public.is_admin())
  );

-- ---------------------------------------------------------------------------
-- RPC: search_public_workers(...)
-- Returns one page of public workers plus the total number of matches.
-- Never returns phone numbers: they are in worker_contacts, which this
-- function does not read.
--
--   p_query          free text; every word must appear in the name,
--                    profession or category name (case-insensitive)
--   p_category       category slug, or null for all
--   p_location       location slug, or null for all
--   p_verified_only  only verified workers
--   p_sort           'recommended' | 'experience' | 'price-low' | 'price-high'
--   p_exclude_id     leave this worker out (for "similar workers")
--   p_limit          1..48
--   p_offset         0..10000
-- ---------------------------------------------------------------------------

create function public.search_public_workers(
  p_query          text    default '',
  p_category       text    default null,
  p_location       text    default null,
  p_verified_only  boolean default false,
  p_sort           text    default 'recommended',
  p_exclude_id     uuid    default null,
  p_limit          integer default 12,
  p_offset         integer default 0
)
returns table (
  id                   uuid,
  display_name         text,
  profession           text,
  category_slug        text,
  location             text,
  location_slug        text,
  years_experience     integer,
  verification_status  text,
  unlock_price_santim  integer,
  photo_path           text,
  total_count          bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_terms text[];
  v_limit integer := least(greatest(coalesce(p_limit, 12), 1), 48);
  v_offset integer := least(greatest(coalesce(p_offset, 0), 0), 10000);
  v_sort text := coalesce(p_sort, 'recommended');
begin
  if v_sort not in ('recommended', 'experience', 'price-low', 'price-high') then
    v_sort := 'recommended';
  end if;

  -- Words of the query, lower-cased, with LIKE wildcards escaped so a '%' or
  -- '_' typed by a visitor matches literally. At most 100 characters.
  select coalesce(array_agg(
           '%' || replace(replace(replace(t, '\', '\\'), '%', '\%'), '_', '\_') || '%'
         ), '{}')
    into v_terms
  from unnest(regexp_split_to_array(lower(btrim(left(coalesce(p_query, ''), 100))), '\s+')) as t
  where t <> '';

  return query
  select
    w.id,
    w.display_name,
    w.profession,
    c.slug,
    w.location,
    w.location_slug,
    w.years_experience,
    w.verification_status,
    w.unlock_price_santim,
    w.photo_path,
    count(*) over ()
  from public.workers w
  join public.categories c on c.id = w.category_id
  where (p_category is null or c.slug = p_category)
    and (p_location is null or w.location_slug = p_location)
    and (not coalesce(p_verified_only, false) or w.verification_status = 'verified')
    and (p_exclude_id is null or w.id <> p_exclude_id)
    -- Every word must match somewhere.
    and not exists (
      select 1 from unnest(v_terms) as pat
      where not (
        w.display_name ilike pat
        or w.profession ilike pat
        or c.name ilike pat
      )
    )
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

revoke execute on function public.search_public_workers(text, text, text, boolean, text, uuid, integer, integer)
  from public;
grant execute on function public.search_public_workers(text, text, text, boolean, text, uuid, integer, integer)
  to anon, authenticated;

-- Default "recommended" order over all public workers (landing page, browse
-- without filters). The text-search indexes are in 0002.
create index workers_public_recommended_idx
  on public.workers ((verification_status = 'verified') desc, years_experience desc, created_at desc)
  where is_listed;
