-- Admin transactions (spec 0014), run as one transaction that rolls back.
-- Paste into the SQL editor (or execute_sql): every row must have ok = true.

begin;

create temp table t_results (n serial, check_name text, ok boolean) on commit drop;
grant insert, select on t_results to anon, authenticated, service_role;
grant usage on sequence t_results_n_seq to anon, authenticated, service_role;

-- Fixtures (as the table owner) ---------------------------------------------
-- Dated in 2001, so the period figures hold these payments only.
insert into public.profiles (id, full_name, role, email) values
  ('user_t18S', 'Super S', 'super_admin', 's18@example.test'),
  ('user_t18A', 'Admin A', 'admin', 'a18@example.test'),
  ('user_t18F', 'Finance F', 'finance_admin', 'f18@example.test'),
  ('user_t18C', 'T18 Chaltu', 'customer', 't18c@example.test'),
  ('user_t18D', 'T18 Dawit 50%_off', 'customer', 't18d@example.test');
insert into public.categories (slug, name, is_active) values ('t18-cat', 'T18', true);
insert into public.workers (display_name, profession, category_id, location, location_slug, years_experience,
                            unlock_price_santim, is_listed, consent_recorded_at, verification_status)
select 'T18 W' || i, 'Tester', (select id from public.categories where slug = 't18-cat'),
       'Addis Ababa', 'addis-ababa', 4, 5000, true, now(), 'verified'
from generate_series(1, 9) i;
insert into public.worker_contacts (worker_id, phone_e164)
select id, '+25190018000' || right(display_name, 1) from public.workers where display_name like 'T18 W%';
insert into public.payment_providers (code, name, mode, is_enabled) values
  ('zz_live', 'ZZ Live', 'live', true), ('zz_off', 'ZZ Off', 'live', false);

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
  select id from public.workers where display_name = 'T18 W' || p_n
$$;
create function pg_temp.pid(p_ref text) returns uuid language sql security definer as $$
  select id from public.payments where provider_reference = p_ref
$$;
create function pg_temp.pay(p_ref text) returns public.payments language sql security definer as $$
  select * from public.payments where provider_reference = p_ref
$$;
create function pg_temp.bought(p_ref text) returns bigint language sql security definer as $$
  select count(*) from public.contact_purchases cp join public.payments p on p.id = cp.payment_id
  where p.provider_reference = p_ref
$$;
create function pg_temp.events(p_kind text, p_ref text default null) returns bigint language sql security definer as $$
  select count(*) from private.audit_events e
  where e.kind = p_kind and (p_ref is null or e.payment_id = pg_temp.pid(p_ref))
$$;
create function pg_temp.jobs(p_ref text) returns bigint language sql security definer as $$
  select count(*) from private.outbox_jobs j where j.kind = 'payment_check' and j.payload ->> 'payment_id' = pg_temp.pid(p_ref)::text
$$;
create function pg_temp.enqueue() returns integer language sql security definer as $$ select private.enqueue_payment_checks() $$;
create function pg_temp.event(p_event text) returns private.payment_events language sql security definer as $$
  select * from private.payment_events where event_id = p_event
$$;
-- The last character of each reference, in the order returned.
create function pg_temp.refs(p_search text default 'T18-', p_status text default null, p_provider text default null,
  p_from date default null, p_to date default null, p_check text default null, p_sort text default null,
  p_limit integer default 50, p_offset integer default 0)
returns text language sql as $$
  select coalesce(string_agg(right(l.r, 1), '' order by l.o), '') from (
    select provider_reference as r, row_number() over () as o
    from public.admin_list_payments(p_search, p_status, p_limit, p_offset, p_provider, p_from, p_to, p_check, p_sort)
  ) l
$$;

