-- 0019: admin reports and analytics (spec 0015).
--
--   * private.worker_view_days counts profile views: one number per worker and
--     day, and nothing about who looked.
--   * admin_report, admin_report_workers and admin_report_payments compute every
--     figure on /admin/reports. admin_export_report returns the same figures and
--     rows for a file, and logs the export.
--   * All of them need the `finance` permission. None returns an email, a phone
--     number or a customer's name.
--
-- Money keeps its one definition (private.revenue_payments: paid, live, not
-- refunded). Purchases are counted from contact_purchases, because a customer
-- who paid twice for one contact bought it once.
--
-- Error codes used: DW017 too many rows to export, PT429 too many exports.

-- 1. Profile views ---------------------------------------------------------------

create table private.worker_view_days (
  worker_id  uuid not null references public.workers (id) on delete cascade,
  -- An Ethiopian day.
  day        date not null,
  views      integer not null default 1 check (views > 0),
  primary key (worker_id, day)
);

comment on table private.worker_view_days is
  'How often a profile was opened, per day. No visitor is recorded. Anyone can add to it, so it must never decide money or public ranking.';

create index worker_view_days_day_idx on private.worker_view_days (day);

alter table private.worker_view_days enable row level security;
revoke all on private.worker_view_days from public, anon, authenticated, service_role;

-- Called when somebody opens a public profile. It says nothing back, so it
-- cannot be used to find out which workers exist.
create function public.record_worker_view(p_worker_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if public.is_admin() then
    return;
  end if;
  insert into private.worker_view_days as v (worker_id, day)
  select w.id, (now() at time zone 'Africa/Addis_Ababa')::date
  from public.workers w
  join public.categories c on c.id = w.category_id
  where w.id = p_worker_id and w.is_listed and w.verification_status = 'verified' and c.is_active
  on conflict (worker_id, day) do update set views = v.views + 1;
end;
$$;

revoke execute on function public.record_worker_view(uuid) from public;
grant execute on function public.record_worker_view(uuid) to anon, authenticated;

-- 2. Money and purchases, with the columns reports group by -------------------------

create or replace view private.revenue_payments as
  select pay.id, pay.worker_id, pay.amount_santim, pay.succeeded_at, pay.provider, pay.customer_id
  from public.payments pay
  where pay.status = 'succeeded' and pay.mode = 'live';

create or replace view private.paid_purchases as
  select cp.id, cp.created_at, cp.customer_id, cp.worker_id, cp.price_santim, pay.provider
  from public.contact_purchases cp
  join public.payments pay on pay.id = cp.payment_id
  where pay.status = 'succeeded' and pay.mode = 'live';

create index saved_workers_created_idx on public.saved_workers (created_at);

-- 3. What a report covers --------------------------------------------------------------

create type private.report_scope as (
  from_day   date,
  to_day     date,
  start_at   timestamptz,
  end_at     timestamptz,
  -- The period before: the same number of days, ending where this one starts.
  prev_day   date,
  prev_at    timestamptz,
  bucket     text,
  category   uuid,
  location   text,
  provider   text,
  -- The first day views were counted. Null before the first one.
  views_day  date,
  views_at   timestamptz
);

create function private.make_report_scope(
  p_from date, p_to date, p_bucket text, p_category text, p_location text, p_provider text
)
returns private.report_scope
language plpgsql
stable
set search_path = ''
as $$
declare
  c_zone constant text := 'Africa/Addis_Ababa';
  scope private.report_scope;
begin
  if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to)
     or p_from > p_to or p_from < date '2000-01-01' or p_to > date '2100-01-01'
     or p_bucket is null or p_bucket not in ('day', 'week', 'month', 'year') then
    raise exception 'Invalid date range.' using errcode = '22023';
  end if;
  if (select count(*) from generate_series(
        date_trunc(p_bucket, p_from::timestamp), p_to::timestamp, ('1 ' || p_bucket)::interval)) > 400 then
    raise exception 'Too many points. Choose a longer step or a shorter range.' using errcode = '22023';
  end if;

  scope.from_day := p_from;
  scope.to_day := p_to;
  scope.prev_day := p_from - (p_to - p_from + 1);
  scope.start_at := p_from::timestamp at time zone c_zone;
  scope.end_at := (p_to + 1)::timestamp at time zone c_zone;
  scope.prev_at := scope.prev_day::timestamp at time zone c_zone;
  scope.bucket := p_bucket;
  if nullif(p_category, '') is not null then
    -- An unknown category finds nothing. It must not mean "all categories".
    scope.category := coalesce(
      (select c.id from public.categories c where c.slug = p_category),
      '00000000-0000-0000-0000-000000000000'::uuid);
  end if;
  scope.location := nullif(p_location, '');
  scope.provider := nullif(p_provider, '');
  select min(v.day) into scope.views_day from private.worker_view_days v;
  scope.views_at := scope.views_day::timestamp at time zone c_zone;
  return scope;
