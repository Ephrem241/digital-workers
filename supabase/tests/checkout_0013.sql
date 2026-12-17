-- Checkout and payment rules (spec 0009), run as one transaction that rolls
-- back. Paste into the SQL editor (or execute_sql): every row must have
-- ok = true. The 'zz_' providers exist only inside this transaction.

begin;

create temp table t_results (check_name text, ok boolean) on commit drop;
grant insert, select on t_results to anon, authenticated, service_role;

-- Fixtures (as the table owner) ---------------------------------------------
insert into public.profiles (id, full_name, role, email) values
  ('user_t13A', 'Customer A', 'customer', 'a13@example.test'),
  ('user_t13B', 'Customer B', 'customer', 'b13@example.test'),
  ('user_t13D', 'Disabled D', 'customer', 'd13@example.test'),
  ('user_t13Z', 'Admin Z', 'super_admin', 'z13@example.test');
update public.profiles set disabled_at = now() where id = 'user_t13D';

insert into public.categories (slug, name, is_active) values ('t13-active', 'T13 Active', true);

insert into public.workers (display_name, profession, category_id, location, location_slug, years_experience,
                            unlock_price_santim, is_listed, consent_recorded_at, verification_status)
select v.n, 'Tester', (select id from public.categories where slug = 't13-active'),
       'Addis Ababa', 'addis-ababa', 4, 5000, v.listed, now(), v.s
from (values
  ('T13 Ok', true, 'verified'), ('T13 Amount', true, 'verified'), ('T13 Currency', true, 'verified'),
  ('T13 Mode', true, 'verified'), ('T13 Retry', true, 'verified'), ('T13 Late', true, 'verified'),
  ('T13 Gone', true, 'verified'), ('T13 Reuse', true, 'verified'), ('T13 Lock', true, 'verified'),
  ('T13 Hidden', false, 'verified'), ('T13 Susp', true, 'suspended')
) as v(n, listed, s);

create temp table t_ids on commit drop as
  select substr(display_name, 5) as n, id from public.workers where display_name like 'T13 %';
grant select on t_ids to anon, authenticated, service_role;
create function pg_temp.wid(p text) returns uuid language sql as $$ select id from t_ids where n = p $$;

insert into public.worker_contacts (worker_id, phone_e164) select id, '+251900000013' from t_ids;

-- Read past RLS, for the server steps and the assertions.
create function pg_temp.ref(p_customer text, p_worker text, p_status text default 'pending') returns text
language sql security definer as $$
  select provider_reference from public.payments
  where customer_id = p_customer and worker_id = (select id from t_ids where n = p_worker) and status = p_status
$$;
create function pg_temp.pay_status(p_customer text, p_worker text) returns text
language sql security definer as $$
  select string_agg(status || ':' || coalesce(issue, '-'), ',' order by status, issue) from public.payments
  where customer_id = p_customer and worker_id = (select id from t_ids where n = p_worker)
$$;
create function pg_temp.purchases(p_customer text, p_worker text) returns bigint
language sql security definer as $$
  select count(*) from public.contact_purchases
  where customer_id = p_customer and worker_id = (select id from t_ids where n = p_worker) and revoked_at is null
$$;

-- Any real provider row would change the "no provider" answers below.
update public.payment_providers set is_enabled = false;

-- Signed out -------------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$
declare q text;
begin
  foreach q in array array[
    'select * from public.get_checkout(gen_random_uuid())',
    'select * from public.create_contact_payment(gen_random_uuid(), ''zz_live'', 5000)',
    'select * from public.get_my_purchase(gen_random_uuid())',
    'select public.record_verified_payment(''a'',''b'',''c'',1,''ETB'',''live'')',
    'select public.close_unpaid_payment(''a'',''b'',''failed'')',
    'select * from public.payment_providers',
    'select * from public.payments'
  ] loop
    begin
      execute q;
      insert into t_results values ('anon denied: ' || q, false);
    exception when insufficient_privilege then
      insert into t_results values ('anon denied: ' || q, true);
    end;
  end loop;
end $$;

-- Customer A, before any provider is enabled --------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"user_t13A","role":"authenticated"}';
insert into t_results values
  ('no provider: checkout unavailable, price shown',
    (select status = 'payments_unavailable' and price_santim = 5000 and display_name = 'T13 Ok' and open_payment_id is null
     from public.get_checkout(pg_temp.wid('Ok')))),
  ('no provider: payment cannot be created',
    (select status = 'payments_unavailable' and payment_id is null
     from public.create_contact_payment(pg_temp.wid('Ok'), 'zz_live', 5000))),
  ('hidden worker: not available, no details',
    (select status = 'not_available' and display_name is null from public.get_checkout(pg_temp.wid('Hidden')))),
  ('suspended worker: not available', (select status = 'not_available' from public.get_checkout(pg_temp.wid('Susp')))),
  ('unknown worker: not available', (select status = 'not_available' from public.get_checkout(gen_random_uuid()))),
  ('checkout has no phone column', (select not exists (
    select 1 from public.get_checkout(pg_temp.wid('Ok')) r, jsonb_object_keys(to_jsonb(r)) k where k ~* 'phone')));
