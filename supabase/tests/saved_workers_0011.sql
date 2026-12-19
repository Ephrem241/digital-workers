-- Access rules for saved workers and the dashboard functions (spec 0007),
-- run as one transaction that rolls back. Paste into the SQL editor (or
-- execute_sql) and read the result rows: every row must have ok = true.
--
-- It impersonates callers the way Supabase does for a verified Clerk token:
-- role anon or authenticated, plus request.jwt.claims carrying the Clerk id.

begin;

create temp table t_results (check_name text, ok boolean) on commit drop;
grant insert, select on t_results to anon, authenticated;

-- Fixtures (as the table owner) ---------------------------------------------
insert into public.profiles (id, full_name, role, email) values
  ('user_t11A', 'Customer A', 'customer', 'a11@example.test'),
  ('user_t11B', 'Customer B', 'customer', 'b11@example.test');

create temp table t_ids as
  select (select id from public.workers where is_listed and verification_status = 'verified' order by created_at limit 1) as w1,
         (select id from public.workers where is_listed and verification_status = 'verified' order by created_at offset 1 limit 1) as w2,
         null::uuid as hidden_w,
         null::uuid as pay_a;
grant select on t_ids to anon, authenticated;

-- 200 listed fixture workers, all saved by B (to test the limit), plus one
-- hidden worker.
insert into public.workers (display_name, profession, category_id, location, location_slug,
                            unlock_price_santim, is_listed, consent_recorded_at, verification_status)
select 'Fixture ' || g, 'Tester', (select id from public.categories limit 1), 'Addis Ababa',
       'addis-ababa', 5000, true, now(), 'verified'
from generate_series(1, 201) g;
update t_ids set hidden_w = (select id from public.workers where display_name = 'Fixture 201');
update public.workers set is_listed = false where id = (select hidden_w from t_ids);
insert into public.saved_workers (customer_id, worker_id)
select 'user_t11B', id from public.workers where display_name like 'Fixture %' and is_listed;

-- A paid for w1 (one succeeded payment of ETB 50) and has a failed one.
with pay as (
  insert into public.payments (customer_id, worker_id, amount_santim, provider, provider_reference, status, succeeded_at)
  select 'user_t11A', w1, 5000, 'test', 'ref-0011-a', 'succeeded', now() from t_ids
  returning id, worker_id
), cp as (
  insert into public.contact_purchases (customer_id, worker_id, payment_id, price_santim)
  select 'user_t11A', worker_id, id, 5000 from pay
  returning payment_id
)
update t_ids set pay_a = (select payment_id from cp);
insert into public.payments (customer_id, worker_id, amount_santim, provider, provider_reference, status)
select 'user_t11A', w2, 7000, 'test', 'ref-0011-a-failed', 'failed' from t_ids;

-- Signed out ------------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  perform 1 from public.saved_workers;
  insert into t_results values ('anon: saved_workers denied', false);
exception when insufficient_privilege then
  insert into t_results values ('anon: saved_workers denied', true);
end $$;
do $$ begin
  perform public.save_worker((select w1 from t_ids));
  insert into t_results values ('anon: save_worker denied', false);
exception when insufficient_privilege then
  insert into t_results values ('anon: save_worker denied', true);
end $$;
do $$ begin
  perform public.get_my_dashboard_summary();
  insert into t_results values ('anon: summary denied', false);
exception when insufficient_privilege then
  insert into t_results values ('anon: summary denied', true);
end $$;

-- Customer A --------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"user_t11A","role":"authenticated"}';
-- Writes go in their own statements: a stable function reads the snapshot
-- taken when its statement began, so it cannot see a write in that statement.
insert into t_results values ('A: save w1', public.save_worker((select w1 from t_ids)));
insert into t_results values ('A: save w1 again', public.save_worker((select w1 from t_ids)));
insert into t_results values
  ('A: saving twice keeps one row', (select count(*) from public.saved_workers) = 1),
  ('A: is_worker_saved w1', public.is_worker_saved((select w1 from t_ids))),
  ('A: is_worker_saved w2 false', not public.is_worker_saved((select w2 from t_ids))),
  ('A: sees none of B''s rows', (select count(*) from public.saved_workers where customer_id = 'user_t11B') = 0),
  ('A: list_my_saved_workers has w1',
     (select count(*) = 1 and bool_and(worker_id = (select w1 from t_ids)) from public.list_my_saved_workers(20, 0))),
  ('A: summary counts',
     (select contacts_count = 1 and saved_count = 1 and succeeded_payments_count = 1 and total_spent_santim = 5000
      from public.get_my_dashboard_summary())),
  ('A: get_my_purchase own payment has contact',
     (select has_contact from public.get_my_purchase((select pay_a from t_ids)))),
  ('A: list_my_contacts returns photo and verification columns',
     (select count(*) = 1 from public.list_my_contacts(3, 0) where verification_status is not null)),
  ('A: list_my_purchases has both payments', (select count(*) = 2 from public.list_my_purchases(5, 0)));

do $$ begin
  insert into public.saved_workers (customer_id, worker_id) values ('user_t11A', (select w2 from t_ids));
  insert into t_results values ('A: direct insert denied', false);
exception when insufficient_privilege then
  insert into t_results values ('A: direct insert denied', true);
end $$;
do $$ begin
  delete from public.saved_workers where customer_id = 'user_t11B';
  insert into t_results values ('A: direct delete denied', false);
exception when insufficient_privilege then
  insert into t_results values ('A: direct delete denied', true);
end $$;
do $$ begin
  perform public.save_worker((select hidden_w from t_ids));
  insert into t_results values ('A: saving a hidden worker fails', false);
exception when sqlstate 'P0002' then
  insert into t_results values ('A: saving a hidden worker fails', true);
end $$;

insert into t_results values ('A: unsave w1', public.unsave_worker((select w1 from t_ids)));
insert into t_results values ('A: unsave w1 again removes nothing', not public.unsave_worker((select w1 from t_ids)));
insert into t_results values
  ('A: summary saved back to 0', (select saved_count = 0 from public.get_my_dashboard_summary()));

-- Customer B: someone else's purchase, the limit, hidden workers ----------------
set local request.jwt.claims = '{"sub":"user_t11B","role":"authenticated"}';
insert into t_results values
  ('B: cannot read A''s purchase', (select count(*) = 0 from public.get_my_purchase((select pay_a from t_ids)))),
  ('B: no contacts, no purchases',
     (select contacts_count = 0 and succeeded_payments_count = 0 and total_spent_santim = 0
      from public.get_my_dashboard_summary())),
  ('B: 200 saved counted', (select saved_count = 200 from public.get_my_dashboard_summary()));

do $$ begin
  perform public.save_worker((select w1 from t_ids));
  insert into t_results values ('B: 201st save fails (list full)', false);
exception when sqlstate 'PT400' then
  insert into t_results values ('B: 201st save fails (list full)', true);
end $$;

reset role;
update public.workers set is_listed = false
  where id = (select id from public.workers where display_name = 'Fixture 1');
set local role authenticated;
set local request.jwt.claims = '{"sub":"user_t11B","role":"authenticated"}';
insert into t_results values
  ('B: hidden worker not counted', (select saved_count = 199 from public.get_my_dashboard_summary())),
  ('B: hidden worker not listed',
     (select count(*) = 0 from public.list_my_saved_workers(100, 0) where display_name = 'Fixture 1'));

reset role;
select check_name, ok from t_results order by ok, check_name;

rollback;