insert into public.payments (customer_id, worker_id, amount_santim, provider, provider_reference, status, mode, created_at, succeeded_at, refunded_at, provider_transaction_id) values
  -- 31 March 23:30 and 1 April 00:30 in Addis Ababa.
  ('user_t18C', pg_temp.wid(1), 5000, 'zz_live', 'T18-A', 'succeeded', 'live', '2001-03-31 23:30+03', '2001-03-31 23:40+03', null, 'TXN18A'),
  ('user_t18C', pg_temp.wid(2), 7000, 'zz_live', 'T18-B', 'succeeded', 'live', '2001-04-01 00:30+03', '2001-04-01 00:31+03', null, null),
  ('user_t18C', pg_temp.wid(3), 9000, 'zz_off', 'T18-C', 'refunded', 'live', '2001-03-10 10:00+03', '2001-03-10 10:01+03', '2001-03-11 10:00+03', null),
  ('user_t18D', pg_temp.wid(1), 5000, 'zz_live', 'T18-D', 'failed', 'live', '2001-03-11 10:00+03', null, null, null),
  ('user_t18D', pg_temp.wid(2), 5000, 'zz_live', 'T18-E', 'cancelled', 'live', '2001-03-12 10:00+03', null, null, null),
  ('user_t18D', pg_temp.wid(3), 5000, 'zz_live', 'T18-F', 'succeeded', 'test', '2001-03-13 10:00+03', '2001-03-13 10:00+03', null, null),
  ('user_t18D', pg_temp.wid(4), 5000, 'zz_live', 'T18-G', 'pending', 'live', '2001-03-14 10:00+03', null, null, null),
  ('user_t18C', pg_temp.wid(4), 3000, 'zz_live', 'T18-H', 'succeeded', 'live', '2001-02-20 10:00+03', '2001-02-20 10:00+03', null, null);
insert into public.contact_purchases (customer_id, worker_id, payment_id, price_santim)
select customer_id, worker_id, id, amount_santim from public.payments where provider_reference in ('T18-A', 'T18-B', 'T18-C', 'T18-F');
-- Recent ones, for the live flows.
insert into public.payments (customer_id, worker_id, amount_santim, provider, provider_reference, created_at) values
  ('user_t18C', pg_temp.wid(5), 5000, 'zz_live', 'R18-1', now() - interval '20 minutes'),
  ('user_t18C', pg_temp.wid(6), 5000, 'zz_live', 'R18-2', now() - interval '5 minutes'),
  ('user_t18C', pg_temp.wid(7), 5000, 'zz_live', 'R18-3', now() - interval '8 days'),
  ('user_t18C', pg_temp.wid(8), 5000, 'zz_live', 'R18-4', now() - interval '2 hours');

create temp table t_admin (q text) on commit drop;
insert into t_admin values
  ('select * from public.admin_list_payments()'), ('select * from public.admin_list_payment_providers()'),
  ('select public.admin_payment_analytics(''2001-03-01'', ''2001-03-31'')'),
  ('select * from public.admin_get_payment(gen_random_uuid())'),
  ('select public.admin_payment_history(gen_random_uuid())'), ('select public.admin_export_payments()'),
  ('select public.admin_resolve_payment_issue(gen_random_uuid(), ''x'')'),
  ('select public.admin_request_payment_check(gen_random_uuid())'),
  ('select public.admin_record_refund(gen_random_uuid(), ''x'')');
create temp table t_server (q text) on commit drop;
insert into t_server values
  ('select public.begin_payment_event(''zz_live'', ''x'', ''webhook'')'),
  ('select public.finish_payment_event(''zz_live'', ''x'', ''ignored'')'),
  ('select * from public.get_payment_for_check(gen_random_uuid())'),
  ('select public.record_verified_payment(''zz_live'', ''R18-1'', ''t'', 5000, ''ETB'', ''live'')'),
  ('select public.close_unpaid_payment(''zz_live'', ''R18-1'', ''failed'')');