end;
$$;

-- 4. The rows behind every figure ----------------------------------------------------------

-- Each covers this period and the one before (cur says which), with the
-- filters applied.

-- p_all also returns purchases from before both periods.
create function private.report_purchases(scope private.report_scope, p_all boolean default false)
returns table (customer_id text, worker_id uuid, provider text, price_santim integer, at timestamptz, cur boolean)
language sql
stable
set search_path = ''
as $$
  select pp.customer_id, pp.worker_id, pp.provider, pp.price_santim, pp.created_at, pp.created_at >= scope.start_at
  from private.paid_purchases pp
  where (p_all or pp.created_at >= scope.prev_at) and pp.created_at < scope.end_at
    and (scope.provider is null or pp.provider = scope.provider)
    and ((scope.category is null and scope.location is null) or pp.worker_id in (
      select w.id from public.workers w
      where (scope.category is null or w.category_id = scope.category)
        and (scope.location is null or w.location_slug = scope.location)));
$$;

-- Every live payment, by the day it started.
create function private.report_attempts(scope private.report_scope)
returns table (payment_id uuid, customer_id text, worker_id uuid, provider text, status text, amount_santim integer, reference text, at timestamptz, cur boolean)
language sql
stable
set search_path = ''
as $$
  select pay.id, pay.customer_id, pay.worker_id, pay.provider, pay.status, pay.amount_santim,
         pay.provider_reference, pay.created_at, pay.created_at >= scope.start_at
  from public.payments pay
  where pay.mode = 'live' and pay.created_at >= scope.prev_at and pay.created_at < scope.end_at
    and (scope.provider is null or pay.provider = scope.provider)
    and ((scope.category is null and scope.location is null) or pay.worker_id in (
      select w.id from public.workers w
      where (scope.category is null or w.category_id = scope.category)
        and (scope.location is null or w.location_slug = scope.location)));
$$;

-- Favourites that still exist: a removed one leaves no record.
create function private.report_saves(scope private.report_scope)
returns table (customer_id text, worker_id uuid, cur boolean)
language sql
stable
set search_path = ''
as $$
  select f.customer_id, f.worker_id, f.created_at >= scope.start_at
  from public.saved_workers f
  join public.workers w on w.id = f.worker_id
  where f.created_at >= scope.prev_at and f.created_at < scope.end_at
    and (scope.category is null or w.category_id = scope.category)
    and (scope.location is null or w.location_slug = scope.location);
$$;

-- 5. Sums: every table is read once -----------------------------------------------------------

-- One sum per worker, per step and per provider (dim says which). A deleted
-- worker is a null worker_id. Each table is read once and grouped three ways,
-- because a report needs all three, and reading it again for each part made a
-- year of 50,000 payments take seconds.
create type private.report_sum as (
  dim            text,
  worker_id      uuid,
  step           timestamp,
  provider       text,
  cur            boolean,
  revenue        bigint,
  purchases      bigint,
  purchase_value bigint,
  -- Purchases made since views were counted.
  counted        bigint,
  payments       bigint,
  successful     bigint,
  refunded       bigint,
  failed         bigint,
  cancelled      bigint,
  pending        bigint,
  views          bigint,
  favourites     bigint
);

