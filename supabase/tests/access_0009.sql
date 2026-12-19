-- Access rules after spec 0004 (Clerk ids), run as one transaction that
-- rolls back. Paste into the SQL editor (or execute_sql) and read the
-- result rows: every row must have ok = true.
--
-- It impersonates callers the same way Supabase does for a verified token:
-- role anon or authenticated, plus request.jwt.claims carrying the Clerk id.

begin;

create temp table t_results (check_name text, ok boolean) on commit drop;
grant insert, select on t_results to anon, authenticated;

-- Fixtures (as the table owner) ---------------------------------------------
insert into public.profiles (id, full_name, role, email) values
  ('user_testA', 'Customer A', 'customer', 'a@example.test'),
  ('user_testB', 'Customer B', 'customer', 'b@example.test'),
  ('user_testAdmin', 'Admin', 'super_admin', 'admin@example.test'),
  ('user_testGone', '', 'customer', null),
  ('user_testOff', 'Disabled', 'customer', 'off@example.test');
update public.profiles set deleted_at = now() where id = 'user_testGone';
update public.profiles set disabled_at = now(), disabled_by = 'user_testAdmin'
  where id = 'user_testOff';

create temp table t_ids as
  select (select id from public.workers where is_listed and verification_status = 'verified' order by created_at limit 1) as worker_id,
         (select id from public.workers where is_listed and verification_status = 'verified' order by created_at offset 1 limit 1) as other_worker_id;
grant select on t_ids to anon, authenticated;

insert into public.worker_contacts (worker_id, phone_e164)
  select worker_id, '+251911000001' from t_ids
  on conflict (worker_id) do update set phone_e164 = excluded.phone_e164;

with pay as (
  insert into public.payments (customer_id, worker_id, amount_santim, provider, provider_reference, status, succeeded_at)
  select 'user_testA', worker_id, 50000, 'test', 'ref-0009-a', 'succeeded', now() from t_ids
  returning id, worker_id
)
insert into public.contact_purchases (customer_id, worker_id, payment_id, price_santim)
select 'user_testA', worker_id, id, 50000 from pay;

-- Deleted user also bought before deletion (purchases must stay, access none).
with pay as (
  insert into public.payments (customer_id, worker_id, amount_santim, provider, provider_reference, status, succeeded_at)
  select 'user_testGone', worker_id, 50000, 'test', 'ref-0009-gone', 'succeeded', now() from t_ids
  returning id, worker_id
)
insert into public.contact_purchases (customer_id, worker_id, payment_id, price_santim)
select 'user_testGone', worker_id, id, 50000 from pay;

-- Signed out --------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
insert into t_results values
  ('anon: current_user_id is null', public.current_user_id() is null),
  ('anon: is_admin false', not public.is_admin()),
  ('anon: sees listed workers', (select count(*) from public.workers) > 0);
do $$ begin
  perform 1 from public.profiles;
  insert into t_results values ('anon: profiles denied', false);
exception when insufficient_privilege then
  insert into t_results values ('anon: profiles denied', true);
end $$;
do $$ begin
  perform 1 from public.worker_contacts;
  insert into t_results values ('anon: worker_contacts denied', false);
exception when insufficient_privilege then
  insert into t_results values ('anon: worker_contacts denied', true);
end $$;

-- Customer A (bought worker 1) -----------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"user_testA","role":"authenticated"}';
insert into t_results values
  ('A: current_user_id', public.current_user_id() = 'user_testA'),
  ('A: not admin', not public.is_admin()),
  ('A: reads only own profile', (select count(*) from public.profiles) = 1),
  ('A: reads own payment', (select count(*) from public.payments) = 1),
  ('A: reads own purchase', (select count(*) from public.contact_purchases) = 1),
  ('A: phone of bought worker',
     (select phone_e164 from public.get_worker_contact((select worker_id from t_ids))) = '+251911000001'),
  ('A: other worker locked',
     (select status from public.get_worker_contact((select other_worker_id from t_ids))) = 'locked'),
  ('A: worker_contacts row visible only for bought', (select count(*) from public.worker_contacts) = 1),
  ('A: list_my_contacts has 1', (select count(*) from public.list_my_contacts()) = 1),
  ('A: list_my_purchases has 1', (select count(*) from public.list_my_purchases()) = 1),
  ('A: already unlocked',
     (select status from public.start_contact_unlock((select worker_id from t_ids))) = 'already_unlocked'),
  ('A: unlock other -> payments unavailable',
     (select status from public.start_contact_unlock((select other_worker_id from t_ids))) = 'payments_unavailable');
update public.profiles set full_name = 'A renamed' where id = 'user_testA';
update public.profiles set full_name = 'hacked' where id = 'user_testB';
do $$ begin
  update public.profiles set role = 'admin' where id = 'user_testA';
  insert into t_results values ('A: cannot change role', false);
