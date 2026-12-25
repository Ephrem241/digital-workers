-- Admin reports (spec 0015), run as one transaction that rolls back.
-- Paste into the SQL editor (or execute_sql): every row must have ok = true.

begin;

create temp table t_results (n serial, check_name text, ok boolean) on commit drop;
grant insert, select on t_results to anon, authenticated, service_role;
grant usage on sequence t_results_n_seq to anon, authenticated, service_role;

-- Fixtures (as the table owner) ---------------------------------------------
-- Dated in 2001, so the figures of March 2001 hold these rows only.
-- March is 31 days, so the period before is 29 January to 28 February.
insert into public.profiles (id, full_name, role, email, created_at, deleted_at) values
  ('user_t19S', 'Super S', 'super_admin', 's19@example.test', now(), null),
  ('user_t19A', 'Admin A', 'admin', 'a19@example.test', now(), null),
  ('user_t19F', 'Finance F', 'finance_admin', 'f19@example.test', now(), null),
  ('user_t19C', 'T19 Chaltu', 'customer', 't19c@example.test', '2001-02-10 10:00+03', null),
  ('user_t19D', 'T19 Dawit', 'customer', 't19d@example.test', '2001-03-02 10:00+03', null),
  ('user_t19E', 'T19 Gone', 'customer', null, '2001-03-03 10:00+03', '2001-05-01 10:00+03'),
  -- 31 March, 23:50 in Addis Ababa.
  ('user_t19V', 'T19 Saver', 'customer', 't19v@example.test', '2001-03-31 23:50+03', null);
insert into public.categories (slug, name, is_active) values
  ('t19-a', 'T19 A', true), ('t19-b', 'T19 B', true), ('t19-off', 'T19 Off', false);
insert into public.workers (display_name, profession, category_id, location, location_slug, years_experience,
                            unlock_price_santim, is_listed, consent_recorded_at, verification_status, created_at)
select v.name, 'Tester', (select id from public.categories where slug = v.cat), v.loc, v.slug, 4, 5000, v.listed, now(), v.status, v.at::timestamptz
from (values
  ('T19 W1', 't19-a', 'T19 Addis', 't19-addis', true, 'verified', '2001-03-01 00:10+03'),
  ('T19 W2', 't19-a', 'T19 Adama', 't19-adama', true, 'verified', '2001-02-01 10:00+03'),
  ('T19 W3', 't19-b', 'T19 Addis', 't19-addis', true, 'verified', '2001-03-02 10:00+03'),
  ('T19 W4', 't19-b', 'T19 Addis', 't19-addis', true, 'verified', '2000-05-01 10:00+03'),
  ('T19 W5', 't19-b', 'T19 Addis', 't19-addis', false, 'verified', '2000-05-01 10:00+03'),
  ('T19 W6', 't19-b', 'T19 Addis', 't19-addis', true, 'pending', '2000-05-01 10:00+03'),
  ('T19 W7', 't19-off', 'T19 Addis', 't19-addis', true, 'verified', '2000-05-01 10:00+03')
) v(name, cat, loc, slug, listed, status, at);
insert into public.payment_providers (code, name, mode, is_enabled) values
  ('zz_a', 'ZZ A', 'live', true), ('zz_b', 'ZZ B', 'live', false), ('zz_c', 'ZZ C', 'live', true);

create function pg_temp.as_user(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', case when p_id is null then '{"role":"anon"}'
    else jsonb_build_object('sub', p_id, 'role', 'authenticated')::text end, true)