create function private.report_sums(scope private.report_scope)
returns private.report_sum[]
language sql
stable
set search_path = ''
as $$
  with revenue as (
    select r.worker_id, r.provider, r.amount_santim, r.succeeded_at >= scope.start_at as cur,
      case when r.succeeded_at >= scope.start_at
        then date_trunc(scope.bucket, r.succeeded_at at time zone 'Africa/Addis_Ababa') end as step
    from private.revenue_payments r
    where r.succeeded_at >= scope.prev_at and r.succeeded_at < scope.end_at
      and (scope.provider is null or r.provider = scope.provider)
      and ((scope.category is null and scope.location is null) or r.worker_id in (
        select w.id from public.workers w
        where (scope.category is null or w.category_id = scope.category)
          and (scope.location is null or w.location_slug = scope.location)))
  ), purchases as (
    select x.worker_id, x.provider, x.price_santim, x.cur, x.at >= scope.views_at as counted,
      case when x.cur then date_trunc(scope.bucket, x.at at time zone 'Africa/Addis_Ababa') end as step
    from private.report_purchases(scope) x
  ), attempts as (
    select x.worker_id, x.provider, x.status, x.cur,
      case when x.cur then date_trunc(scope.bucket, x.at at time zone 'Africa/Addis_Ababa') end as step
    from private.report_attempts(scope) x
  ), sums as (
    select case when grouping(x.worker_id) = 0 then 'worker' when grouping(x.step) = 0 then 'step' else 'provider' end as dim,
      x.worker_id, x.step, x.provider, x.cur, sum(x.amount_santim) as revenue,
      0::bigint as purchases, 0::bigint as purchase_value, 0::bigint as counted,
      0::bigint as payments, 0::bigint as successful, 0::bigint as refunded, 0::bigint as failed, 0::bigint as cancelled, 0::bigint as pending,
      0::bigint as views, 0::bigint as favourites
    from revenue x group by grouping sets ((x.cur, x.worker_id), (x.cur, x.step), (x.cur, x.provider))
    union all
    select case when grouping(x.worker_id) = 0 then 'worker' when grouping(x.step) = 0 then 'step' else 'provider' end,
      x.worker_id, x.step, x.provider, x.cur, 0,
      count(*), sum(x.price_santim), count(*) filter (where x.counted),
      0, 0, 0, 0, 0, 0, 0, 0
    from purchases x group by grouping sets ((x.cur, x.worker_id), (x.cur, x.step), (x.cur, x.provider))
    union all
    -- No report counts attempts per worker.
    select case when grouping(x.step) = 0 then 'step' else 'provider' end,
      null, x.step, x.provider, x.cur, 0, 0, 0, 0,
      count(*), count(*) filter (where x.status in ('succeeded', 'refunded')), count(*) filter (where x.status = 'refunded'),
      count(*) filter (where x.status = 'failed'), count(*) filter (where x.status = 'cancelled'), count(*) filter (where x.status = 'pending'),
      0, 0
    from attempts x group by grouping sets ((x.cur, x.step), (x.cur, x.provider))
    union all
    select 'worker', v.worker_id, null, null, v.day >= scope.from_day, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, sum(v.views), 0
    from private.worker_view_days v
    where v.day between scope.prev_day and scope.to_day
      and ((scope.category is null and scope.location is null) or v.worker_id in (
        select w.id from public.workers w
        where (scope.category is null or w.category_id = scope.category)
          and (scope.location is null or w.location_slug = scope.location)))
    group by 2, 5
    union all
    select 'worker', x.worker_id, null, null, x.cur, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, count(*)
    from private.report_saves(scope) x group by 2, 5
  )
  select coalesce(array_agg(row(s.*)::private.report_sum), '{}') from sums s;
$$;

-- Conversion compares purchases with views, so it only counts purchases made
-- since views were counted. A view has no provider, so with a provider chosen
-- there is no conversion.
create function private.report_figures(scope private.report_scope, sums private.report_sum[])
returns jsonb
language sql
stable
set search_path = ''
as $$
  with t as (
    select
      coalesce(sum(x.revenue) filter (where x.cur), 0) as revenue, coalesce(sum(x.revenue) filter (where not x.cur), 0) as revenue_before,
      coalesce(sum(x.purchases) filter (where x.cur), 0) as bought, coalesce(sum(x.purchases) filter (where not x.cur), 0) as bought_before,
      coalesce(sum(x.purchase_value) filter (where x.cur), 0) as value, coalesce(sum(x.purchase_value) filter (where not x.cur), 0) as value_before,
      coalesce(sum(x.counted) filter (where x.cur), 0) as counted, coalesce(sum(x.counted) filter (where not x.cur), 0) as counted_before,
      coalesce(sum(x.views) filter (where x.cur), 0) as views, coalesce(sum(x.views) filter (where not x.cur), 0) as views_before
    from unnest(sums) x where x.dim = 'worker'
  ), c as (
    select count(*) filter (where x.created_at >= scope.start_at) as now, count(*) filter (where x.created_at < scope.start_at) as before
    from public.profiles x
    where x.role = 'customer' and x.deleted_at is null and x.created_at >= scope.prev_at and x.created_at < scope.end_at
  ), w as (
    select count(*) filter (where x.created_at >= scope.start_at) as now, count(*) filter (where x.created_at < scope.start_at) as before
    from public.workers x
    where x.created_at >= scope.prev_at and x.created_at < scope.end_at
      and (scope.category is null or x.category_id = scope.category)
      and (scope.location is null or x.location_slug = scope.location)
  )
  select jsonb_build_object(
    'revenue', jsonb_build_object('current', t.revenue, 'previous', t.revenue_before),
    'purchases', jsonb_build_object('current', t.bought, 'previous', t.bought_before),
    'purchase_value', jsonb_build_object('current', t.value, 'previous', t.value_before),
    'customers', jsonb_build_object('current', c.now, 'previous', c.before),
    'workers', jsonb_build_object('current', w.now, 'previous', w.before),
    'conversion', case when scope.provider is null then jsonb_build_object(
      'purchases', t.counted, 'views', t.views, 'previous_purchases', t.counted_before, 'previous_views', t.views_before) end,
    'views_since', scope.views_day
  )
  from t, c, w;