exception when insufficient_privilege then
  insert into t_results values ('A: cannot change role', true);
end $$;
do $$ begin
  perform public.admin_list_customers();
  insert into t_results values ('A: admin function refused', false);
exception when insufficient_privilege then
  insert into t_results values ('A: admin function refused', true);
end $$;
do $$ begin
  perform public.sync_clerk_user('updated', 'user_testA', 'x@y.z', 'X', 1);
  insert into t_results values ('A: sync_clerk_user not callable', false);
exception when insufficient_privilege then
  insert into t_results values ('A: sync_clerk_user not callable', true);
end $$;

-- Customer B (bought nothing) --------------------------------------------------
set local request.jwt.claims = '{"sub":"user_testB","role":"authenticated"}';
insert into t_results values
  ('B: no payments visible', (select count(*) from public.payments) = 0),
  ('B: no purchases visible', (select count(*) from public.contact_purchases) = 0),
  ('B: A''s worker locked by id',
     (select status from public.get_worker_contact((select worker_id from t_ids))) = 'locked'),
  ('B: no worker_contacts rows', (select count(*) from public.worker_contacts) = 0),
  ('B: name untouched by A', (select full_name from public.profiles where id = 'user_testB') = 'Customer B');

-- New Clerk user with no profile yet (webhook late) ----------------------------
set local request.jwt.claims = '{"sub":"user_testNew","role":"authenticated"}';
insert into t_results values
  ('new: unlock works before webhook',
     (select status from public.start_contact_unlock((select worker_id from t_ids))) = 'payments_unavailable');
-- A separate statement, so it sees the row the unlock just created.
insert into t_results values
  ('new: profile created as customer',
     (select role from public.profiles where id = 'user_testNew') = 'customer');

-- Disabled customer -------------------------------------------------------------
set local request.jwt.claims = '{"sub":"user_testOff","role":"authenticated"}';
insert into t_results values
  ('disabled: unlock refused',
     (select status from public.start_contact_unlock((select other_worker_id from t_ids))) = 'account_disabled');

-- Deleted customer (soft deleted, still has a purchase row) --------------------
set local request.jwt.claims = '{"sub":"user_testGone","role":"authenticated"}';
insert into t_results values
  ('deleted: treated as signed out', public.current_user_id() is null),
  ('deleted: no purchases visible', (select count(*) from public.contact_purchases) = 0),
  ('deleted: no worker_contacts', (select count(*) from public.worker_contacts) = 0);

-- Admin -----------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"user_testAdmin","role":"authenticated"}';
insert into t_results values
  ('admin: is_admin', public.is_admin()),
  ('admin: reads all payments', (select count(*) from public.payments) = 2),
  ('admin: lists customers with email',
     (select count(*) from public.admin_list_customers('a@example')) = 1),
  ('admin: deleted shows deleted_at',
     (select deleted_at is not null from public.admin_get_customer('user_testGone'))),
  ('admin: payment shows customer email',
     (select customer_email from public.admin_list_payments('ref-0009-a')) = 'a@example.test'),
  ('admin: reads any phone',
     (select status from public.get_worker_contact((select worker_id from t_ids))) = 'unlocked');

-- Results (as owner) ------------------------------------------------------------
reset role;
insert into t_results values
  ('A: renamed own profile', (select full_name from public.profiles where id = 'user_testA') = 'A renamed'),
  ('deleted: purchase row kept', (select count(*) from public.contact_purchases where customer_id = 'user_testGone') = 1);

-- Webhook rules (service role path, called as owner here) ----------------------
select public.sync_clerk_user('updated', 'user_testA', 'NEW@Example.test', 'Ignored Name', 2000);
select public.sync_clerk_user('updated', 'user_testA', 'old@example.test', 'Old', 1000);
select public.sync_clerk_user('updated', 'user_testA', 'NEW@Example.test', 'Ignored Name', 2000);
insert into t_results values
  ('webhook: newest email kept, lowercased',
     (select email from public.profiles where id = 'user_testA') = 'new@example.test'),
  ('webhook: name not overwritten once set',
     (select full_name from public.profiles where id = 'user_testA') = 'A renamed');
select public.sync_clerk_user('deleted', 'user_testZ', null, null, null);
select public.sync_clerk_user('created', 'user_testZ', 'z@example.test', 'Zed', 5000);
insert into t_results values
  ('webhook: deleted then created stays deleted',
     (select deleted_at is not null and email is null from public.profiles where id = 'user_testZ'));
select public.sync_clerk_user('updated', 'user_testC', 'c@example.test', 'Cee', 10);
insert into t_results values
  ('webhook: updated before created inserts customer',
     (select role = 'customer' and full_name = 'Cee' from public.profiles where id = 'user_testC'));

select check_name, ok from t_results order by ok, check_name;

rollback;