create temp table t_never (q text) on commit drop;
insert into t_never values
  ('insert into public.payments (amount_santim, provider, provider_reference) values (1, ''zz_live'', ''x'')'),
  ('update public.payments set status = ''succeeded'''), ('delete from public.payments'), ('truncate public.payments cascade'),
  ('insert into public.contact_purchases (customer_id, worker_id, payment_id, price_santim) select customer_id, worker_id, id, 1 from public.payments'),
  ('update public.contact_purchases set revoked_at = null'), ('delete from public.contact_purchases'),
  ('update public.refunds set amount_santim = 1'), ('delete from public.refunds'),
  ('select * from private.payment_events'), ('select * from private.payment_issue_resolutions'),
  ('select * from private.find_payments(null, null, null, null, null, null)'), ('select private.enqueue_payment_checks()');
grant select on t_admin, t_server, t_never to anon, authenticated, service_role;

-- Who may call what -------------------------------------------------------------
set local role anon;
select pg_temp.as_user(null);
insert into t_results (check_name, ok) select 'signed out: ' || q, pg_temp.code(q) = '42501' from t_admin union all
  select 'signed out: ' || q, pg_temp.code(q) = '42501' from t_server union all select 'signed out: ' || q, pg_temp.code(q) = '42501' from t_never;
set local role authenticated;
select pg_temp.as_user('user_t18D');
insert into t_results (check_name, ok) select 'customer: ' || q, pg_temp.code(q) = '42501' from t_admin union all
  select 'customer: ' || q, pg_temp.code(q) = '42501' from t_server union all select 'customer: ' || q, pg_temp.code(q) = '42501' from t_never;
insert into t_results (check_name, ok) values
  ('customer: sees no payment of someone else', not exists (select 1 from public.payments where customer_id <> 'user_t18D'));
select pg_temp.as_user('user_t18A');
insert into t_results (check_name, ok) select 'admin: ' || q, pg_temp.code(q) = '42501' from t_admin union all
  select 'admin: ' || q, pg_temp.code(q) = '42501' from t_server union all select 'admin: ' || q, pg_temp.code(q) = '42501' from t_never;
select pg_temp.as_user('user_t18S');
insert into t_results (check_name, ok) select 'super admin: ' || q, pg_temp.code(q) in ('ok', 'P0002') from t_admin;
insert into t_results (check_name, ok) select 'super admin: ' || q, pg_temp.code(q) = '42501' from t_server union all
  select 'super admin: ' || q, pg_temp.code(q) = '42501' from t_never;
select pg_temp.as_user('user_t18F');
insert into t_results (check_name, ok) select 'finance admin: ' || q, pg_temp.code(q) in ('ok', 'P0002') from t_admin;
insert into t_results (check_name, ok) select 'finance admin: ' || q, pg_temp.code(q) = '42501' from t_never;
set local role service_role;
select pg_temp.as_user(null);
insert into t_results (check_name, ok) select 'service role: ' || q, pg_temp.code(q) = '42501' from t_never;

