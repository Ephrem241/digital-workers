-- Admin roles, the audit log and the dashboard figures (spec 0010), run as
-- one transaction that rolls back. Paste into the SQL editor (or
-- execute_sql): every row must have ok = true.

begin;

create temp table t_results (check_name text, ok boolean) on commit drop;
grant insert, select on t_results to anon, authenticated, service_role;

-- Fixtures (as the table owner) ---------------------------------------------
-- The figures are checked for 2001, so rows that already exist don't matter.
insert into public.profiles (id, full_name, role, email, created_at) values
  ('user_t14S', 'Super S', 'super_admin', 's14@example.test', now()),
  ('user_t14A', 'Admin A', 'admin', 'a14@example.test', now()),
  ('user_t14F', 'Finance F', 'finance_admin', 'f14@example.test', now()),
  ('user_t14X', 'Gone Admin', 'super_admin', null, now()),
  ('user_t14C', 'Customer C', 'customer', 'c14@example.test', '2001-03-05 12:00+03'),
  ('user_t14D', 'Customer D', 'customer', 'd14@example.test', '2001-02-10 12:00+03');
update public.profiles set deleted_at = now() where id = 'user_t14X';

insert into public.categories (slug, name, is_active) values
  ('t14-cooks', 'T14 Cooks', true), ('t14-drivers', 'T14 Drivers', true), ('t14-off', 'T14 Off', false);

insert into public.workers (display_name, profession, category_id, location, location_slug,
                            unlock_price_santim, is_listed, consent_recorded_at, verification_status, created_at)
select v.n, 'Tester', (select id from public.categories where slug = v.c), 'Addis Ababa', 'addis-ababa',
       5000, v.l, '2001-01-01', v.s, v.at::timestamptz
from (values
  ('T14 One',  't14-cooks',   true,  'verified',  '2001-03-01 00:30+03'),
  ('T14 Two',  't14-drivers', true,  'pending',   '2001-03-10 12:00+03'),
  ('T14 Gone', 't14-cooks',   true,  'verified',  '2001-03-31 23:30+03'),
  ('T14 Susp', 't14-cooks',   false, 'suspended', '2001-02-15 12:00+03')
) as v(n, c, l, s, at);
create temp table t_w on commit drop as
  select substr(display_name, 5) as n, id from public.workers where display_name like 'T14 %';
grant select on t_w to anon, authenticated, service_role;
create function pg_temp.wid(p text) returns uuid language sql as $$ select id from t_w where n = p $$;
insert into public.worker_contacts (worker_id, phone_e164) values (pg_temp.wid('One'), '+251900000014');

-- Payments: which ones are revenue, and on which Ethiopian day.
create temp table t_p (n text, id uuid default gen_random_uuid(), w text, amount integer, status text, mode text, at timestamptz) on commit drop;
grant select on t_p to anon, authenticated, service_role;
insert into t_p (n, w, amount, status, mode, at) values
  ('late',     'One',  10000, 'succeeded', 'live', '2001-03-04 23:30+03'),
  ('early',    'One',  20000, 'succeeded', 'live', '2001-03-05 00:30+03'),
  ('driver',   'Two',  5000,  'succeeded', 'live', '2001-03-20 12:00+03'),
  ('deleted',  'Gone', 7000,  'succeeded', 'live', '2001-03-21 12:00+03'),
  ('before',   'One',  14000, 'succeeded', 'live', '2001-02-20 12:00+03'),
  ('test',     'Two',  900000, 'succeeded', 'test', '2001-03-06 12:00+03'),
  ('refunded', 'Two',  900000, 'refunded', 'live', '2001-03-07 12:00+03'),
  ('failed',   'Two',  900000, 'failed',   'live', '2001-03-08 12:00+03'),
  ('pending',  'Two',  900000, 'pending',  'live', '2001-03-08 12:00+03');
insert into public.payments (id, customer_id, worker_id, amount_santim, provider, provider_reference, status, mode, succeeded_at, created_at)
select id, 'user_t14C', pg_temp.wid(w), amount, 'zz', 'ref-0014-' || n, status, mode,
       case when status in ('succeeded', 'refunded') then at end, at from t_p;
