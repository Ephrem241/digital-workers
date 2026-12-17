-- 0012: search, sort and compare saved workers (spec 0008).
--
--   * No table or column changes. saved_workers keeps its RLS (read own rows,
--     no direct writes) and its indexes: each call narrows to one customer's
--     rows (at most 200) before it searches or sorts.
--   * list_my_saved_workers gains search, sort and an optional list of worker
--     ids (the comparison, at most 3), and returns the fields the comparison
--     shows. Callers that pass only p_limit and p_offset keep working.
--   * Saved workers now follow the same rule as the public workers policy
--     (0005): listed, pending or verified, in an active category. Before, a
--     suspended worker would have been listed with a profile that 404s.
--   * Removing favourites only ever deletes saved_workers rows. Purchases
--     (contact_purchases, payments) are never touched.
--   * Nothing here returns a phone number.

-- 1. List, search, sort, compare ------------------------------------------------

drop function public.list_my_saved_workers(integer, integer);

create function public.list_my_saved_workers(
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
    and w.verification_status in ('pending', 'verified')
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

-- 2. Clear all ------------------------------------------------------------------

-- Removes the caller's whole saved list (hidden workers included) and returns
-- how many rows went.
create function public.clear_my_saved_workers()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
  v_removed integer;
begin
  if v_user is null then
    raise exception 'Sign in to change saved workers.' using errcode = '42501';
  end if;

  if not private.consume_rate_limit('save_worker', 120, interval '1 hour') then
    raise exception 'Too many changes. Try again later.' using errcode = 'PT429';
  end if;

  delete from public.saved_workers s where s.customer_id = v_user;
  get diagnostics v_removed = row_count;
  return v_removed;
end;
$$;

-- 3. The public worker rule, in save_worker and the dashboard count -------------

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
      and w.verification_status in ('pending', 'verified')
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
        and w.verification_status in ('pending', 'verified')
        and c.is_active),
    (select count(*) from public.payments p
      where p.customer_id = v_user and p.status = 'succeeded'),
    (select coalesce(sum(p.amount_santim), 0)::bigint from public.payments p
      where p.customer_id = v_user and p.status = 'succeeded');
end;
$$;

-- 4. Grants (create or replace keeps the existing ones) -------------------------

revoke execute on function public.list_my_saved_workers(integer, integer, text, text, uuid[]) from public, anon;
grant execute on function public.list_my_saved_workers(integer, integer, text, text, uuid[]) to authenticated;
revoke execute on function public.clear_my_saved_workers() from public, anon;
grant execute on function public.clear_my_saved_workers() to authenticated;