-- Figures ------------------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user('user_t18F');
create temp table t_fig as select public.admin_payment_analytics('2001-03-01', '2001-03-31', 'day') as j;
insert into t_results (check_name, ok)
select v.n, v.ok from t_fig f, lateral (values
  ('figures: revenue is paid, live and kept, by Ethiopian day', f.j -> 'revenue' ->> 'current' = '5000'),
  ('figures: revenue of the period before', f.j -> 'revenue' ->> 'previous' = '3000'),
  ('figures: test payments are not counted', f.j -> 'counts' ->> 'transactions' = '5'),
  ('figures: previous transactions', f.j -> 'counts' ->> 'previous_transactions' = '1'),
  ('figures: successful includes refunded', f.j -> 'counts' ->> 'successful' = '2'),
  ('figures: refunded', f.j -> 'counts' ->> 'refunded' = '1'),
  ('figures: failed', f.j -> 'counts' ->> 'failed' = '1'),
  ('figures: cancelled', f.j -> 'counts' ->> 'cancelled' = '1'),
  ('figures: pending', f.j -> 'counts' ->> 'pending' = '1'),
  ('figures: one point a day', jsonb_array_length(f.j -> 'series') = 31),
  ('figures: the last day holds the late payment', f.j -> 'series' -> 30 = '{"date":"2001-03-31","revenue":5000,"transactions":1,"successful":1,"failed":0,"cancelled":0}'::jsonb),
  ('figures: series adds up', (select sum((s ->> 'revenue')::int) = 5000 and sum((s ->> 'transactions')::int) = 5 from jsonb_array_elements(f.j -> 'series') s)),
  ('figures: providers', (select jsonb_agg(p -> 'code') from jsonb_array_elements(f.j -> 'providers') p) @> '["zz_live","zz_off"]'),
  ('figures: provider revenue adds up', (select sum((p ->> 'revenue')::int) = 5000 and sum((p ->> 'successful')::int) = 2 from jsonb_array_elements(f.j -> 'providers') p))
) v(n, ok);
insert into t_results (check_name, ok) values
  ('figures: empty period', (select j -> 'counts' ->> 'transactions' = '0' and j -> 'revenue' ->> 'current' = '0'
     from (select public.admin_payment_analytics('2000-06-01', '2000-06-30', 'week') j) x)),
  ('figures: a provider that is off and unused is left out', not (select j -> 'providers' from
     (select public.admin_payment_analytics('2000-06-01', '2000-06-30') j) x) @> '[{"code":"zz_off"}]'),
  ('figures: refuses a bad range', pg_temp.code('select public.admin_payment_analytics(''2001-03-02'', ''2001-03-01'')') = '22023'),
  ('figures: refuses a bad step', pg_temp.code('select public.admin_payment_analytics(''2001-03-01'', ''2001-03-02'', ''hour'')') = '22023'),
  ('figures: refuses too many points', pg_temp.code('select public.admin_payment_analytics(''2001-01-01'', ''2003-03-02'', ''day'')') = '22023'),
  ('attention: paid without a purchase', pg_temp.refs(p_check => 'no_access') = 'H');

-- List -----------------------------------------------------------------------------
insert into t_results (check_name, ok) values
  ('list: newest first', pg_temp.refs() = 'BAGFEDCH'),
  ('list: oldest', pg_temp.refs(p_sort => 'oldest') = 'HCDEFGAB'),
  ('list: highest amount', left(pg_temp.refs(p_sort => 'amount_high'), 2) = 'CB'),
  ('list: lowest amount', left(pg_temp.refs(p_sort => 'amount_low'), 1) = 'H'),
  ('list: unknown sort is newest', pg_temp.refs(p_sort => 'x; drop') = 'BAGFEDCH'),
  ('list: status', pg_temp.refs(p_status => 'failed') = 'D'),
  ('list: provider', pg_temp.refs(p_provider => 'zz_off') = 'C'),
  ('list: from, Ethiopian day', pg_temp.refs(p_from => '2001-04-01') = 'B'),
  ('list: to, Ethiopian day', pg_temp.refs(p_from => '2001-03-14', p_to => '2001-03-31') = 'AG'),
  ('list: page 2', pg_temp.refs(p_limit => 3, p_offset => 3) = 'FED'),
  ('list: total stays on page 2', (select max(total_count) = 8 from public.admin_list_payments('T18-', null, 3, 3))),
  ('list: search by provider reference', pg_temp.refs('txn18a') = 'A'),
  ('list: search by customer', pg_temp.refs('T18 Chal', p_to => '2001-12-31') = 'BACH'),
  ('list: search by email', pg_temp.refs('t18d@') = 'GFED'),
  ('list: search by worker', pg_temp.refs('T18 W1') = 'AD'),
  ('list: % and _ are plain text', pg_temp.refs('50%_') = 'GFED' and pg_temp.refs('%8-') = '' and pg_temp.refs('T18_A') = ''),
  ('list: stuck', pg_temp.refs(p_check => 'stuck') = 'G'),
  ('list: provider name', (select provider_name = 'ZZ Live' and currency = 'ETB' from public.admin_list_payments('T18-A'))),
  ('list: the call of the live site still works', (select count(*) = 8 from public.admin_list_payments(p_search => 'T18-', p_status => null, p_limit => 20, p_offset => 0))),
  ('providers: all configured ones', (select count(*) = 2 from public.admin_list_payment_providers() where code like 'zz_%'));