insert into public.contact_purchases (customer_id, worker_id, payment_id, price_santim, created_at)
select c, pg_temp.wid(w), id, amount, at from t_p
join (values ('late', 'user_t14C'), ('driver', 'user_t14C'), ('before', 'user_t14D'), ('test', 'user_t14D')) v(n2, c) on v.n2 = n;
-- The worker of a paid payment is later removed by the owner.
delete from public.workers where id = pg_temp.wid('Gone');

create function pg_temp.events(p_kind text, p_worker uuid default null, p_profile text default null) returns bigint
language sql security definer as $$
  select count(*) from private.audit_events e
  where e.kind = p_kind and (p_worker is null or e.worker_id = p_worker) and (p_profile is null or e.profile_id = p_profile)
$$;
create function pg_temp.last_event() returns jsonb language sql security definer as $$
  select to_jsonb(e) from private.audit_events e order by e.id desc limit 1
$$;
-- Runs a statement and records whether it was refused (42501).
create function pg_temp.denied(p_name text, p_sql text) returns void language plpgsql as $$
begin
  execute p_sql;
  insert into t_results values (p_name, false);
exception when insufficient_privilege then
  insert into t_results values (p_name, true);
end $$;
create function pg_temp.bad_range(p_name text, p_sql text) returns void language plpgsql as $$
begin
  execute p_sql;
  insert into t_results values (p_name, false);
exception when sqlstate '22023' then
  insert into t_results values (p_name, true);
end $$;

create temp table t_calls (perm text, q text) on commit drop;
grant select on t_calls to anon, authenticated;
insert into t_calls values
  ('workers', 'select * from public.admin_list_workers()'),
  ('workers', 'select * from public.admin_get_worker(gen_random_uuid())'),
  ('workers', 'select public.admin_save_worker(null,''x'',''x'',''t14-cooks'',''x'',''x'',1,'''',''{}'',''{}'',''flexible'',5000,false,false,null)'),
  ('workers', 'select public.admin_delete_worker(gen_random_uuid())'),
  ('workers', 'select public.admin_remove_worker_photo(gen_random_uuid(), gen_random_uuid())'),
  ('workers or finance', 'select * from public.admin_list_failed_jobs()'),  -- finance since 0018: payment checks
  ('workers', 'insert into public.categories (slug, name) values (''t14-x'', ''X'')'),
  ('customers', 'select * from public.admin_list_customers()'),
  ('customers', 'select * from public.admin_get_customer(''user_t14C'')'),
  ('customers', 'select public.admin_set_customer_disabled(''user_t14C'', true, null)'),
  ('finance', 'select * from public.admin_list_payments()'),
  ('finance', 'select * from public.admin_get_payment(gen_random_uuid())'),
  ('finance', 'select * from public.admin_list_customer_payments(''user_t14C'')'),
  ('finance', 'select public.admin_record_refund((select id from t_p where n = ''late''), ''x'')'),
  ('any', 'select public.admin_dashboard(''2001-03-01'', ''2001-03-31'', ''day'')'),
  ('any', 'select * from public.admin_list_activity()');
create temp table t_never (q text) on commit drop;
grant select on t_never to anon, authenticated, service_role;
insert into t_never values
  ('select * from private.audit_events'),
  ('insert into private.audit_events (area, kind) values (''role'', ''role_changed'')'),
  ('update private.audit_events set actor_id = null'),
  ('delete from private.audit_events'),
  ('select private.log_event(''role'', ''role_changed'')'),
  ('select * from private.revenue_payments');

-- Signed out -------------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select pg_temp.denied('signed out: ' || q, q) from t_calls;
select pg_temp.denied('signed out: ' || q, q) from t_never;
select pg_temp.denied('signed out: get_my_admin_access', 'select * from public.get_my_admin_access()');
insert into t_results values
  ('signed out: no permission', not public.has_admin_permission('workers')),
  ('signed out: sees public workers only', (select count(*) = 1 from public.workers where id in (select id from t_w)));

-- Customer ----------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"user_t14C","role":"authenticated"}';
select pg_temp.denied('customer: ' || q, q) from t_calls;
select pg_temp.denied('customer: ' || q, q) from t_never;
select pg_temp.denied('customer: change role', 'update public.profiles set role = ''super_admin'' where id = ''user_t14C''');
insert into t_results values
  ('customer: not an admin', not public.is_admin()),
  ('customer: no access row', (select count(*) = 0 from public.get_my_admin_access())),
  ('customer: no permissions', not (public.has_admin_permission('workers') or public.has_admin_permission('customers')
     or public.has_admin_permission('finance') or public.has_admin_permission('roles'))),
  ('customer: own profile only', (select count(*) = 1 from public.profiles));