$$;

-- One point per step, with zeros where nothing happened.
create function private.report_series(scope private.report_scope, sums private.report_sum[])
returns jsonb
language sql
stable
set search_path = ''
as $$
  with steps as (
    select g as step from generate_series(
      date_trunc(scope.bucket, scope.from_day::timestamp), scope.to_day::timestamp, ('1 ' || scope.bucket)::interval) g
  ), t as (
    select x.step, sum(x.revenue) as revenue, sum(x.purchases) as purchases, sum(x.purchase_value) as purchase_value,
      sum(x.payments) as payments, sum(x.successful) as successful, sum(x.failed) as failed, sum(x.cancelled) as cancelled
    from unnest(sums) x where x.dim = 'step' and x.cur group by x.step
  ), c as (
    select date_trunc(scope.bucket, x.created_at at time zone 'Africa/Addis_Ababa') as step, count(*) as n
    from public.profiles x
    where x.role = 'customer' and x.deleted_at is null and x.created_at >= scope.start_at and x.created_at < scope.end_at
    group by 1
  ), w as (
    select date_trunc(scope.bucket, x.created_at at time zone 'Africa/Addis_Ababa') as step, count(*) as n
    from public.workers x
    where x.created_at >= scope.start_at and x.created_at < scope.end_at
      and (scope.category is null or x.category_id = scope.category)
      and (scope.location is null or x.location_slug = scope.location)
    group by 1
  )
  select jsonb_agg(jsonb_build_object(
    -- The first step can start before the range; label it with the range.
    'date', greatest(s.step::date, scope.from_day),
    'revenue', coalesce(t.revenue, 0),
    'purchases', coalesce(t.purchases, 0),
    'purchase_value', coalesce(t.purchase_value, 0),
    'transactions', coalesce(t.payments, 0),
    'successful', coalesce(t.successful, 0),
    'failed', coalesce(t.failed, 0),
    'cancelled', coalesce(t.cancelled, 0),
    'customers', coalesce(c.n, 0),
    'workers', coalesce(w.n, 0)
  ) order by s.step)
  from steps s
  left join t on t.step = s.step
  left join c on c.step = s.step
  left join w on w.step = s.step;
$$;

-- Workers that something happened to in this period. Money that came in for a
-- deleted worker is one row without an id, so the rows add up to the total.
create function private.report_by_worker(sums private.report_sum[])
returns table (
  worker_id uuid, display_name text, profession text, photo_key text, category_name text, location text,
  views bigint, favourites bigint, purchases bigint, counted_purchases bigint, revenue_santim bigint
)
language sql
stable
set search_path = ''
as $$
  with t as (
    select x.worker_id, sum(x.views) as views, sum(x.favourites) as favourites, sum(x.purchases) as purchases,
           sum(x.counted) as counted, sum(x.revenue) as revenue
    from unnest(sums) x where x.dim = 'worker' and x.cur group by x.worker_id
  )
  select t.worker_id, w.display_name, w.profession, w.photo_key, c.name, w.location,
         t.views::bigint, t.favourites::bigint, t.purchases::bigint, t.counted::bigint, t.revenue::bigint
  from t
  left join public.workers w on w.id = t.worker_id
  left join public.categories c on c.id = w.category_id;
$$;