-- Export ---------------------------------------------------------------------------
create temp table t_exp as select public.admin_export_payments('T18-') as j;
insert into t_results (check_name, ok) values
  ('export: every match', (select jsonb_array_length(j) = 8 from t_exp)),
  ('export: no email, phone or ids', (select j::text !~ '(example\.test|\+251|user_t18)' from t_exp)),
  ('export: logged once', pg_temp.events('payments_exported') >= 1);
select public.admin_export_payments('T18-A') from generate_series(1, 7);
-- One call in the access checks, one above and seven here leave one.
insert into t_results (check_name, ok) values
  ('export: tenth works', pg_temp.code('select public.admin_export_payments(''T18-A'')') = 'ok'),
  ('export: eleventh is refused', pg_temp.code('select public.admin_export_payments(''T18-A'')') = 'PT429');

-- Webhook events and recording money --------------------------------------------------
set local role service_role;
select pg_temp.as_user(null);
insert into t_results (check_name, ok) values
  ('event: unknown provider is refused', pg_temp.code('select public.begin_payment_event(''nope'', ''e'', ''webhook'')') = '22023'),
  ('event: new', public.begin_payment_event('zz_live', 'e18-1', 'webhook', 'charge', 'R18-1') = 'new'),
  ('event: stopped halfway is retried', public.begin_payment_event('zz_live', 'e18-1', 'webhook', 'charge', 'R18-1') = 'retry'),
  ('event: linked to its payment', (pg_temp.event('e18-1')).payment_id = pg_temp.pid('R18-1')),
  ('event: the check reads the payment', (select provider_reference = 'R18-1' and status = 'pending' from public.get_payment_for_check(pg_temp.pid('R18-1'))));
select public.finish_payment_event('zz_live', 'e18-1', 'error', 'provider_down');
insert into t_results (check_name, ok) values
  ('event: an error can be tried again', public.begin_payment_event('zz_live', 'e18-1', 'webhook', 'charge', 'R18-1') = 'retry'),
  ('payment: success is recorded', public.record_verified_payment('zz_live', 'R18-1', 'tx1', 5000, 'ETB', 'live') = 'recorded');
select public.finish_payment_event('zz_live', 'e18-1', 'recorded');
insert into t_results (check_name, ok) values
  ('event: finished is a duplicate', public.begin_payment_event('zz_live', 'e18-1', 'webhook', 'charge', 'R18-1') = 'duplicate'),
  ('event: deliveries are counted', (pg_temp.event('e18-1')).deliveries = 4),
  ('payment: the same success again changes nothing', public.record_verified_payment('zz_live', 'R18-1', 'tx1', 5000, 'ETB', 'live') = 'already_recorded'),
  ('payment: one purchase', pg_temp.bought('R18-1') = 1),
  ('payment: failure closes it', public.close_unpaid_payment('zz_live', 'R18-2', 'failed')),
  ('payment: failure gives no access', pg_temp.bought('R18-2') = 0),
  ('payment: unknown reference writes nothing', public.record_verified_payment('zz_live', 'R18-none', 'tx9', 5000, 'ETB', 'live') = 'unknown_reference'),
  ('event: unknown reference is kept without a payment', public.begin_payment_event('zz_live', 'e18-2', 'webhook', 'charge', 'R18-none') = 'new' and (pg_temp.event('e18-2')).payment_id is null),
  ('payment: wrong amount needs review', public.record_verified_payment('zz_live', 'R18-4', 'tx4', 4000, 'ETB', 'live') = 'needs_review'),
  ('payment: wrong amount gives no access', pg_temp.bought('R18-4') = 0 and (pg_temp.pay('R18-4')).status = 'failed'),
  ('payment: wrong currency gives no access', public.record_verified_payment('zz_live', 'R18-4', 'tx4', 5000, 'USD', 'live') = 'needs_review' and pg_temp.bought('R18-4') = 0),
  ('payment: test money gives no access', public.record_verified_payment('zz_live', 'R18-4', 'tx4', 5000, 'ETB', 'test') = 'needs_review' and pg_temp.bought('R18-4') = 0),
  ('payment: late success after failure gives access', public.record_verified_payment('zz_live', 'R18-2', 'tx2', 5000, 'ETB', 'live') = 'recorded' and pg_temp.bought('R18-2') = 1),
  ('audit: failed, then confirmed', pg_temp.events('payment_failed', 'R18-2') = 1 and pg_temp.events('payment_confirmed', 'R18-2') = 1),
  ('audit: repeated webhook adds nothing', pg_temp.events('payment_confirmed', 'R18-1') = 1);