-- Deleted admin -------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"user_t14X","role":"authenticated"}';
select pg_temp.denied('deleted admin: ' || q, q) from t_calls;
insert into t_results values
  ('deleted admin: not an admin', not public.is_admin()),
  ('deleted admin: no access row', (select count(*) = 0 from public.get_my_admin_access()));

-- Finance Admin ---------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"user_t14F","role":"authenticated"}';
select pg_temp.denied('finance: ' || q, q) from t_calls where perm in ('workers', 'customers');
select pg_temp.denied('finance: ' || q, q) from t_never;
select pg_temp.denied('finance: change role', 'update public.profiles set role = ''super_admin'' where id = ''user_t14F''');
select pg_temp.denied('finance: direct write', 'update public.workers set unlock_price_santim = 100');
insert into t_results values
  ('finance: access row', (select role = 'finance_admin' and permissions = array['finance'] and full_name = 'Finance F' from public.get_my_admin_access())),
  ('finance: opens /admin', public.is_admin()),
  ('finance: phone number locked', (select status = 'locked' and phone_e164 is null from public.get_worker_contact(pg_temp.wid('One')))),
  ('finance: no phone rows', (select count(*) = 0 from public.worker_contacts)),
  ('finance: no customer profiles', (select count(*) = 1 from public.profiles)),
  ('finance: no hidden workers', (select count(*) = 0 from public.workers where id = pg_temp.wid('Susp'))),
  ('finance: worker price unchanged', (select unlock_price_santim = 5000 from public.workers where id = pg_temp.wid('One'))),
  ('finance: lists payments', (select count(*) = 9 from public.admin_list_payments('ref-0014-', null, 50))),
  ('finance: dashboard keys', (select array_agg(k order by k) = array['needs_review','purchases','revenue','sales','series','transactions']
     from jsonb_object_keys(public.admin_dashboard('2001-03-01', '2001-03-31', 'day')) k)),
  ('finance: series has no worker or customer counts', (select not (s ? 'workers' or s ? 'customers') and s ? 'revenue' and s ? 'purchases'
     from jsonb_path_query_first(public.admin_dashboard('2001-03-01', '2001-03-31', 'day'), '$.series[0]') s)),
  ('finance: activity areas', (select array_agg(distinct area order by area) = array['finance','purchase'] from public.admin_list_activity(null, null, null, 100))),
  ('finance: cannot ask for worker events', (select count(*) = 0 from public.admin_list_activity('worker'))),
  ('finance: sees amounts', (select bool_and(amount_santim is not null and payment_id is not null) from public.admin_list_activity('purchase')));

-- Admin -----------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"user_t14A","role":"authenticated"}';
select pg_temp.denied('admin: ' || q, q) from t_calls where perm = 'finance';
select pg_temp.denied('admin: ' || q, q) from t_never;
select pg_temp.denied('admin: change role', 'update public.profiles set role = ''super_admin'' where id = ''user_t14A''');
insert into t_results values
  ('admin: access row', (select role = 'admin' and permissions = array['workers','customers'] from public.get_my_admin_access())),
  ('admin: no payments', (select count(*) = 0 from public.payments)),
  ('admin: no purchases (they hold prices)', (select count(*) = 0 from public.contact_purchases)),
  ('admin: no refunds', (select count(*) = 0 from public.refunds)),
  ('admin: customer total is withheld', (select paid_santim is null and payment_count = 9 from public.admin_get_customer('user_t14C'))),
  ('admin: reads phone', (select status = 'unlocked' from public.get_worker_contact(pg_temp.wid('One')))),
  ('admin: dashboard keys', (select array_agg(k order by k) = array['customers','purchases','recent_workers','series','workers']
     from jsonb_object_keys(public.admin_dashboard('2001-03-01', '2001-03-31', 'day')) k)),
  ('admin: no revenue in the series', (select not (s ? 'revenue')
     from jsonb_path_query_first(public.admin_dashboard('2001-03-01', '2001-03-31', 'day'), '$.series[0]') s)),
  ('admin: no finance or role events', (select count(*) = 0 from public.admin_list_activity(null, null, null, 100) where area in ('finance', 'role'))),
  ('admin: purchase events carry no amount', (select count(*) >= 4 and bool_and(amount_santim is null and payment_id is null) from public.admin_list_activity('purchase')));