-- Every category, sold or not, plus one row without a slug for deleted workers.
create function private.report_by_category(scope private.report_scope, sums private.report_sum[])
returns jsonb
language sql
stable
set search_path = ''
as $$
  with t as (
    select w.category_id,
      coalesce(sum(x.revenue) filter (where x.cur), 0) as revenue,
      coalesce(sum(x.revenue) filter (where not x.cur), 0) as previous_revenue,
      coalesce(sum(x.purchases) filter (where x.cur), 0) as purchases,
      coalesce(sum(x.counted) filter (where x.cur), 0) as counted,
      coalesce(sum(x.views) filter (where x.cur), 0) as views
    from unnest(sums) x left join public.workers w on w.id = x.worker_id
    where x.dim = 'worker' group by w.category_id
  ), lines as (
    select c.slug, c.name, c.is_active, c.sort_order, t.*
    from public.categories c left join t on t.category_id = c.id
    where scope.category is null or c.id = scope.category
    union all
    select null, null, true, null, t.* from t where t.category_id is null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', x.slug, 'name', x.name, 'active', x.is_active,
    'revenue', coalesce(x.revenue, 0), 'previous_revenue', coalesce(x.previous_revenue, 0),
    'purchases', coalesce(x.purchases, 0), 'counted_purchases', coalesce(x.counted, 0), 'views', coalesce(x.views, 0)
  ) order by coalesce(x.revenue, 0) desc, coalesce(x.purchases, 0) desc, x.sort_order nulls last, x.name), '[]'::jsonb)
  from lines x;
$$;

-- Every location that has a worker.
create function private.report_by_location(scope private.report_scope, sums private.report_sum[])
returns jsonb
language sql
stable
set search_path = ''
as $$
  with places as (
    select w.location_slug as slug, min(w.location) as name
    from public.workers w
    where (scope.location is null or w.location_slug = scope.location)
      and (scope.category is null or w.category_id = scope.category)
    group by w.location_slug
  ), t as (
    select w.location_slug as slug, sum(x.revenue) as revenue, sum(x.purchases) as purchases, sum(x.counted) as counted, sum(x.views) as views
    from unnest(sums) x join public.workers w on w.id = x.worker_id
    where x.dim = 'worker' and x.cur group by w.location_slug
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', l.slug, 'name', l.name,
    'revenue', coalesce(t.revenue, 0), 'purchases', coalesce(t.purchases, 0),
    'counted_purchases', coalesce(t.counted, 0), 'views', coalesce(t.views, 0)
  ) order by coalesce(t.revenue, 0) desc, coalesce(t.purchases, 0) desc, coalesce(t.views, 0) desc, l.name, l.slug), '[]'::jsonb)
  from places l left join t on t.slug = l.slug;
$$;

-- Providers that are switched on, and any that were used in this period.
create function private.report_by_provider(scope private.report_scope, sums private.report_sum[])
returns jsonb
language sql
stable
set search_path = ''
as $$
  with t as (
    select x.provider, sum(x.payments) as payments, sum(x.successful) as successful, sum(x.failed) as failed,
      sum(x.cancelled) as cancelled, sum(x.pending) as pending, sum(x.revenue) as revenue
    from unnest(sums) x where x.dim = 'provider' and x.cur group by x.provider
  ), codes as (
    select pp.code from public.payment_providers pp
    where pp.is_enabled and (scope.provider is null or pp.code = scope.provider)
    union select t.provider from t
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'code', k.code, 'name', coalesce(pp.name, k.code),
    'payments', coalesce(t.payments, 0), 'successful', coalesce(t.successful, 0), 'failed', coalesce(t.failed, 0),
    'cancelled', coalesce(t.cancelled, 0), 'pending', coalesce(t.pending, 0), 'revenue', coalesce(t.revenue, 0)
  ) order by coalesce(t.successful, 0) desc, coalesce(pp.name, k.code)), '[]'::jsonb)
  from codes k
  left join public.payment_providers pp on pp.code = k.code
  left join t on t.provider = k.code;
$$;

create function private.report_payment_counts(sums private.report_sum[])
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'transactions', coalesce(sum(x.payments) filter (where x.cur), 0),
    'previous_transactions', coalesce(sum(x.payments) filter (where not x.cur), 0),
    'successful', coalesce(sum(x.successful) filter (where x.cur), 0),
    'refunded', coalesce(sum(x.refunded) filter (where x.cur), 0),
    'failed', coalesce(sum(x.failed) filter (where x.cur), 0),
    'cancelled', coalesce(sum(x.cancelled) filter (where x.cur), 0),
    'pending', coalesce(sum(x.pending) filter (where x.cur), 0))
  from unnest(sums) x where x.dim = 'provider';
$$;