insert into t_results values ('no provider: no payment row', (select count(*) = 0 from public.payments));

do $$
declare q text;
begin
  foreach q in array array[
    'insert into public.payments (customer_id, amount_santim, provider, provider_reference, status, succeeded_at) values (''user_t13A'', 1, ''x'', ''x'', ''succeeded'', now())',
    'update public.payments set status = ''succeeded''',
    'delete from public.payments',
    'insert into public.contact_purchases (customer_id, worker_id, payment_id, price_santim) values (''user_t13A'', gen_random_uuid(), gen_random_uuid(), 1)',
    'insert into public.payment_providers (code, name, is_enabled) values (''zz_me'', ''Me'', true)',
    'update public.payment_providers set is_enabled = true',
    'select public.record_verified_payment(''a'',''b'',''c'',1,''ETB'',''live'')',
    'select public.close_unpaid_payment(''a'',''b'',''failed'')',
    'select private.lock_contact_payment(''a'', gen_random_uuid())'
  ] loop
    begin
      execute q;
      insert into t_results values ('customer denied: ' || left(q, 60), false);
    exception when insufficient_privilege then
      insert into t_results values ('customer denied: ' || left(q, 60), true);
    end;
  end loop;
end $$;

-- Enable a live and a test provider; keep one disabled -----------------------------
reset role;
insert into public.payment_providers (code, name, mode, is_enabled) values
  ('zz_live', 'Live', 'live', true), ('zz_test', 'Test', 'test', true), ('zz_off', 'Off', 'live', false);

set local role authenticated;
insert into t_results values
  ('only enabled providers are listed',
    (select array_agg(code order by code) = array['zz_live', 'zz_test'] from public.payment_providers)),
  ('ready once a provider is enabled', (select status = 'ready' from public.get_checkout(pg_temp.wid('Ok')))),
  ('disabled provider refused',
    (select status = 'payments_unavailable' from public.create_contact_payment(pg_temp.wid('Ok'), 'zz_off', 5000))),
  ('changed price refused, new price returned',
    (select status = 'price_changed' and price_santim = 5000 and payment_id is null
     from public.create_contact_payment(pg_temp.wid('Ok'), 'zz_live', 100))),
  ('missing expected price refused',
    (select status = 'price_changed' from public.create_contact_payment(pg_temp.wid('Ok'), 'zz_live', null))),
  ('hidden worker cannot be paid for',
    (select status = 'not_available' from public.create_contact_payment(pg_temp.wid('Hidden'), 'zz_live', 5000)));
insert into t_results values
  ('payment created', (select status = 'created' and payment_id is not null and price_santim = 5000
     from public.create_contact_payment(pg_temp.wid('Ok'), 'zz_live', 5000)));
insert into t_results values
  ('second start returns the open payment',
    (select c.status = 'payment_in_progress' and c.payment_id = (select id from public.payments)
     from public.create_contact_payment(pg_temp.wid('Ok'), 'zz_live', 5000) c));
insert into t_results values
  ('still one payment row', (select count(*) = 1 from public.payments)),
  ('server-made reference', (select bool_and(provider_reference ~ '^DW-[0-9A-F]{20}$' and status = 'pending' and mode = 'live') from public.payments)),
  ('checkout shows the open payment',
    (select status = 'payment_in_progress' and open_payment_id = (select id from public.payments)
     from public.get_checkout(pg_temp.wid('Ok')))),
  ('pending: phone hidden', (select status = 'locked' and phone_e164 is null from public.get_worker_contact(pg_temp.wid('Ok')))),
  ('pending: contacts table empty', (select count(*) = 0 from public.worker_contacts));

-- The worker's price goes up after the payment started.
reset role;
update public.workers set unlock_price_santim = 9000 where id = pg_temp.wid('Ok');
create temp table t_pay on commit drop as
  select id, provider_reference as r from public.payments where customer_id = 'user_t13A';
grant select on t_pay to authenticated, service_role;

-- Success, then the same event again -----------------------------------------------
set local role service_role;
insert into t_results select 'unknown reference writes nothing',
  public.record_verified_payment('zz_live', 'DW-NOPE', 'tx-0', 5000, 'ETB', 'live') = 'unknown_reference';