-- Audit: each change is one event by the right person -----------------------------------
-- Signed-in users cannot write these tables directly any more (0015), so the
-- changes run as the owner while the claims still name the admin.
select pg_temp.denied('admin: direct write to workers', 'update public.workers set bio = bio');
select pg_temp.denied('admin: direct write to worker_contacts', 'delete from public.worker_contacts');
reset role;
create temp table t_n (n bigint) on commit drop;
grant all on t_n to authenticated;

update public.workers set display_name = display_name where id = pg_temp.wid('Two');
insert into t_results values ('audit: saving without a change writes nothing', pg_temp.last_event() ->> 'worker_id' is distinct from pg_temp.wid('Two')::text
  or pg_temp.last_event() ->> 'kind' = 'worker_created');

update public.workers set verification_status = 'verified', bio = 'Checked' where id = pg_temp.wid('Two');
insert into t_results select 'audit: verified', e ->> 'kind' = 'worker_verified' and e ->> 'actor_id' = 'user_t14A' and e ->> 'actor_role' = 'admin'
  and e ->> 'worker_id' = pg_temp.wid('Two')::text and e -> 'details' -> 'changed' = '["about", "status"]'
  and e -> 'details' ->> 'old_status' = 'pending' from pg_temp.last_event() e;
update public.workers set verification_status = 'suspended' where id = pg_temp.wid('Two');
insert into t_results select 'audit: suspended', e ->> 'kind' = 'worker_suspended' from pg_temp.last_event() e;
update public.workers set verification_status = 'rejected' where id = pg_temp.wid('Two');
insert into t_results select 'audit: leaving a suspension', e ->> 'kind' = 'worker_restored' from pg_temp.last_event() e;
update public.workers set verification_status = 'pending' where id = pg_temp.wid('Two');
insert into t_results select 'audit: other status', e ->> 'kind' = 'worker_status_changed' from pg_temp.last_event() e;
update public.workers set unlock_price_santim = 6000 where id = pg_temp.wid('Two');
insert into t_results select 'audit: price, old and new', e ->> 'kind' = 'worker_price_changed'
  and (e -> 'details' ->> 'old_price_santim')::int = 5000 and (e -> 'details' ->> 'price_santim')::int = 6000 from pg_temp.last_event() e;
select public.admin_add_worker_photo(pg_temp.wid('Two'), 'workers/' || pg_temp.wid('Two') || '/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp');
insert into t_results select 'audit: photo', e ->> 'kind' = 'worker_photo_added' from pg_temp.last_event() e;
update public.workers set is_listed = false where id = pg_temp.wid('Two');
insert into t_results select 'audit: hidden', e ->> 'kind' = 'worker_hidden' from pg_temp.last_event() e;
update public.workers set is_listed = true where id = pg_temp.wid('Two');
insert into t_results select 'audit: listed', e ->> 'kind' = 'worker_listed' from pg_temp.last_event() e;
update public.workers set bio = 'New text' where id = pg_temp.wid('Two');
insert into t_results select 'audit: other edit', e ->> 'kind' = 'worker_updated' from pg_temp.last_event() e;
insert into public.worker_contacts (worker_id, phone_e164) values (pg_temp.wid('Two'), '+251900000015');
insert into t_results select 'audit: phone added', e ->> 'kind' = 'worker_phone_added' from pg_temp.last_event() e;
update public.worker_contacts set phone_e164 = '+251900000016' where worker_id = pg_temp.wid('Two');
insert into t_results select 'audit: phone changed', e ->> 'kind' = 'worker_phone_changed' from pg_temp.last_event() e;
update public.worker_contacts set phone_e164 = '+251900000016' where worker_id = pg_temp.wid('Two');
insert into t_results values ('audit: same phone writes nothing', pg_temp.events('worker_phone_changed', pg_temp.wid('Two')) = 1);
-- Two's number has a buyer and cannot be removed (0015), so remove another one.
insert into public.worker_contacts (worker_id, phone_e164) values (pg_temp.wid('Susp'), '+251900000018');
delete from public.worker_contacts where worker_id = pg_temp.wid('Susp');
insert into t_results select 'audit: phone removed', e ->> 'kind' = 'worker_phone_removed' from pg_temp.last_event() e;

