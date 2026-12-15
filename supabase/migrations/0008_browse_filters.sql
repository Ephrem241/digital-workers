-- 0008: browse filters (spec 0003).
--
-- /browse gains multi-select categories with live counts, a minimum
-- experience filter and an availability filter. The rules live here, not in
-- the website, so the mobile app gets the same answers.
--
--   * search_public_workers() is recreated: p_categories text[] replaces
--     p_category, p_min_experience and p_availability are added, and the
--     availability column is returned.
--   * public_worker_category_counts() returns, for every active category,
--     how many public workers match the other filters (facet counts: the
--     category filter itself is not applied).
--   * Both use the same text-matching helpers, so a count can never disagree
--     with the results it stands for.
--
-- Both run as the caller (security invoker), so the 0005 select policy still
-- decides which workers are public. Neither reads worker_contacts.

-- ---------------------------------------------------------------------------
-- Text-matching helpers. Pure functions over their arguments; they read no
-- table, so granting them to the public exposes nothing.
-- ---------------------------------------------------------------------------

-- Words of a free-text query as ILIKE patterns: lower-cased, at most 100
-- characters, with LIKE wildcards escaped so a typed '%' or '_' matches
-- literally. Empty query: empty array.
create function public.worker_search_patterns(p_query text)
returns text[]
language sql
immutable
parallel safe
set search_path = ''
as $$
  select coalesce(array_agg(
           '%' || replace(replace(replace(t, '\', '\\'), '%', '\%'), '_', '\_') || '%'
         ), '{}')
  from unnest(regexp_split_to_array(lower(btrim(left(coalesce(p_query, ''), 100))), '\s+')) as t
  where t <> '';
$$;

-- True when every pattern matches the name, profession or category name.
create function public.worker_matches_patterns(
  p_patterns      text[],
  p_display_name  text,
  p_profession    text,
  p_category_name text
)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select not exists (
    select 1 from unnest(p_patterns) as pat
    where not (
      p_display_name ilike pat
      or p_profession ilike pat
      or p_category_name ilike pat
    )
  );
$$;

revoke execute on function public.worker_search_patterns(text) from public;
revoke execute on function public.worker_matches_patterns(text[], text, text, text) from public;
grant execute on function public.worker_search_patterns(text) to anon, authenticated;
grant execute on function public.worker_matches_patterns(text[], text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- RPC: search_public_workers(...), recreated with the new filters.
-- Returns one page of public workers plus the total number of matches.
-- Never returns phone numbers.
--
--   p_query          free text; every word must appear in the name,
--                    profession or category name (case-insensitive)
--   p_categories     category slugs; null or empty for all
--   p_location       location slug, or null for all
--   p_verified_only  only verified workers
--   p_min_experience at least this many years (0..60)
--   p_availability   'full-time' | 'part-time' | 'live-in' | 'flexible';
--                    null (or anything else) for all
--   p_sort           'recommended' | 'experience' | 'price-low' | 'price-high'
--   p_exclude_id     leave this worker out (for "similar workers")
--   p_limit          1..48
--   p_offset         0..10000
-- ---------------------------------------------------------------------------

drop function public.search_public_workers(text, text, text, boolean, text, uuid, integer, integer);

create function public.search_public_workers(
  p_query          text    default '',
  p_categories     text[]  default null,
  p_location       text    default null,
  p_verified_only  boolean default false,
  p_min_experience integer default 0,
  p_availability   text    default null,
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
  availability         text,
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
    w.id,
    w.display_name,
    w.profession,
    c.slug,
    w.location,
    w.location_slug,
    w.years_experience,
    w.availability,
    w.verification_status,
    w.unlock_price_santim,
    w.photo_path,
    count(*) over ()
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

revoke execute on function public.search_public_workers(text, text[], text, boolean, integer, text, text, uuid, integer, integer)
  from public;
grant execute on function public.search_public_workers(text, text[], text, boolean, integer, text, text, uuid, integer, integer)
  to anon, authenticated;

-- ---------------------------------------------------------------------------
-- RPC: public_worker_category_counts(...)
-- For every active category (in display order), the number of public
-- workers matching the given filters. The category filter is deliberately
-- not a parameter: these are facet counts. Categories with no match return 0.
-- ---------------------------------------------------------------------------

create function public.public_worker_category_counts(
  p_query          text    default '',
  p_location       text    default null,
  p_verified_only  boolean default false,
  p_min_experience integer default 0,
  p_availability   text    default null
)
returns table (
  category_slug  text,
  worker_count   bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_patterns text[] := public.worker_search_patterns(p_query);
  v_min_exp integer := least(greatest(coalesce(p_min_experience, 0), 0), 60);
  v_availability text := case
    when p_availability in ('full-time', 'part-time', 'live-in', 'flexible') then p_availability
  end;
begin
  return query
  select
    c.slug,
    count(w.id)
  from public.categories c
  left join public.workers w
    on w.category_id = c.id
    and (p_location is null or w.location_slug = p_location)
    and (not coalesce(p_verified_only, false) or w.verification_status = 'verified')
    and w.years_experience >= v_min_exp
    and (v_availability is null or w.availability = v_availability)
    and public.worker_matches_patterns(v_patterns, w.display_name, w.profession, c.name)
  group by c.id, c.slug, c.sort_order, c.name
  order by c.sort_order, c.name;
end;
$$;

revoke execute on function public.public_worker_category_counts(text, text, boolean, integer, text)
  from public;
grant execute on function public.public_worker_category_counts(text, text, boolean, integer, text)
  to anon, authenticated;

-- Availability and experience filters among listed workers.
create index workers_listed_availability_experience_idx
  on public.workers (availability, years_experience desc)
  where is_listed;