-- A paid contact cannot be paid for again; if it is anyway, it is flagged.
set local role authenticated;
select pg_temp.as_user('user_t18C');
insert into t_results (check_name, ok) values
  ('repeat: refused before payment', (select status = 'already_unlocked' from public.create_contact_payment(pg_temp.wid(5), 'zz_live', 5000))),
  ('customer: a payment with an issue is under review', (select needs_review from public.get_my_purchase(pg_temp.pid('R18-4'))));
reset role;
insert into public.payments (customer_id, worker_id, amount_santim, provider, provider_reference) values
  ('user_t18C', pg_temp.wid(5), 5000, 'zz_live', 'R18-5');
insert into t_results (check_name, ok) values
  ('repeat: flagged if it was paid anyway', public.record_verified_payment('zz_live', 'R18-5', 'tx5', 5000, 'ETB', 'live') = 'needs_review'
    and (pg_temp.pay('R18-5')).issue = 'duplicate_payment' and pg_temp.bought('R18-5') = 0);

-- Settling an issue ------------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user('user_t18F');
insert into t_results (check_name, ok) values
  ('issue: listed', pg_temp.refs('R18-', p_check => 'needs_review') = '54'),
  ('issue: needs a note', pg_temp.code('select public.admin_resolve_payment_issue(pg_temp.pid(''R18-4''), ''  '')') = '23514'),
  ('issue: none on a normal payment', pg_temp.code('select public.admin_resolve_payment_issue(pg_temp.pid(''R18-1''), ''x'')') = 'DW019'),
  ('issue: settled', pg_temp.code('select public.admin_resolve_payment_issue(pg_temp.pid(''R18-4''), ''Money returned by bank'')') = 'ok'),
  ('issue: only once', pg_temp.code('select public.admin_resolve_payment_issue(pg_temp.pid(''R18-4''), ''x'')') = 'DW019'),
  ('issue: no longer listed', pg_temp.refs('R18-', p_check => 'needs_review') = '5'),
  ('issue: gives no access', pg_temp.bought('R18-4') = 0 and (pg_temp.pay('R18-4')).status = 'failed');
insert into t_results (check_name, ok) values
  ('issue: detail shows the note and who', (select issue_note = 'Money returned by bank' and issue_resolved_by_name = 'Finance F' from public.admin_get_payment(pg_temp.pid('R18-4')))),
  ('issue: audited without the note', pg_temp.events('payment_issue_resolved', 'R18-4') = 1 and public.admin_payment_history(pg_temp.pid('R18-4'))::text not like '%bank%'),
  ('history: events of the payment', (select jsonb_array_length(j -> 'events') = 1 and j -> 'events' -> 0 ->> 'deliveries' = '4'
     from (select public.admin_payment_history(pg_temp.pid('R18-1')) j) x)),
  ('history: changes in order', (select j -> 'changes' -> 0 ->> 'kind' = 'payment_failed' from (select public.admin_payment_history(pg_temp.pid('R18-2')) j) x)),
  ('dashboard: settled issues are not counted', (select (public.admin_dashboard(current_date, current_date) ->> 'needs_review')::int
     = (public.admin_payment_analytics(current_date, current_date) -> 'attention' ->> 'needs_review')::int));