-- Through the form's function: one event to create, one to delete.
create temp table t_new on commit drop as select public.admin_save_worker(null, 'T14 New', 'Tester', 't14-cooks', 'Adama', 'adama', 2,
  '', '{}', '{}', 'flexible', 5000, false, false, '+251900000017') as id;
insert into t_results values
  ('audit: created once, phone not repeated', pg_temp.events('worker_created', (select id from t_new)) = 1
     and pg_temp.events('worker_phone_added', (select id from t_new)) = 0);
select public.admin_delete_worker((select id from t_new));
insert into t_results values
  ('audit: deleted once, phone not repeated', pg_temp.events('worker_deleted', (select id from t_new)) = 1
     and pg_temp.events('worker_phone_removed', (select id from t_new)) = 0),
  ('audit: deleted worker has no name in the log', (select worker_name is null and worker_id is null from public.admin_list_activity('worker', null, null, 1)));

insert into public.categories (slug, name) values ('t14-new', 'T14 New Cat');
insert into t_results select 'audit: category created', e ->> 'kind' = 'category_created' from pg_temp.last_event() e;
update public.categories set sort_order = 9 where slug = 't14-new';
insert into t_results select 'audit: category updated', e ->> 'kind' = 'category_updated' and e -> 'details' -> 'changed' = '["order"]' from pg_temp.last_event() e;
delete from public.categories where slug = 't14-new';
insert into t_results select 'audit: category deleted, name kept', e ->> 'kind' = 'category_deleted' and e -> 'details' ->> 'category' = 'T14 New Cat' from pg_temp.last_event() e;

select public.admin_set_customer_disabled('user_t14D', true, 'A private reason');
insert into t_results select 'audit: customer disabled, reason not copied', e ->> 'kind' = 'customer_disabled' and e ->> 'profile_id' = 'user_t14D'
  and e::text not like '%private reason%' from pg_temp.last_event() e;
select public.admin_set_customer_disabled('user_t14D', false, null);
insert into t_results select 'audit: customer enabled', e ->> 'kind' = 'customer_enabled' from pg_temp.last_event() e;

-- A change that fails leaves no event.
do $$ begin
  update public.workers set bio = 'Rolled back' where id = pg_temp.wid('One');
  raise exception 'stop';
exception when raise_exception then null;
end $$;
insert into t_results values ('audit: rolled back change leaves no event', pg_temp.events('worker_updated', pg_temp.wid('One')) = 0);

-- Super Admin: figures -------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"user_t14S","role":"authenticated"}';
select pg_temp.denied('super: ' || q, q) from t_never;
select pg_temp.denied('super: change role through the API', 'update public.profiles set role = ''customer'' where id = ''user_t14A''');
create temp table t_d on commit drop as select
  public.admin_dashboard('2001-03-01', '2001-03-31', 'day') as d,
  public.admin_dashboard('2001-03-01', '2001-03-31', 'week') as w,
  public.admin_dashboard('2001-01-15', '2001-12-31', 'month') as m,
  public.admin_dashboard('2000-06-01', '2002-06-01', 'year') as y,
  public.admin_dashboard('2001-03-05', '2001-03-05', 'day') as one;
create function pg_temp.at(p jsonb, p_date text, p_key text) returns bigint language sql as $$
  select (s ->> p_key)::bigint from jsonb_array_elements(p -> 'series') s where s ->> 'date' = p_date
$$;
create function pg_temp.total(p jsonb, p_key text) returns bigint language sql as $$
  select sum((s ->> p_key)::bigint)::bigint from jsonb_array_elements(p -> 'series') s