-- Totals about customers, never a customer. Deleted accounts are left out.
create function private.report_customers(scope private.report_scope)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with buyers as materialized (
    select x.customer_id,
      count(*) filter (where x.cur) as now,
      count(*) filter (where not x.cur and x.at >= scope.prev_at) as before,
      count(*) filter (where x.at < scope.prev_at) as earlier
    from private.report_purchases(scope, true) x
    group by x.customer_id
  ), acts as (
    select b.customer_id, b.now > 0 as now, b.before > 0 as before from buyers b
    union all
    select x.customer_id, bool_or(x.cur), bool_or(not x.cur) from private.report_attempts(scope) x group by x.customer_id
    union all
    select x.customer_id, x.cur, not x.cur from private.report_saves(scope) x where scope.provider is null
  ), active as (
    select count(*) filter (where a.now) as now, count(*) filter (where a.before) as before
    from (select q.customer_id, bool_or(q.now) as now, bool_or(q.before) as before from acts q group by q.customer_id) a
    join public.profiles p on p.id = a.customer_id
    where p.role = 'customer' and p.deleted_at is null
  )
  select jsonb_build_object(
    'active', (select jsonb_build_object('current', active.now, 'previous', active.before) from active),
    'buyers', jsonb_build_object(
      'current', count(*) filter (where b.now > 0), 'previous', count(*) filter (where b.before > 0)),
    'returning', jsonb_build_object(
      'current', count(*) filter (where b.now > 0 and b.before + b.earlier > 0),
      'previous', count(*) filter (where b.before > 0 and b.earlier > 0)),
    'retained', count(*) filter (where b.now > 0 and b.before > 0),
    'purchases', coalesce(sum(b.now), 0),
    'frequency', jsonb_build_array(
      count(*) filter (where b.now = 1), count(*) filter (where b.now = 2), count(*) filter (where b.now = 3),
      count(*) filter (where b.now = 4), count(*) filter (where b.now >= 5))
  )
  from buyers b
  join public.profiles p on p.id = b.customer_id
  where p.role = 'customer' and p.deleted_at is null;
$$;

-- 6. One report ------------------------------------------------------------------------------------

create function private.build_report(p_report text, scope private.report_scope)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_out jsonb;
  v_sums private.report_sum[];
begin
  if p_report is null
     or p_report not in ('overview', 'revenue', 'workers', 'customers', 'categories', 'payments') then
    raise exception 'Unknown report.' using errcode = '22023';
  end if;

  v_sums := private.report_sums(scope);
  v_out := jsonb_build_object('figures', private.report_figures(scope, v_sums));
  if p_report in ('overview', 'revenue', 'customers', 'payments') then
    v_out := v_out || jsonb_build_object('series', private.report_series(scope, v_sums));
  end if;
  if p_report in ('overview', 'workers', 'categories') then
    v_out := v_out || jsonb_build_object('categories', private.report_by_category(scope, v_sums));
  end if;
  if p_report in ('overview', 'payments') then
    v_out := v_out || jsonb_build_object(
      'providers', private.report_by_provider(scope, v_sums), 'counts', private.report_payment_counts(v_sums));
  end if;
  if p_report = 'customers' then
    v_out := v_out || jsonb_build_object('customers', private.report_customers(scope));
  end if;
  if p_report in ('overview', 'workers') then
    v_out := v_out || (
      with rows as materialized (
        select x.* from private.report_by_worker(v_sums) x where x.worker_id is not null
      )
      select jsonb_build_object(
        'top_revenue', (select coalesce(jsonb_agg(to_jsonb(q) order by q.revenue_santim desc, q.worker_id), '[]'::jsonb)
          from (select * from rows where revenue_santim > 0 order by revenue_santim desc, worker_id limit 3) q),
        'top_purchased', (select coalesce(jsonb_agg(to_jsonb(q) order by q.purchases desc, q.worker_id), '[]'::jsonb)
          from (select * from rows where purchases > 0 order by purchases desc, worker_id limit 5) q),
        'top_viewed', (select coalesce(jsonb_agg(to_jsonb(q) order by q.views desc, q.worker_id), '[]'::jsonb)
          from (select * from rows where views > 0 order by views desc, worker_id limit 5) q),
        'top_favourited', (select coalesce(jsonb_agg(to_jsonb(q) order by q.favourites desc, q.worker_id), '[]'::jsonb)
          from (select * from rows where favourites > 0 order by favourites desc, worker_id limit 5) q)
      )
    );
  end if;
  if p_report = 'workers' then
    v_out := v_out || jsonb_build_object('locations', private.report_by_location(scope, v_sums));
  end if;
  return v_out;