select pg_temp.as_user('user_t18C');
insert into t_results (check_name, ok) values
  ('customer: a settled payment is no longer under review', (select not needs_review and status = 'failed' from public.get_my_purchase(pg_temp.pid('R18-4')))),
  ('customer: can buy again after it failed', (select status = 'created' from public.create_contact_payment(pg_temp.wid(8), 'zz_live', 5000)));
reset role;
insert into t_results (check_name, ok) values
  ('issue: a new problem opens it again', public.record_verified_payment('zz_live', 'R18-4', 'tx4', 1000, 'ETB', 'live') = 'needs_review'
    and (pg_temp.pay('R18-4')).issue_resolved_at is null);

-- Refunds --------------------------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user('user_t18F');
insert into t_results (check_name, ok) values
  ('refund: not for a failed payment', pg_temp.code('select public.admin_record_refund(pg_temp.pid(''T18-D''), ''x'')') = 'DW005'),
  ('refund: not for a pending payment', pg_temp.code('select public.admin_record_refund(pg_temp.pid(''T18-G''), ''x'')') = 'DW005'),
  ('refund: keeps access by default', pg_temp.code('select public.admin_record_refund(pg_temp.pid(''R18-1''), ''x'')') = 'ok'),
  ('refund: only once', pg_temp.code('select public.admin_record_refund(pg_temp.pid(''R18-1''), ''x'')') = 'DW005');
insert into t_results (check_name, ok) values
  ('refund: full amount', (select refund_amount_santim = 5000 and purchase_revoked_at is null from public.admin_get_payment(pg_temp.pid('R18-1'))));
insert into t_results (check_name, ok) values
  ('refund: removes access when chosen', pg_temp.code('select public.admin_record_refund(pg_temp.pid(''T18-A''), ''x'', null, true)') = 'ok');
insert into t_results (check_name, ok) values
  ('refund: access is gone', (select purchase_revoked_at is not null from public.admin_get_payment(pg_temp.pid('T18-A')))),
  ('refund: audited once', pg_temp.events('refund_recorded', 'T18-A') = 1),
  ('refund: revenue falls', (public.admin_payment_analytics('2001-03-01', '2001-03-31') -> 'revenue' ->> 'current') = '0');
select pg_temp.as_user('user_t18C');
insert into t_results (check_name, ok) values
  ('refund: kept access still reads the number', (select status = 'unlocked' from public.get_worker_contact(pg_temp.wid(5)))),
  ('refund: removed access does not', (select status <> 'unlocked' and phone_e164 is null from public.get_worker_contact(pg_temp.wid(1))));

-- Records cannot be rewritten, even by the owner ---------------------------------------------
reset role;
insert into t_results (check_name, ok)
select 'guard: ' || q, pg_temp.code(q) = 'DW018' from (values
  ('update public.payments set amount_santim = 1 where provider_reference = ''T18-B'''),
  ('update public.payments set provider = ''zz_off'' where provider_reference = ''T18-B'''),
  ('update public.payments set provider_reference = ''x'' where provider_reference = ''T18-B'''),
  ('update public.payments set mode = ''test'' where provider_reference = ''T18-B'''),
  ('update public.payments set created_at = now() where provider_reference = ''T18-B'''),
  ('update public.payments set customer_id = ''user_t18D'' where provider_reference = ''T18-B'''),
  ('update public.payments set status = ''pending'' where provider_reference = ''T18-B'''),
  ('update public.payments set status = ''failed'' where provider_reference = ''T18-B'''),
  ('update public.payments set status = ''refunded'' where provider_reference = ''T18-G'''),
  ('update public.payments set status = ''succeeded'' where provider_reference = ''T18-A'''),
  ('delete from public.payments where provider_reference = ''T18-D'''),
  ('update public.contact_purchases set price_santim = 1 where payment_id = pg_temp.pid(''T18-B'')'),
  ('update public.contact_purchases set revoked_at = null where payment_id = pg_temp.pid(''T18-A'')'),
  ('update public.refunds set reason = ''y'' where payment_id = pg_temp.pid(''T18-A'')'),
  ('delete from public.refunds where payment_id = pg_temp.pid(''T18-A'')')
) v(q);
update public.workers set unlock_price_santim = 9900 where display_name = 'T18 W2';
insert into t_results (check_name, ok) values
  ('guard: a new price leaves the old amount', (pg_temp.pay('T18-B')).amount_santim = 7000),
  ('guard: deleting an admin keeps the refund', pg_temp.code('delete from public.profiles where id = ''user_t18F''') = 'ok');