$$;
insert into t_results values
  ('super: all permissions', (select permissions = array['workers','customers','finance','roles','settings'] from public.get_my_admin_access())),
  ('figures: worker counts match the table', (select (d -> 'workers' ->> 'total')::int = (select count(*) from public.workers)
     and (d -> 'workers' ->> 'verified')::int = (select count(*) from public.workers where verification_status = 'verified')
     and (d -> 'workers' ->> 'pending')::int = (select count(*) from public.workers where verification_status = 'pending')
     and (d -> 'workers' ->> 'suspended')::int = (select count(*) from public.workers where verification_status = 'suspended') from t_d)),
  ('figures: workers added, deleted one gone', (select (d -> 'workers' ->> 'current')::int = 2 and (d -> 'workers' ->> 'previous')::int = 1 from t_d)),
  ('figures: customers', (select (d -> 'customers' ->> 'current')::int = 1 and (d -> 'customers' ->> 'previous')::int = 1 from t_d)),
  ('figures: revenue is paid, live, not refunded', (select (d -> 'revenue' ->> 'current')::int = 42000 from t_d)),
  ('figures: revenue before', (select (d -> 'revenue' ->> 'previous')::int = 14000 from t_d)),
  ('figures: total revenue', (select (d -> 'revenue' ->> 'total')::bigint =
     (select sum(amount_santim) from public.payments where status = 'succeeded' and mode = 'live') from t_d)),
  ('figures: purchases, test money left out', (select (d -> 'purchases' ->> 'current')::int = 2 and (d -> 'purchases' ->> 'previous')::int = 1 from t_d)),
  ('days: 31 points, empty days are zero', (select jsonb_array_length(d -> 'series') = 31 and pg_temp.at(d, '2001-03-12', 'revenue') = 0 from t_d)),
  ('days: 23:30 in Addis Ababa is that day', (select pg_temp.at(d, '2001-03-04', 'revenue') = 10000 from t_d)),
  ('days: 00:30 in Addis Ababa is the next day', (select pg_temp.at(d, '2001-03-05', 'revenue') = 20000 and pg_temp.at(d, '2001-03-01', 'workers') = 1 from t_d)),
  ('days: one day alone', (select (one -> 'revenue' ->> 'current')::int = 20000 and (one -> 'revenue' ->> 'previous')::int = 10000 and jsonb_array_length(one -> 'series') = 1 from t_d)),
  ('weeks: start on Monday, first labelled with the range', (select array_agg(s ->> 'date' order by s ->> 'date') =
     array['2001-03-01','2001-03-05','2001-03-12','2001-03-19','2001-03-26'] from t_d, jsonb_array_elements(w -> 'series') s)),
  ('weeks: sums', (select pg_temp.at(w, '2001-03-01', 'revenue') = 10000 and pg_temp.at(w, '2001-03-05', 'revenue') = 20000 and pg_temp.at(w, '2001-03-19', 'revenue') = 12000 from t_d)),
  ('months: 12 points and sums', (select jsonb_array_length(m -> 'series') = 12 and pg_temp.at(m, '2001-03-01', 'revenue') = 42000 and pg_temp.at(m, '2001-02-01', 'revenue') = 14000 from t_d)),
  ('years: 3 points and sums', (select jsonb_array_length(y -> 'series') = 3 and pg_temp.at(y, '2001-01-01', 'revenue') = 56000 from t_d)),
  ('series add up to the figures', (select bool_and(pg_temp.total(x, 'revenue') = (x -> 'revenue' ->> 'current')::bigint
     and pg_temp.total(x, 'purchases') = (x -> 'purchases' ->> 'current')::bigint
     and pg_temp.total(x, 'customers') = (x -> 'customers' ->> 'current')::bigint
     and pg_temp.total(x, 'workers') = (x -> 'workers' ->> 'current')::bigint) from t_d, unnest(array[d, w, m, y, one]) x)),
  ('sales by category, deleted worker unnamed', (select d -> 'sales' = '[{"category":"T14 Cooks","amount":30000},{"category":null,"amount":7000},{"category":"T14 Drivers","amount":5000}]'::jsonb from t_d)),
  ('sales add up to revenue', (select (select sum((s ->> 'amount')::bigint) from jsonb_array_elements(d -> 'sales') s) = (d -> 'revenue' ->> 'current')::bigint from t_d)),
  ('transactions: at most 5', (select jsonb_array_length(d -> 'transactions') = 5 from t_d)),
  ('dashboard holds no phone or email', (select d::text !~ '\+2519|@example' from t_d));