end;
$$;

create function public.admin_report(
  p_report text, p_from date, p_to date, p_bucket text default 'day',
  p_category text default null, p_location text default null, p_provider text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('finance') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  return private.build_report(p_report,
    private.make_report_scope(p_from, p_to, p_bucket, p_category, p_location, p_provider));
end;
$$;

-- The choices of the filters. Finance may not read hidden categories directly.
create function public.admin_report_filters()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('finance') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('value', c.slug, 'label', c.name) order by c.sort_order, c.name), '[]'::jsonb)
      from public.categories c),
    'locations', (select coalesce(jsonb_agg(jsonb_build_object('value', l.slug, 'label', l.name) order by l.name, l.slug), '[]'::jsonb)
      from (select w.location_slug as slug, min(w.location) as name from public.workers w group by w.location_slug) l),
    'providers', (select coalesce(jsonb_agg(jsonb_build_object('value', pp.code, 'label', pp.name) order by pp.sort_order, pp.name), '[]'::jsonb)
      from public.payment_providers pp)
  );
end;
$$;

-- 7. The long lists, a page at a time ------------------------------------------------------------------

-- Shared by the page and the export, so a file always matches the screen.
create function private.report_worker_rows(scope private.report_scope, p_sort text, p_limit integer, p_offset integer)
returns table (
  worker_id uuid, display_name text, profession text, photo_key text, category_name text, location text,
  views bigint, favourites bigint, purchases bigint, counted_purchases bigint, revenue_santim bigint, total_count bigint
)
language sql
stable
set search_path = ''
as $$
  select x.*, count(*) over ()
  from private.report_by_worker(private.report_sums(scope)) x
  order by
    case p_sort when 'purchases' then x.purchases when 'views' then x.views when 'favourites' then x.favourites
      else x.revenue_santim end desc,
    x.revenue_santim desc, x.purchases desc, x.views desc, x.worker_id
  limit p_limit offset p_offset;
$$;

create function private.report_payment_rows(scope private.report_scope, p_status text, p_limit integer, p_offset integer)
returns table (
  payment_id uuid, created_at timestamptz, reference text, worker_id uuid, worker_name text,
  provider_name text, amount_santim integer, status text, total_count bigint
)
language sql
stable
set search_path = ''
as $$
  with page as (
    select x.*, count(*) over () as n
    from private.report_attempts(scope) x
    where x.cur and (nullif(p_status, '') is null or x.status = p_status)
    order by x.at desc, x.payment_id
    limit p_limit offset p_offset
  )
  select x.payment_id, x.at, x.reference, w.id, w.display_name, coalesce(pp.name, x.provider), x.amount_santim, x.status, x.n
  from page x
  left join public.workers w on w.id = x.worker_id
  left join public.payment_providers pp on pp.code = x.provider
  order by x.at desc, x.payment_id;
$$;