insert into t_results (check_name, ok) values
  ('guard: only the admin link is cleared', (select recorded_by is null from public.refunds where payment_id = pg_temp.pid('T18-A')));

-- Reconciliation -------------------------------------------------------------------------------
insert into public.payments (customer_id, worker_id, amount_santim, provider, provider_reference, created_at) values
  ('user_t18D', pg_temp.wid(5), 5000, 'zz_live', 'Q18-1', now() - interval '11 minutes'),
  ('user_t18D', pg_temp.wid(6), 5000, 'zz_live', 'Q18-2', now() - interval '9 minutes'),
  ('user_t18D', pg_temp.wid(7), 5000, 'gone', 'Q18-3', now() - interval '1 hour');
select pg_temp.enqueue();
insert into t_results (check_name, ok) values
  ('checks: queued after 10 minutes', pg_temp.jobs('Q18-1') = 1),
  ('checks: not before', pg_temp.jobs('Q18-2') = 0),
  ('checks: not after 7 days', pg_temp.jobs('R18-3') = 0),
  ('checks: not for a provider we do not have', pg_temp.jobs('Q18-3') = 0),
  ('checks: not twice in an hour', pg_temp.enqueue() = 0 and pg_temp.jobs('Q18-1') = 1),
  ('checks: only pending payments', pg_temp.jobs('R18-1') = 0);
update private.outbox_jobs set status = 'failed', attempts = 8 where payload ->> 'payment_id' = pg_temp.pid('Q18-1')::text;
set local role authenticated;
select pg_temp.as_user('user_t18S');
insert into t_results (check_name, ok) values
  ('checks: a failed one is shown', exists (select 1 from public.admin_list_failed_jobs() where subject = pg_temp.pid('Q18-1')::text)),
  ('checks: an admin can ask again', pg_temp.code('select public.admin_request_payment_check(pg_temp.pid(''Q18-1''))') = 'ok');
insert into t_results (check_name, ok) values
  ('checks: it is waiting again', not exists (select 1 from public.admin_list_failed_jobs() where subject = pg_temp.pid('Q18-1')::text) and pg_temp.jobs('Q18-1') = 1),
  ('checks: audited', pg_temp.events('payment_check_requested', 'Q18-1') = 1),
  ('checks: not for a paid payment', pg_temp.code('select public.admin_request_payment_check(pg_temp.pid(''T18-B''))') = 'DW020'),
  ('checks: not for an unknown provider', pg_temp.code('select public.admin_request_payment_check(pg_temp.pid(''Q18-3''))') = 'DW020');
reset role;
update private.outbox_jobs set status = 'failed' where payload ->> 'payment_id' = pg_temp.pid('Q18-1')::text;
set local role authenticated;
select pg_temp.as_user('user_t18A');
insert into t_results (check_name, ok) values
  ('checks: the Admin role does not see them', not exists (select 1 from public.admin_list_failed_jobs() where kind = 'payment_check'));

-- Providers -------------------------------------------------------------------------------------
reset role;
update public.payment_providers set is_enabled = true where code = 'zz_off';
update public.payment_providers set name = 'ZZ Off 2' where code = 'zz_off';
insert into t_results (check_name, ok) values
  ('providers: switching one on is audited, a new name is not',
   (select count(*) = 1 from private.audit_events where kind = 'payment_provider_changed' and details @> '{"provider":"zz_off","enabled":true}'));

select check_name, ok from t_results order by ok nulls first, n;

rollback;