insert into t_results select 'wrong provider is unknown',
  public.record_verified_payment('zz_test', r, 'tx-0', 5000, 'ETB', 'live') = 'unknown_reference' from t_pay;
insert into t_results select 'success recorded',
  public.record_verified_payment('zz_live', r, 'tx-1', 5000, 'ETB', 'live') = 'recorded' from t_pay;
insert into t_results select 'duplicate event is harmless',
  public.record_verified_payment('zz_live', r, 'tx-1', 5000, 'ETB', 'live') = 'already_recorded' from t_pay;
insert into t_results select 'a late failure cannot undo a success',
  public.close_unpaid_payment('zz_live', r, 'failed') = false from t_pay;
insert into t_results values
  ('one purchase after the duplicate', pg_temp.purchases('user_t13A', 'Ok') = 1),
  ('payment succeeded without issue', pg_temp.pay_status('user_t13A', 'Ok') = 'succeeded:-');

set local role authenticated;
insert into t_results values
  ('paid: phone readable', (select status = 'unlocked' and phone_e164 = '+251900000013' from public.get_worker_contact(pg_temp.wid('Ok')))),
  ('paid: original amount kept', (select amount_santim = 5000 and has_contact and not needs_review and location = 'Addis Ababa'
     from public.get_my_purchase((select id from t_pay)))),
  ('paid: purchase price is the amount paid', (select price_santim = 5000 from public.contact_purchases)),
  ('paid: checkout says unlocked', (select status = 'already_unlocked' from public.get_checkout(pg_temp.wid('Ok')))),
  ('paid: cannot pay again', (select status = 'already_unlocked' from public.create_contact_payment(pg_temp.wid('Ok'), 'zz_live', 9000))),
  ('paid: other phones still hidden', (select count(*) = 1 from public.worker_contacts));

-- Customer B sees nothing of A's ----------------------------------------------------
set local request.jwt.claims = '{"sub":"user_t13B","role":"authenticated"}';
insert into t_results values
  ('B: A''s payment not found', (select count(*) = 0 from public.get_my_purchase((select id from t_pay)))),
  ('B: no payments, purchases or phones', (select (select count(*) from public.payments)
     + (select count(*) from public.contact_purchases) + (select count(*) from public.worker_contacts) = 0)),
  ('B: contact locked', (select status = 'locked' and phone_e164 is null from public.get_worker_contact(pg_temp.wid('Ok')))),
  ('B: checkout shows the new price', (select status = 'ready' and price_santim = 9000 from public.get_checkout(pg_temp.wid('Ok'))));

-- Disabled customer
set local request.jwt.claims = '{"sub":"user_t13D","role":"authenticated"}';
insert into t_results values
  ('disabled: checkout says so', (select status = 'account_disabled' from public.get_checkout(pg_temp.wid('Ok')))),
  ('disabled: cannot pay', (select status = 'account_disabled' from public.create_contact_payment(pg_temp.wid('Ok'), 'zz_live', 9000)));

-- Wrong amount, currency and mode; a reused transaction; failure and cancel ---------
set local request.jwt.claims = '{"sub":"user_t13B","role":"authenticated"}';
insert into t_results
select 'B: created ' || n, (select status = 'created' from public.create_contact_payment(id, 'zz_live', 5000))
from t_ids where n in ('Amount', 'Currency', 'Mode', 'Retry', 'Late', 'Gone', 'Reuse');

reset role;
create temp table t_refs on commit drop as
  select t.n, p.provider_reference as r from public.payments p join t_ids t on t.id = p.worker_id
  where p.customer_id = 'user_t13B';
grant select on t_refs to service_role;

set local role service_role;
insert into t_results select 'low amount needs review',
  public.record_verified_payment('zz_live', r, 'tx-2', 100, 'ETB', 'live') = 'needs_review' from t_refs where n = 'Amount';
insert into t_results select 'wrong currency needs review',
  public.record_verified_payment('zz_live', r, 'tx-3', 5000, 'USD', 'live') = 'needs_review' from t_refs where n = 'Currency';
insert into t_results select 'test money needs review',
  public.record_verified_payment('zz_live', r, 'tx-4', 5000, 'ETB', 'test') = 'needs_review' from t_refs where n = 'Mode';
insert into t_results select 'reused transaction needs review',
  public.record_verified_payment('zz_live', r, 'tx-1', 5000, 'ETB', 'live') = 'needs_review' from t_refs where n = 'Reuse';
insert into t_results select 'failure closes the payment',
  public.close_unpaid_payment('zz_live', r, 'failed') from t_refs where n = 'Retry';
insert into t_results select 'cancel closes the payment',
  public.close_unpaid_payment('zz_live', r, 'cancelled') from t_refs where n = 'Late';