create function public.admin_report_workers(
  p_from date, p_to date,
  p_category text default null, p_location text default null, p_provider text default null,
  p_sort text default 'revenue', p_limit integer default 20, p_offset integer default 0
)
returns table (
  worker_id uuid, display_name text, profession text, photo_key text, category_name text, location text,
  views bigint, favourites bigint, purchases bigint, counted_purchases bigint, revenue_santim bigint, total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('finance') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  return query
  select r.* from private.report_worker_rows(
    -- Rows have no steps, so any step that fits the period will do.
    private.make_report_scope(p_from, p_to, 'year', p_category, p_location, p_provider), p_sort,
    least(greatest(coalesce(p_limit, 20), 1), 100), least(greatest(coalesce(p_offset, 0), 0), 100000)) r;
end;
$$;

create function public.admin_report_payments(
  p_from date, p_to date,
  p_category text default null, p_location text default null, p_provider text default null,
  p_status text default null, p_limit integer default 20, p_offset integer default 0
)
returns table (
  payment_id uuid, created_at timestamptz, reference text, worker_id uuid, worker_name text,
  provider_name text, amount_santim integer, status text, total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('finance') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  return query
  select r.* from private.report_payment_rows(
    private.make_report_scope(p_from, p_to, 'year', p_category, p_location, p_provider), p_status,
    least(greatest(coalesce(p_limit, 20), 1), 100), least(greatest(coalesce(p_offset, 0), 0), 100000)) r;
end;
$$;

-- 8. Export ----------------------------------------------------------------------------------------------

create index audit_events_report_exports_idx
  on private.audit_events (occurred_at desc, id desc) where kind = 'report_exported';

-- The report and, for workers and payments, every row of its list. The other
-- reports have their rows inside the report already.
create function public.admin_export_report(
  p_report text, p_format text, p_from date, p_to date, p_bucket text default 'day',
  p_category text default null, p_location text default null, p_provider text default null,
  p_status text default null, p_sort text default 'revenue'
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  scope private.report_scope;
  v_report jsonb;
  v_rows jsonb;
  v_count bigint;
begin
  if not public.has_admin_permission('finance') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if p_format is null or p_format not in ('pdf', 'xlsx', 'csv') then
    raise exception 'Unknown format.' using errcode = '22023';
  end if;
  if p_status is not null and p_status not in ('', 'pending', 'succeeded', 'failed', 'cancelled', 'refunded') then
    raise exception 'Unknown status.' using errcode = '22023';
  end if;
  if p_sort is null or p_sort not in ('revenue', 'purchases', 'views', 'favourites') then
    raise exception 'Unknown sort.' using errcode = '22023';
  end if;
  -- These end up in the audit log, so only codes may pass.
  if coalesce(p_category, '') !~ '^[a-z0-9-]{0,60}$' or coalesce(p_location, '') !~ '^[a-z0-9-]{0,60}$'
     or coalesce(p_provider, '') !~ '^[a-z0-9_-]{0,40}$' then
    raise exception 'Unknown filter.' using errcode = '22023';
  end if;
  scope := private.make_report_scope(p_from, p_to, p_bucket, p_category, p_location, p_provider);

  if not private.consume_rate_limit('export_report', 10, interval '1 hour') then
    raise exception 'Too many exports. Try again later.' using errcode = 'PT429';
  end if;

  v_report := private.build_report(p_report, scope);
  if p_report = 'workers' then
    select count(*), coalesce(jsonb_agg(to_jsonb(x) - 'total_count' - 'photo_key' order by x.o), '[]'::jsonb)
      into v_count, v_rows
    from (select r.*, row_number() over () as o from private.report_worker_rows(scope, p_sort, 5001, 0) r) x;
  elsif p_report = 'payments' then
    select count(*), coalesce(jsonb_agg(to_jsonb(x) - 'total_count' order by x.o), '[]'::jsonb)
      into v_count, v_rows
    from (select r.*, row_number() over () as o from private.report_payment_rows(scope, p_status, 5001, 0) r) x;
  elsif p_report = 'categories' then
    v_count := jsonb_array_length(v_report -> 'categories');
  else
    v_count := jsonb_array_length(v_report -> 'series');
  end if;
  if v_count > 5000 then
    raise exception 'More than 5,000 rows match. Narrow the filters.' using errcode = 'DW017';
  end if;

  perform private.log_event('finance', 'report_exported', p_details => jsonb_strip_nulls(jsonb_build_object(
    'report', p_report, 'format', p_format, 'rows', v_count,
    'from', p_from, 'to', p_to, 'view', p_bucket,
    'category', nullif(p_category, ''), 'location', nullif(p_location, ''), 'provider', nullif(p_provider, ''),
    'payment_status', case when p_report = 'payments' then nullif(p_status, '') end,
    'sort', case when p_report = 'workers' then p_sort end)));
  return jsonb_build_object('report', v_report, 'rows', v_rows);
end;
$$;

create function public.admin_list_report_exports(p_limit integer default 20, p_offset integer default 0)
returns table (id bigint, exported_at timestamptz, actor_name text, details jsonb, total_count bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('finance') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  return query
  select e.id, e.occurred_at, a.full_name, e.details, count(*) over ()
  from private.audit_events e
  left join public.profiles a on a.id = e.actor_id
  where e.kind = 'report_exported'
  order by e.occurred_at desc, e.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 10000);
end;
$$;

-- 9. Grants -------------------------------------------------------------------------------------------------

do $$
declare
  v_fn regprocedure;
begin
  for v_fn in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'admin_report', 'admin_report_filters', 'admin_report_workers', 'admin_report_payments',
      'admin_export_report', 'admin_list_report_exports')
  loop
    execute format('revoke execute on function %s from public, anon', v_fn);
    execute format('grant execute on function %s to authenticated', v_fn);
  end loop;

  for v_fn in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'private'::regnamespace
      and (p.proname like 'report\_%' or p.proname in ('make_report_scope', 'build_report'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated, service_role', v_fn);
  end loop;
end;
$$;