select pg_temp.bad_range('bad range: ' || q, 'select public.admin_dashboard(' || q || ')') from unnest(array[
  '''2001-03-02'', ''2001-03-01'', ''day''', 'null, ''2001-03-01'', ''day''', '''2001-03-01'', ''2001-03-01'', ''hour''',
  '''2001-03-01'', ''2001-03-01'', null', '''2001-01-01'', ''2002-12-31'', ''day''', '''-infinity'', ''2001-03-01'', ''year''']) q;

-- Refund: revenue drops, one finance and one access event -----------------------------------
select public.admin_record_refund((select id from t_p where n = 'driver'), 'Test', null, true);
insert into t_results values
  ('refund: leaves revenue and purchases', (select (x -> 'revenue' ->> 'current')::int = 37000 and (x -> 'purchases' ->> 'current')::int = 1
     from public.admin_dashboard('2001-03-01', '2001-03-31', 'day') x)),
  ('refund: one refund and one access event', pg_temp.events('refund_recorded', pg_temp.wid('Two')) = 1 and pg_temp.events('access_removed', pg_temp.wid('Two')) = 1),
  ('log: newest first, with names and a total', (select count(*) = 5 and bool_and(total_count > 20) and bool_or(actor_name = 'Super S')
     from public.admin_list_activity(null, null, null, 5))),
  ('log: Super Admin sees every area', (select count(distinct area) = 6 from public.admin_list_activity(null, null, null, 100))),
  ('log: pages do not overlap', (select count(distinct id) = 10 from (
     select id from public.admin_list_activity(null, null, null, 5, 0) union all select id from public.admin_list_activity(null, null, null, 5, 5)) x)),
  ('log: date filter', (select count(*) = 0 from public.admin_list_activity(null, '2001-01-01', '2001-12-31'))),
  ('log: unknown area is empty', (select count(*) = 0 from public.admin_list_activity('nope')));

-- Payment provider (service role): system events ----------------------------------------------
reset role;
set local request.jwt.claims = '{"role":"service_role"}';
insert into public.payments (customer_id, worker_id, amount_santim, provider, provider_reference, mode) values
  ('user_t14D', pg_temp.wid('Susp'), 5000, 'zz', 'ref-0014-sys', 'live');
insert into t_results values ('audit: an open payment is not an event', pg_temp.last_event() ->> 'kind' <> 'payment_confirmed');
set local role service_role;
select pg_temp.denied('service role: ' || q, q) from t_never;
select public.record_verified_payment('zz', 'ref-0014-sys', 'tx-0014', 5000, 'ETB', 'live');
select public.record_verified_payment('zz', 'ref-0014-sys', 'tx-0014', 5000, 'ETB', 'live');
insert into t_results select 'audit: payment confirmed by the system', e ->> 'kind' = 'payment_confirmed' and e ->> 'actor_id' is null from pg_temp.last_event() e;
insert into t_results values
  ('audit: replayed payment is one event each', pg_temp.events('payment_confirmed', pg_temp.wid('Susp'), 'user_t14D') = 1
     and pg_temp.events('contact_purchased', pg_temp.wid('Susp'), 'user_t14D') = 1);
select public.sync_clerk_user('created', 'user_t14N', 'n14@example.test', 'New N', 1);
insert into t_results values ('audit: registered once', pg_temp.events('customer_registered', null, 'user_t14N') = 1);
select public.sync_clerk_user('updated', 'user_t14N', 'n14b@example.test', 'New N', 2);
insert into t_results values ('audit: profile sync is not an event', pg_temp.events('customer_registered', null, 'user_t14N') = 1);
select public.sync_clerk_user('deleted', 'user_t14N', null, null, 3);
insert into t_results values ('audit: account deleted', pg_temp.events('customer_deleted', null, 'user_t14N') = 1);
select public.sync_clerk_user('deleted', 'user_t14T', null, null, 3);
insert into t_results values ('audit: tombstone is not a registration', pg_temp.events('customer_registered', null, 'user_t14T') = 0);

reset role;
update public.profiles set role = 'admin' where id = 'user_t14F';
insert into t_results select 'audit: role change, old and new', e ->> 'kind' = 'role_changed' and e ->> 'area' = 'role'
  and e -> 'details' = '{"old_role":"finance_admin","role":"admin"}' from pg_temp.last_event() e;
do $$ begin
  update public.profiles set role = 'owner' where id = 'user_t14F';
  insert into t_results values ('unknown role refused', false);
exception when check_violation then
  insert into t_results values ('unknown role refused', true);
end $$;
insert into t_results select 'log holds no phone, email or person''s name',
  not exists (select 1 from private.audit_events e where to_jsonb(e)::text ~* '\+2519|@example|T14 (One|Two|Gone|Susp)|Customer [CD]|Super S|Admin A');

select check_name, ok from t_results order by ok nulls first, check_name;

rollback;