insert into t_results values
  ('amount issue stored', pg_temp.pay_status('user_t13B', 'Amount') = 'failed:amount_mismatch'),
  ('currency issue stored', pg_temp.pay_status('user_t13B', 'Currency') = 'failed:currency_mismatch'),
  ('mode issue stored', pg_temp.pay_status('user_t13B', 'Mode') = 'failed:mode_mismatch'),
  ('reuse issue stored', pg_temp.pay_status('user_t13B', 'Reuse') = 'failed:transaction_reused'),
  ('no access from any of them', pg_temp.purchases('user_t13B', 'Amount') + pg_temp.purchases('user_t13B', 'Currency')
     + pg_temp.purchases('user_t13B', 'Mode') + pg_temp.purchases('user_t13B', 'Reuse') + pg_temp.purchases('user_t13B', 'Retry') = 0);
do $$ begin
  perform public.close_unpaid_payment('zz_live', 'x', 'succeeded');
  insert into t_results values ('close cannot mark as paid', false);
exception when sqlstate '22023' then
  insert into t_results values ('close cannot mark as paid', true);
end $$;

-- Retry after a failure; paying twice through an old link ----------------------------
set local role authenticated;
insert into t_results values
  ('failed: phones still hidden', (select count(*) = 0 from public.worker_contacts)),
  ('needs_review shown to the customer', (select count(*) = 4 and bool_and(d.needs_review and not d.has_contact)
     from public.payments p, public.get_my_purchase(p.id) d where p.issue is not null)),
  ('failed: retry allowed', (select status = 'created' from public.create_contact_payment(pg_temp.wid('Retry'), 'zz_live', 5000))),
  ('cancelled: second checkout allowed', (select status = 'created' from public.create_contact_payment(pg_temp.wid('Late'), 'zz_live', 5000)));

set local role service_role;
insert into t_results select 'late success after a cancel counts',
  public.record_verified_payment('zz_live', r, 'tx-5', 5000, 'ETB', 'live') = 'recorded' from t_refs where n = 'Late';
insert into t_results select 'second payment is flagged',
  public.record_verified_payment('zz_live', pg_temp.ref('user_t13B', 'Late'), 'tx-6', 5000, 'ETB', 'live') = 'needs_review';
insert into t_results select 'retry succeeds',
  public.record_verified_payment('zz_live', pg_temp.ref('user_t13B', 'Retry'), 'tx-7', 5000, 'ETB', 'live') = 'recorded';
insert into t_results values
  ('paid twice: one purchase', pg_temp.purchases('user_t13B', 'Late') = 1),
  ('paid twice: second marked duplicate', pg_temp.pay_status('user_t13B', 'Late') = 'succeeded:duplicate_payment,succeeded:-'),
  ('retry: one purchase', pg_temp.purchases('user_t13B', 'Retry') = 1);

-- Worker deleted while the payment was open -------------------------------------------
reset role;
delete from public.workers where id = pg_temp.wid('Gone');
set local role service_role;
insert into t_results select 'deleted worker is flagged',
  public.record_verified_payment('zz_live', r, 'tx-8', 5000, 'ETB', 'live') = 'needs_review' from t_refs where n = 'Gone';

-- Refund with access removed: the contact can be bought again ---------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"user_t13Z","role":"authenticated"}';
insert into t_results values
  ('admin sees the issues', (select count(*) = 6 from public.payments where issue is not null and customer_id = 'user_t13B'));
insert into t_results select 'admin refund with access removed',
  public.admin_record_refund(id, 'Test', null, true) is not null from t_pay;
set local request.jwt.claims = '{"sub":"user_t13A","role":"authenticated"}';
insert into t_results values
  ('refunded: phone hidden again', (select status = 'locked' from public.get_worker_contact(pg_temp.wid('Ok')))),
  ('refunded: can buy again', (select status = 'created' from public.create_contact_payment(pg_temp.wid('Ok'), 'zz_live', 9000)));
set local role service_role;
insert into t_results select 'refunded: replayed event stays refunded',
  public.record_verified_payment('zz_live', r, 'tx-1', 5000, 'ETB', 'live') = 'already_recorded' from t_pay;

-- Rate limit: 20 attempts an hour, shared with start_contact_unlock ---------------------
set local role authenticated;
do $$ begin
  for i in 1..25 loop perform 1 from public.create_contact_payment(pg_temp.wid('Lock'), 'zz_live', 1); end loop;
end $$;
insert into t_results values
  ('rate limited', (select status = 'rate_limited' from public.create_contact_payment(pg_temp.wid('Lock'), 'zz_live', 5000)));

reset role;
select check_name, ok from t_results order by ok nulls first, check_name;

rollback;