$$;
create function pg_temp.code(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlstate;
end $$;
create function pg_temp.wid(p_n integer) returns uuid language sql security definer as $$
  select id from public.workers where display_name = 'T19 W' || p_n
$$;
create function pg_temp.views(p_n integer) returns integer language sql security definer as $$
  select coalesce(sum(views), 0)::integer from private.worker_view_days
  where worker_id = pg_temp.wid(p_n) and day = (now() at time zone 'Africa/Addis_Ababa')::date
$$;
create function pg_temp.last_export() returns private.audit_events language sql security definer as $$
  select * from private.audit_events where kind = 'report_exported' order by id desc limit 1
$$;
create function pg_temp.exports() returns bigint language sql security definer as $$
  select count(*) from private.audit_events where kind = 'report_exported'
$$;
-- March 2001, unless told otherwise.
create function pg_temp.rep(p_report text, p_bucket text default 'day', p_category text default null,
  p_location text default null, p_provider text default null, p_from date default '2001-03-01', p_to date default '2001-03-31')
returns jsonb language sql as $$
  select public.admin_report(p_report, p_from, p_to, p_bucket, p_category, p_location, p_provider)
$$;
create function pg_temp.item(p_list jsonb, p_key text, p_value text) returns jsonb language sql as $$
  select x from jsonb_array_elements(p_list) x where x ->> p_key is not distinct from p_value
$$;
create function pg_temp.total(p_list jsonb, p_key text) returns bigint language sql as $$
  select coalesce(sum((x ->> p_key)::bigint), 0) from jsonb_array_elements(p_list) x
$$;
create function pg_temp.workers(p_sort text, p_limit integer default 20, p_offset integer default 0) returns text language sql as $$
  select coalesce(string_agg(coalesce(right(l.name, 2), '--'), ' ' order by l.o), '') from (
    select r.display_name as name, row_number() over () as o
    from public.admin_report_workers('2001-03-01', '2001-03-31', p_sort => p_sort, p_limit => p_limit, p_offset => p_offset) r) l
$$;

insert into public.payments (customer_id, worker_id, amount_santim, provider, provider_reference, status, mode, created_at, succeeded_at, refunded_at, issue) values
  -- 31 March 23:40 and 1 April 00:10 in Addis Ababa.
  ('user_t19C', pg_temp.wid(1), 5000, 'zz_a', 'T19-A', 'succeeded', 'live', '2001-03-31 23:30+03', '2001-03-31 23:40+03', null, null),
  ('user_t19C', pg_temp.wid(2), 7000, 'zz_a', 'T19-B', 'succeeded', 'live', '2001-04-01 00:05+03', '2001-04-01 00:10+03', null, null),
  -- The period before, and long before both.
  ('user_t19C', pg_temp.wid(3), 3000, 'zz_a', 'T19-P', 'succeeded', 'live', '2001-02-10 11:00+03', '2001-02-10 11:00+03', null, null),
  ('user_t19C', pg_temp.wid(4), 1000, 'zz_a', 'T19-O', 'succeeded', 'live', '2000-12-01 11:00+03', '2000-12-01 11:00+03', null, null),
  -- Paid twice for one contact: two payments, one purchase.
  ('user_t19D', pg_temp.wid(1), 5000, 'zz_b', 'T19-D1', 'succeeded', 'live', '2001-03-20 10:00+03', '2001-03-20 10:00+03', null, null),
  ('user_t19D', pg_temp.wid(1), 5000, 'zz_a', 'T19-D2', 'succeeded', 'live', '2001-03-20 11:00+03', '2001-03-20 11:00+03', null, 'duplicate_payment'),
  ('user_t19D', pg_temp.wid(3), 3000, 'zz_a', 'T19-D3', 'succeeded', 'live', '2001-03-05 10:00+03', '2001-03-05 10:00+03', null, null),
  -- None of these is revenue.
  ('user_t19D', pg_temp.wid(2), 7000, 'zz_a', 'T19-R', 'refunded', 'live', '2001-03-06 10:00+03', '2001-03-06 10:00+03', '2001-03-07 10:00+03', null),
  ('user_t19D', pg_temp.wid(2), 7000, 'zz_a', 'T19-F', 'failed', 'live', '2001-03-07 10:00+03', null, null, null),
  ('user_t19D', pg_temp.wid(2), 7000, 'zz_a', 'T19-X', 'cancelled', 'live', '2001-03-08 10:00+03', null, null, null),
  ('user_t19D', pg_temp.wid(2), 7000, 'zz_a', 'T19-N', 'pending', 'live', '2001-03-09 10:00+03', null, null, null),
  ('user_t19D', pg_temp.wid(4), 9000, 'zz_a', 'T19-T', 'succeeded', 'test', '2001-03-10 10:00+03', '2001-03-10 10:00+03', null, null),
  -- A customer who deleted the account, and a worker who was deleted.
  ('user_t19E', pg_temp.wid(1), 5000, 'zz_a', 'T19-G', 'succeeded', 'live', '2001-03-21 10:00+03', '2001-03-21 10:00+03', null, null),
  ('user_t19D', null, 2000, 'zz_a', 'T19-Z', 'succeeded', 'live', '2001-03-22 10:00+03', '2001-03-22 10:00+03', null, 'recipient_missing');
insert into public.contact_purchases (customer_id, worker_id, payment_id, price_santim, created_at)
select customer_id, worker_id, id, amount_santim, succeeded_at from public.payments
where provider_reference in ('T19-A', 'T19-B', 'T19-P', 'T19-O', 'T19-D1', 'T19-D3', 'T19-R', 'T19-T', 'T19-G');

insert into public.saved_workers (customer_id, worker_id, created_at) values
  ('user_t19D', pg_temp.wid(1), '2001-03-02 12:00+03'), ('user_t19V', pg_temp.wid(1), '2001-03-31 23:55+03'),
  ('user_t19C', pg_temp.wid(3), '2001-03-03 12:00+03'), ('user_t19C', pg_temp.wid(1), '2001-02-11 12:00+03');

-- Who may call what -------------------------------------------------------------
create temp table t_admin (q text) on commit drop;
insert into t_admin values
  ('select public.admin_report(''overview'', ''2001-03-01'', ''2001-03-31'')'), ('select public.admin_report_filters()'),
  ('select * from public.admin_report_workers(''2001-03-01'', ''2001-03-31'')'),
  ('select * from public.admin_report_payments(''2001-03-01'', ''2001-03-31'')'),
  ('select public.admin_export_report(''revenue'', ''csv'', ''2001-03-01'', ''2001-03-31'')'),
  ('select * from public.admin_list_report_exports()');
create temp table t_never (q text) on commit drop;
insert into t_never values
  ('select * from private.worker_view_days'), ('insert into private.worker_view_days (worker_id, day) values (gen_random_uuid(), now())'),
  ('delete from private.worker_view_days'), ('select * from private.paid_purchases'), ('select * from private.revenue_payments'),
  ('select private.build_report(''overview'', null)'),
  ('select private.make_report_scope(''2001-03-01'', ''2001-03-31'', ''day'', null, null, null)');
grant select on t_admin, t_never to anon, authenticated, service_role;

set local role anon;
select pg_temp.as_user(null);
insert into t_results (check_name, ok) select 'signed out: ' || q, pg_temp.code(q) = '42501' from (select q from t_admin union all select q from t_never) x;
set local role authenticated;
select pg_temp.as_user('user_t19D');
insert into t_results (check_name, ok) select 'customer: ' || q, pg_temp.code(q) = '42501' from (select q from t_admin union all select q from t_never) x;
select pg_temp.as_user('user_t19A');
insert into t_results (check_name, ok) select 'admin: ' || q, pg_temp.code(q) = '42501' from (select q from t_admin union all select q from t_never) x;
select pg_temp.as_user('user_t19S');
insert into t_results (check_name, ok) select 'super admin: ' || q, pg_temp.code(q) = 'ok' from t_admin union all
  select 'super admin: ' || q, pg_temp.code(q) = '42501' from t_never;
select pg_temp.as_user('user_t19F');
insert into t_results (check_name, ok) select 'finance admin: ' || q, pg_temp.code(q) = 'ok' from t_admin union all
  select 'finance admin: ' || q, pg_temp.code(q) = '42501' from t_never;
set local role service_role;
select pg_temp.as_user(null);
insert into t_results (check_name, ok) select 'service role: ' || q, pg_temp.code(q) = '42501' from t_never;

-- Counting views ------------------------------------------------------------------
set local role anon;
select pg_temp.as_user(null);
select public.record_worker_view(pg_temp.wid(1)) from generate_series(1, 2);
insert into t_results (check_name, ok) values
  ('views: hidden, pending, inactive and unknown workers are silent', pg_temp.code(
    'select public.record_worker_view(x) from unnest(array[pg_temp.wid(5), pg_temp.wid(6), pg_temp.wid(7), gen_random_uuid(), null]) x') = 'ok');
set local role authenticated;
select pg_temp.as_user('user_t19D');
select public.record_worker_view(pg_temp.wid(1));
select pg_temp.as_user('user_t19A');
select public.record_worker_view(pg_temp.wid(1));
insert into t_results (check_name, ok) values
  ('views: visitors and customers count, admins do not', pg_temp.views(1) = 3),
  ('views: nothing for workers who are not public', pg_temp.views(5) + pg_temp.views(6) + pg_temp.views(7) = 0);
reset role;
-- Counting "began" on 15 March 2001.
insert into private.worker_view_days (worker_id, day, views) values
  (pg_temp.wid(1), '2001-03-15', 10), (pg_temp.wid(1), '2001-03-31', 10), (pg_temp.wid(3), '2001-03-16', 5), (pg_temp.wid(1), '2001-04-01', 100);

-- Figures -----------------------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user('user_t19F');
create temp table t_rep as
  select r as name, pg_temp.rep(r) as j from unnest(array['overview', 'revenue', 'workers', 'customers', 'categories', 'payments']) r;
insert into t_results (check_name, ok)
select 'figures in ' || t.name || ': ' || v.n, v.ok from t_rep t, lateral (select t.j -> 'figures' as f) f, lateral (values
  ('revenue is paid, live and kept, by Ethiopian day', f.f -> 'revenue' = '{"current":25000,"previous":3000}'),
  ('a double payment is one purchase', f.f -> 'purchases' = '{"current":4,"previous":1}'),
  ('purchase value', f.f -> 'purchase_value' = '{"current":18000,"previous":3000}'),
  ('new customers, without deleted accounts', f.f -> 'customers' = '{"current":2,"previous":1}'),
  ('new workers', f.f -> 'workers' = '{"current":2,"previous":1}'),
  ('conversion starts when views were counted', f.f -> 'conversion' = '{"purchases":3,"views":25,"previous_purchases":0,"previous_views":0}'),
  ('says since when', f.f ->> 'views_since' = '2001-03-15')
) v(n, ok);

insert into t_results (check_name, ok)
select 'series by ' || b || ' adds up', pg_temp.total(s, 'revenue') = 25000 and pg_temp.total(s, 'purchases') = 4
  and pg_temp.total(s, 'purchase_value') = 18000 and pg_temp.total(s, 'transactions') = 10 and pg_temp.total(s, 'successful') = 7
  and pg_temp.total(s, 'failed') = 1 and pg_temp.total(s, 'cancelled') = 1
  and pg_temp.total(s, 'customers') = 2 and pg_temp.total(s, 'workers') = 2 and jsonb_array_length(s) = v.points
from (values ('day', 31), ('week', 5), ('month', 1), ('year', 1)) v(b, points), lateral (select pg_temp.rep('revenue', b) -> 'series' as s) x;
insert into t_results (check_name, ok)
select v.n, v.ok from t_rep t, lateral (values
  ('series: the first step is labelled with the range', pg_temp.rep('revenue', 'week') -> 'series' -> 0 ->> 'date' = '2001-03-01'),
  ('series: weeks start on Monday', pg_temp.rep('revenue', 'week') -> 'series' -> 1 ->> 'date' = '2001-03-05'),
  ('series: the last day holds the late payment', (t.j -> 'series' -> 30 ->> 'revenue') = '5000' and (t.j -> 'series' -> 30 ->> 'customers') = '1'),
  ('period: one day', pg_temp.rep('revenue', p_from => '2001-03-31') -> 'figures' -> 'revenue' ->> 'current' = '5000'),
  ('period: the next day', pg_temp.rep('revenue', p_from => '2001-04-01', p_to => '2001-04-01') -> 'figures' -> 'revenue' = '{"current":7000,"previous":5000}'),
  ('period: a leap day', jsonb_array_length(pg_temp.rep('revenue', p_from => '2004-02-01', p_to => '2004-02-29') -> 'series') = 29),
  ('period: an empty one is zero, not missing', pg_temp.rep('revenue', p_from => '2000-06-01', p_to => '2000-06-30') -> 'figures' -> 'revenue' = '{"current":0,"previous":0}'),
  ('period: backwards is refused', pg_temp.code('select pg_temp.rep(''revenue'', p_from => ''2001-04-01'', p_to => ''2001-03-01'')') = '22023'),
  ('period: too many points are refused', pg_temp.code('select pg_temp.rep(''revenue'', p_from => ''2001-01-01'', p_to => ''2003-01-01'')') = '22023'),
  ('period: an unknown step is refused', pg_temp.code('select pg_temp.rep(''revenue'', ''hour'')') = '22023'),
  ('an unknown report is refused', pg_temp.code('select pg_temp.rep(''secrets'')') = '22023'),
  ('null report is refused', pg_temp.code('select pg_temp.rep(null)') = '22023')
) v(n, ok) where t.name = 'revenue';

-- Categories, locations, providers -----------------------------------------------------
insert into t_results (check_name, ok)
select v.n, v.ok from (select j -> 'categories' as c from t_rep where name = 'categories') t, lateral (values
  ('categories: A', pg_temp.item(t.c, 'slug', 't19-a') @> '{"revenue":20000,"previous_revenue":0,"purchases":3,"counted_purchases":3,"views":20}'),
  ('categories: B', pg_temp.item(t.c, 'slug', 't19-b') @> '{"revenue":3000,"previous_revenue":3000,"purchases":1,"counted_purchases":0,"views":5}'),
  ('categories: one that sold nothing and is off is there', pg_temp.item(t.c, 'slug', 't19-off') @> '{"revenue":0,"active":false}'),
  ('categories: a deleted worker is its own row', pg_temp.item(t.c, 'slug', null) @> '{"revenue":2000,"name":null}'),
  ('categories: every one is listed', jsonb_array_length(t.c) = (select jsonb_array_length(public.admin_report_filters() -> 'categories') + 1)),
  ('categories: they add up to the total', pg_temp.total(t.c, 'revenue') = 25000 and pg_temp.total(t.c, 'purchases') = 4 and pg_temp.total(t.c, 'previous_revenue') = 3000),
  ('categories: best first', t.c -> 0 ->> 'slug' = 't19-a')
) v(n, ok);
insert into t_results (check_name, ok)
select v.n, v.ok from (select j from t_rep where name = 'workers') t, lateral (values
  ('locations: Addis', pg_temp.item(t.j -> 'locations', 'slug', 't19-addis') @> '{"revenue":23000,"purchases":4,"counted_purchases":3,"views":25,"name":"T19 Addis"}'),
  ('locations: one without sales', pg_temp.item(t.j -> 'locations', 'slug', 't19-adama') @> '{"revenue":0,"purchases":0,"views":0}'),
  ('top: most purchased', t.j -> 'top_purchased' -> 0 ->> 'display_name' = 'T19 W1' and jsonb_array_length(t.j -> 'top_purchased') = 2),
  ('top: most viewed', t.j -> 'top_viewed' -> 0 @> '{"display_name":"T19 W1","views":20}'),
  ('top: most favourited', t.j -> 'top_favourited' -> 0 @> '{"display_name":"T19 W1","favourites":2}'),
  ('top: a deleted worker is never ranked', not (t.j -> 'top_revenue') @> '[{"worker_id":null}]')
) v(n, ok);
insert into t_results (check_name, ok)
select v.n, v.ok from (select j from t_rep where name = 'payments') t, lateral (values
  ('payments: counts are live payments', t.j -> 'counts' = '{"transactions":10,"previous_transactions":1,"successful":7,"refunded":1,"failed":1,"cancelled":1,"pending":1}'),
  ('providers: A', pg_temp.item(t.j -> 'providers', 'code', 'zz_a') @> '{"payments":9,"successful":6,"failed":1,"cancelled":1,"pending":1,"revenue":20000}'),
  ('providers: one that is off but was used', pg_temp.item(t.j -> 'providers', 'code', 'zz_b') @> '{"payments":1,"successful":1,"revenue":5000}'),
  ('providers: one that is on but unused', pg_temp.item(t.j -> 'providers', 'code', 'zz_c') @> '{"payments":0,"revenue":0}'),
  ('providers: they add up to the total', pg_temp.total(t.j -> 'providers', 'revenue') = 25000)
) v(n, ok);

-- Customers --------------------------------------------------------------------------------
insert into t_results (check_name, ok)
select v.n, v.ok from (select j -> 'customers' as c from t_rep where name = 'customers') t, lateral (values
  ('customers: active bought, paid or saved', t.c -> 'active' = '{"current":3,"previous":1}'),
  ('customers: buyers without deleted accounts', t.c -> 'buyers' = '{"current":2,"previous":1}'),
  ('customers: returning', t.c -> 'returning' = '{"current":1,"previous":1}'),
  ('customers: retained', t.c ->> 'retained' = '1'),
  ('customers: purchases of those buyers', t.c ->> 'purchases' = '3'),
  ('customers: how many bought how often', t.c -> 'frequency' = '[1,1,0,0,0]'),
  ('customers: an empty period is zero', pg_temp.rep('customers', p_from => '2000-06-01', p_to => '2000-06-30') -> 'customers'
    @> '{"active":{"current":0,"previous":0},"buyers":{"current":0,"previous":0},"retained":0,"purchases":0,"frequency":[0,0,0,0,0]}')
) v(n, ok);

-- Filters ------------------------------------------------------------------------------------
insert into t_results (check_name, ok) values
  ('filter: category', pg_temp.rep('revenue', p_category => 't19-a') -> 'figures' @> '{"revenue":{"current":20000,"previous":0},"purchases":{"current":3,"previous":0},"workers":{"current":1,"previous":1}}'),
  ('filter: category leaves registrations alone', pg_temp.rep('revenue', p_category => 't19-a') -> 'figures' -> 'customers' ->> 'current' = '2'),
  ('filter: category and views', pg_temp.rep('revenue', p_category => 't19-b') -> 'figures' -> 'conversion' ->> 'views' = '5'),
  ('filter: location', pg_temp.rep('revenue', p_location => 't19-adama') -> 'figures' -> 'revenue' ->> 'current' = '0'),
  ('filter: provider', pg_temp.rep('revenue', p_provider => 'zz_b') -> 'figures' @> '{"revenue":{"current":5000,"previous":0},"purchases":{"current":1,"previous":0}}'),
  ('filter: a provider has no conversion', pg_temp.rep('revenue', p_provider => 'zz_b') -> 'figures' -> 'conversion' = 'null'),
  ('filter: combined', pg_temp.rep('revenue', p_category => 't19-a', p_location => 't19-addis', p_provider => 'zz_a') -> 'figures' -> 'revenue' ->> 'current' = '15000'),
  ('filter: unknown category finds nothing', pg_temp.rep('revenue', p_category => 'nope') -> 'figures' -> 'revenue' ->> 'current' = '0'),
  ('filter: only the chosen category is listed', jsonb_array_length(pg_temp.rep('categories', p_category => 't19-a') -> 'categories') = 1),
  ('filter: buyers of a category', pg_temp.rep('customers', p_category => 't19-b') -> 'customers' @> '{"buyers":{"current":1,"previous":1},"returning":{"current":0,"previous":1},"retained":0}'),
  ('filter choices: hidden categories are offered', public.admin_report_filters() -> 'categories' @> '[{"value":"t19-off","label":"T19 Off"}]'),
  ('filter choices: locations and providers', public.admin_report_filters() -> 'locations' @> '[{"value":"t19-adama","label":"T19 Adama"}]'
    and public.admin_report_filters() -> 'providers' @> '[{"value":"zz_b","label":"ZZ B"}]');

-- Lists ----------------------------------------------------------------------------------------
insert into t_results (check_name, ok) values
  ('workers: by revenue', pg_temp.workers('revenue') = 'W1 W3 --'),
  ('workers: by views', pg_temp.workers('views') = 'W1 W3 --'),
  ('workers: unknown sort is revenue', pg_temp.workers('x; drop') = 'W1 W3 --'),
  ('workers: page 2 does not repeat', pg_temp.workers('revenue', 1, 1) = 'W3'),
  ('workers: total on page 2', (select total_count = 3 from public.admin_report_workers('2001-03-01', '2001-03-31', p_limit => 1, p_offset => 1))),
  ('workers: rows add up', (select sum(revenue_santim) = 25000 and sum(purchases) = 4 and sum(views) = 25 and sum(favourites) = 3
     from public.admin_report_workers('2001-03-01', '2001-03-31'))),
  ('payments list: live ones, newest first', (select string_agg(right(reference, 1), '' order by o) = 'AZG21NXFR3'
     from (select reference, row_number() over () as o from public.admin_report_payments('2001-03-01', '2001-03-31')) x)),
  ('payments list: status', (select count(*) = 1 and min(reference) = 'T19-F' from public.admin_report_payments('2001-03-01', '2001-03-31', p_status => 'failed'))),
  ('payments list: category', (select count(*) = 1 from public.admin_report_payments('2001-03-01', '2001-03-31', p_category => 't19-b'))),
  ('payments list: total on page 2', (select max(total_count) = 10 and count(*) = 4 from public.admin_report_payments('2001-03-01', '2001-03-31', p_limit => 6, p_offset => 6)));

-- Export -----------------------------------------------------------------------------------------
-- The access checks used one of this admin's ten exports.
create temp table t_exp as
  select public.admin_export_report('payments', 'pdf', '2001-03-01', '2001-03-31', p_category => 't19-a', p_status => 'succeeded') as p,
         null::jsonb as e, null::jsonb as w;
update t_exp set e = to_jsonb(pg_temp.last_export());
update t_exp set w = public.admin_export_report('workers', 'xlsx', '2001-03-01', '2001-03-31', p_sort => 'views');
insert into t_results (check_name, ok)
select v.n, v.ok from t_exp x, lateral (values
  ('export: only rows that match', jsonb_array_length(x.p -> 'rows') = 4 and pg_temp.total(x.p -> 'rows', 'amount_santim') = 20000),
  ('export: the figures match the page', x.w -> 'report' = pg_temp.rep('workers')),
  ('export: worker rows match the page', jsonb_array_length(x.w -> 'rows') = 3 and pg_temp.total(x.w -> 'rows', 'revenue_santim') = 25000),
  ('export: no customer, email, phone or photo', (x.p::text || (x.w -> 'rows')::text) !~ '(example\.test|\+251|user_t19|Chaltu|Dawit|photo_key)'),
  ('export: logged with codes only', x.e -> 'details' = '{"report":"payments","format":"pdf","rows":4,"from":"2001-03-01","to":"2001-03-31","view":"day","category":"t19-a","payment_status":"succeeded"}'
    and x.e ->> 'actor_id' = 'user_t19F' and x.e ->> 'area' = 'finance')
) v(n, ok);
insert into t_results (check_name, ok) values
  ('export: series reports have no separate rows', public.admin_export_report('revenue', 'csv', '2001-03-01', '2001-03-31') -> 'rows' = 'null'),
  ('export: counts its rows', (pg_temp.last_export()).details ->> 'rows' = '31'),
  ('export: unknown format', pg_temp.code('select public.admin_export_report(''revenue'', ''exe'', ''2001-03-01'', ''2001-03-31'')') = '22023'),
  ('export: unknown report', pg_temp.code('select public.admin_export_report(''x'', ''csv'', ''2001-03-01'', ''2001-03-31'')') = '22023'),
  ('export: free text cannot reach the log', pg_temp.code('select public.admin_export_report(''revenue'', ''csv'', ''2001-03-01'', ''2001-03-31'', p_location => ''+251 911'')') = '22023'
    and pg_temp.code('select public.admin_export_report(''revenue'', ''csv'', ''2001-03-01'', ''2001-03-31'', p_status => ''+251 911'')') = '22023'
    and pg_temp.code('select public.admin_export_report(''workers'', ''csv'', ''2001-03-01'', ''2001-03-31'', p_sort => ''+251 911'')') = '22023');
insert into t_results (check_name, ok) values
  ('history: newest first, with who', (select actor_name = 'Finance F' and details ->> 'report' = 'revenue' and total_count = pg_temp.exports()
     from public.admin_list_report_exports(1))),
  ('history: page 2', (select details ->> 'report' = 'workers' from public.admin_list_report_exports(1, 1))),
  ('history: in the audit log too', exists (select 1 from public.admin_list_activity('finance') where kind = 'report_exported'));
-- Refused calls cost nothing, so four are used: six more work.
select public.admin_export_report('revenue', 'csv', '2001-03-01', '2001-03-31') from generate_series(1, 5);
insert into t_results (check_name, ok) values
  ('export: tenth works', pg_temp.code('select public.admin_export_report(''revenue'', ''csv'', ''2001-03-01'', ''2001-03-31'')') = 'ok'),
  ('export: eleventh is refused', pg_temp.code('select public.admin_export_report(''revenue'', ''csv'', ''2001-03-01'', ''2001-03-31'')') = 'PT429');

-- Row limit: 5,001 more payments that failed.
reset role;
insert into public.payments (customer_id, worker_id, amount_santim, provider, provider_reference, status, created_at)
select 'user_t19D', pg_temp.wid(2), 100, 'zz_a', 'T19-M' || g, 'failed', '2002-03-05 10:00+03' from generate_series(1, 5001) g;
set local role authenticated;
select pg_temp.as_user('user_t19S');
insert into t_results (check_name, ok) values
  ('export: too many rows is refused', pg_temp.code('select public.admin_export_report(''payments'', ''csv'', ''2002-03-01'', ''2002-03-31'')') = 'DW017'),
  ('export: narrower filters work', pg_temp.code('select public.admin_export_report(''payments'', ''csv'', ''2002-03-01'', ''2002-03-31'', p_status => ''succeeded'')') = 'ok'),
  ('the dashboard still agrees', public.admin_dashboard('2001-03-01', '2001-03-31') -> 'revenue' ->> 'current' = '25000'
     and public.admin_dashboard('2001-03-01', '2001-03-31') -> 'purchases' ->> 'current' = '4'),
  ('the transactions page still agrees', public.admin_payment_analytics('2001-03-01', '2001-03-31') -> 'revenue' ->> 'current' = '25000');

-- Nothing about views without any views ---------------------------------------------------------
reset role;
delete from private.worker_view_days;
set local role authenticated;
insert into t_results (check_name, ok) values
  ('views: before the first one there is no conversion', pg_temp.rep('overview') -> 'figures' @> '{"views_since":null,"conversion":{"views":0,"purchases":0}}');

select check_name, ok from t_results order by ok nulls first, n;

rollback;
