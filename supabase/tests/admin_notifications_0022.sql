-- Notifications Center (spec 0018), run as one transaction that rolls back.
-- Paste into the SQL editor (or execute_sql): every row must have ok = true.

begin;

create temp table t_results (n serial, check_name text, ok boolean) on commit drop;
grant insert, select on t_results to anon, authenticated, service_role;
grant usage on sequence t_results_n_seq to anon, authenticated, service_role;

-- Fixtures (as the table owner) ---------------------------------------------
insert into public.profiles (id, full_name, role, email, disabled_at) values
  ('user_t22S', 'Sara Super22', 'super_admin', 's22@example.test', null),
  ('user_t22T', 'Tigist Super22', 'super_admin', 't22@example.test', null),
  ('user_t22A', 'Abel Admin22', 'admin', 'a22@example.test', null),
  ('user_t22F', 'Fikir Finance22', 'finance_admin', 'f22@example.test', null),
  ('user_t22O', 'Off Admin22', 'admin', 'o22@example.test', now()),
  ('user_t22C', 'Customer Hana22', 'customer', 'c22@example.test', null);
insert into public.categories (id, slug, name, sort_order) values
  ('00000000-0000-4000-8000-0000000022a1', 't22-a', 'T22 A', 910);
insert into public.payment_providers (code, name, mode, is_enabled) values ('zz_22', 'ZZ 22', 'test', false);

create function pg_temp.w(p_n integer) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000022b' || p_n)::uuid $$;
create function pg_temp.pay(p_n integer) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000022c' || p_n)::uuid $$;
create function pg_temp.as_user(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', case when p_id is null then '{"role":"anon"}'
    else jsonb_build_object('sub', p_id, 'role', 'authenticated')::text end, true) $$;
create function pg_temp.code(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlstate;
end $$;
-- Who received the newest notification of a kind, as initials: 'A', 'F', 'S', 'T'.
create function pg_temp.got(p_kind text) returns text language sql security definer as $$
  select coalesce(string_agg(right(r.admin_id, 1), '' order by r.admin_id), '')
  from private.notification_receipts r
  where r.admin_id like 'user_t22%'
    and r.notification_id = (select max(id) from private.notifications where kind = p_kind) $$;
create function pg_temp.rule(p_kind text) returns text language sql security definer as $$
  select category || '/' || priority from private.notifications where kind = p_kind order by id desc limit 1 $$;
create function pg_temp.made(p_kind text) returns bigint language sql security definer as $$
  select count(*) from private.notifications where kind = p_kind $$;
create function pg_temp.nid(p_kind text) returns bigint language sql security definer as $$
  select max(id) from private.notifications where kind = p_kind $$;
create function pg_temp.log(p_area text, p_kind text, p_details jsonb default '{}', p_payment uuid default null) returns void
language sql security definer as $$
  select private.log_event(p_area, p_kind, p_payment_id => p_payment, p_details => p_details) $$;
create function pg_temp.receipt(p_admin text, p_kind text) returns private.notification_receipts language sql security definer as $$
  select r from private.notification_receipts r
  where r.admin_id = p_admin and r.notification_id = (select max(id) from private.notifications where kind = p_kind) $$;
create function pg_temp.unread() returns integer language sql as $$
  select (public.admin_notification_overview() ->> 'unread')::integer $$;
create function pg_temp.kinds(p_state text default null) returns text[] language sql as $$
  select coalesce(array_agg(distinct kind), '{}') from public.admin_list_notifications(p_state => p_state, p_limit => 100) $$;

-- Leave only what this test makes.
delete from private.notifications;
create temp table t_signals on commit drop as select count(*) as before from realtime.messages;

-- Creation, priority and delivery by role ------------------------------------------------
select pg_temp.as_user('user_t22A');
insert into public.workers (id, display_name, profession, category_id, location, location_slug, years_experience,
  unlock_price_santim, is_listed, consent_recorded_at, verification_status, bio)
select pg_temp.w(g), 'Worker22 ' || g, 'Cook', '00000000-0000-4000-8000-0000000022a1',
  'Addis Ababa', 'addis-ababa', 3, 5000, false, now(), 'pending', 'Secretbio22' from generate_series(1, 3) g;
insert into public.worker_contacts (worker_id, phone_e164) values (pg_temp.w(1), '+251900002201');
insert into t_results (check_name, ok) values
  ('new worker: high, to workers admins and its own creator', pg_temp.rule('worker_created') = 'workers/high' and pg_temp.got('worker_created') = 'AST'),
  ('new worker: one each', pg_temp.made('worker_created') = 3),
  ('phone added: nothing', pg_temp.made('worker_phone_added') = 0),
  ('turned-off admin gets nothing', not exists (select 1 from private.notification_receipts where admin_id = 'user_t22O'));

update public.workers set verification_status = 'verified' where id = pg_temp.w(1);
update public.workers set verification_status = 'rejected' where id = pg_temp.w(2);
insert into t_results (check_name, ok) values
  ('verified: info, not to the one who did it', pg_temp.rule('worker_verified') = 'workers/info' and pg_temp.got('worker_verified') = 'ST'),
  ('rejected: normal', pg_temp.rule('worker_rejected') = 'workers/normal' and pg_temp.got('worker_rejected') = 'ST');
update public.workers set verification_status = 'pending' where id = pg_temp.w(2);
insert into t_results (check_name, ok) values
  ('back to pending: high, also to the one who did it', pg_temp.rule('worker_status_changed') = 'workers/high' and pg_temp.got('worker_status_changed') = 'AST');
update public.workers set bio = 'Other' where id = pg_temp.w(2);
insert into t_results (check_name, ok) values ('worker edited: nothing', pg_temp.made('worker_updated') = 0);

select pg_temp.as_user(null);
insert into public.payments (id, customer_id, worker_id, amount_santim, provider, provider_reference, status, mode)
select pg_temp.pay(g), 'user_t22C', pg_temp.w(g), 5000, 'zz_22', 'T22-REF-' || g, 'pending', 'live' from generate_series(1, 2) g;
insert into t_results (check_name, ok) values ('payment started: nothing', (select count(*) = 0 from private.notifications where category = 'payments'));
update public.payments set status = 'succeeded', succeeded_at = now() where id = pg_temp.pay(1);
insert into public.contact_purchases (customer_id, worker_id, payment_id, price_santim) values ('user_t22C', pg_temp.w(1), pg_temp.pay(1), 5000);
update public.payments set status = 'failed' where id = pg_temp.pay(2);
insert into t_results (check_name, ok) values
  ('payment received: info, finance only', pg_temp.rule('payment_confirmed') = 'payments/info' and pg_temp.got('payment_confirmed') = 'FST'),
  ('purchase: only for admins who see no money', pg_temp.rule('contact_purchased') = 'customers/info' and pg_temp.got('contact_purchased') = 'A'),
  ('payment failed: high', pg_temp.rule('payment_failed') = 'payments/high' and pg_temp.got('payment_failed') = 'FST');
select pg_temp.log('finance', 'payment_confirmed', '{}', pg_temp.pay(1));
insert into t_results (check_name, ok) values ('same payment twice: one', pg_temp.made('payment_confirmed') = 1);

insert into public.profiles (id, full_name, role, email) values ('user_t22N', 'Newperson22', 'customer', 'n22@example.test');
insert into t_results (check_name, ok) values
  ('new customer: info, customers admins', pg_temp.rule('customer_registered') = 'customers/info' and pg_temp.got('customer_registered') = 'AST');

select pg_temp.log('system', 'job_failed', '{"job":"payment_check"}'), pg_temp.log('system', 'job_failed', '{"job":"payment_check"}');
insert into t_results (check_name, ok) values
  ('failing job twice in an hour: one, high, settings only', pg_temp.made('job_failed') = 1 and pg_temp.rule('job_failed') = 'system/high' and pg_temp.got('job_failed') = 'ST');
select pg_temp.log('system', 'job_failed', '{"job":"r2_delete_public"}');
insert into t_results (check_name, ok) values ('another job: its own', pg_temp.made('job_failed') = 2);

select pg_temp.as_user('user_t22F');
set local role authenticated;
select public.admin_record_failure('open_page', 'workers'), public.admin_record_failure('admin_save_worker', '42501');
reset role;
insert into t_results (check_name, ok) values
  ('refusals in an hour: one, critical, roles only', pg_temp.made('access_denied') = 1 and pg_temp.rule('access_denied') = 'security/critical' and pg_temp.got('access_denied') = 'ST');
select pg_temp.as_user('user_t22S');
update public.profiles set role = 'admin' where id = 'user_t22O';
select pg_temp.log('role', 'role_changed'), pg_temp.log('settings', 'maintenance_on'), pg_temp.log('settings', 'maintenance_off'),
  pg_temp.log('settings', 'two_factor_optional'), pg_temp.log('settings', 'settings_changed', '{"changed":["name"]}'),
  pg_temp.log('role', 'admin_turned_off'), pg_temp.log('finance', 'refund_recorded'), pg_temp.log('worker', 'worker_created', '{"status":"pending","backfilled":true}');
insert into t_results (check_name, ok) values
  ('role change: critical, the other super admin', pg_temp.rule('role_changed') = 'security/critical' and pg_temp.got('role_changed') = 'T'),
  ('maintenance on: high', pg_temp.rule('maintenance_on') = 'system/high' and pg_temp.got('maintenance_on') = 'T'),
  ('maintenance off: info', pg_temp.rule('maintenance_off') = 'system/info'),
  ('two-factor off: critical', pg_temp.rule('two_factor_optional') = 'security/critical'),
  ('settings changed: normal', pg_temp.rule('settings_changed') = 'system/normal'),
  ('admin turned off: high', pg_temp.rule('admin_turned_off') = 'security/high'),
  ('refund: normal, to finance', pg_temp.rule('refund_recorded') = 'payments/normal' and pg_temp.got('refund_recorded') = 'FT'),
  ('older records copied in: nothing', pg_temp.made('worker_created') = 3);

-- Signals ---------------------------------------------------------------------------------
insert into t_results (check_name, ok) values
  ('signals are private, empty and one per receipt', (select bool_and(private and payload = '{}'::jsonb)
      and count(*) = (select count(*) from private.notification_receipts) from (
      select * from realtime.messages order by id offset (select before from t_signals)) m where topic like 'admin-notifications:%'));

-- Reading by role -------------------------------------------------------------------------
select pg_temp.as_user('user_t22A');
set local role authenticated;
insert into t_results (check_name, ok) values
  ('admin: no money, system or security', (select bool_and(category in ('workers', 'customers') and payment_id is null and amount_santim is null
      and payment_reference is null) and count(*) > 0 from public.admin_list_notifications(p_limit => 100))),
  ('admin: sees the customer', exists (select 1 from public.admin_list_notifications(p_limit => 100) where kind = 'customer_registered' and profile_name = 'Newperson22')),
  ('admin: a customer is never the actor', (select count(*) = 0 from public.admin_list_notifications(p_limit => 100) where actor_role = 'customer')),
  ('admin: categories', (select array_agg(k order by k) from jsonb_object_keys(public.admin_notification_overview() -> 'categories') k) = array['customers', 'support', 'workers']),
  ('admin: health without what failed', public.admin_notification_overview() #>> '{health,failed}' is null and (public.admin_notification_overview() #>> '{health,run}')::int = 4);
select pg_temp.as_user('user_t22F');
insert into t_results (check_name, ok) values
  ('finance: payments only', pg_temp.kinds() = array['payment_confirmed', 'payment_failed', 'refund_recorded']),
  ('finance: amount and reference, no customer', (select amount_santim = 5000 and payment_reference = 'T22-REF-1' and profile_id is null and profile_name is null
      from public.admin_list_notifications(p_limit => 100) where kind = 'payment_confirmed'));
select pg_temp.as_user('user_t22C');
insert into t_results (check_name, ok) values
  ('customer: refused', pg_temp.code('select public.admin_list_notifications()') = '42501' and pg_temp.code('select public.admin_notification_overview()') = '42501'
    and pg_temp.code('select public.admin_mark_all_notifications_read(999999)') = '42501'
    and pg_temp.code('select public.admin_save_notification_preferences(true,true,true,true)') = '42501'),
  ('tables are closed', pg_temp.code('select * from private.notifications') = '42501');
select pg_temp.as_user('user_t22O');
insert into t_results (check_name, ok) values ('turned-off admin: refused', pg_temp.code('select public.admin_list_notifications()') = '42501');
reset role;
select pg_temp.as_user(null);
set local role anon;
insert into t_results (check_name, ok) values ('signed out: refused', pg_temp.code('select public.admin_list_notifications()') = '42501' and pg_temp.code('select public.admin_get_notification(1)') = '42501');
reset role;
update private.platform_settings set require_admin_2fa = true;
select pg_temp.as_user('user_t22T');
set local role authenticated;
insert into t_results (check_name, ok) values ('missing two-factor: refused', pg_temp.code('select public.admin_list_notifications()') = '42501');
reset role;
update private.platform_settings set require_admin_2fa = false;

-- Ownership -------------------------------------------------------------------------------
select pg_temp.as_user('user_t22A');
set local role authenticated;
insert into t_results (check_name, ok) values
  ('not mine: not found', pg_temp.code(format('select public.admin_get_notification(%s)', pg_temp.nid('payment_failed'))) = 'P0002'),
  ('does not exist: the same', pg_temp.code('select public.admin_get_notification(999999999)') = 'P0002'),
  ('not mine: cannot mark', pg_temp.code(format('select public.admin_mark_notifications_read(array[%s, %s])', pg_temp.nid('payment_failed'), pg_temp.nid('worker_created'))) = 'P0002'),
  ('not mine: cannot archive', pg_temp.code(format('select public.admin_archive_notification(%s)', pg_temp.nid('payment_failed'))) = 'P0002'),
  ('nothing was marked', (pg_temp.receipt('user_t22A', 'worker_created')).read_at is null and (pg_temp.receipt('user_t22F', 'payment_failed')).read_at is null);

-- Read, archive and counts ---------------------------------------------------------------
create temp table t_n on commit drop as select pg_temp.unread() as start, (public.admin_notification_overview() ->> 'total')::int as total;
select public.admin_mark_notifications_read(array[pg_temp.nid('worker_created')]);
insert into t_results (check_name, ok) values
  ('read: count drops, time kept', pg_temp.unread() = (select start - 1 from t_n) and (pg_temp.receipt('user_t22A', 'worker_created')).read_at is not null),
  ('read: only mine', (pg_temp.receipt('user_t22S', 'worker_created')).read_at is null),
  ('today counts them', (public.admin_notification_overview() ->> 'today')::int = (select total from t_n));
select public.admin_mark_notifications_read(array[pg_temp.nid('worker_created')], false);
insert into t_results (check_name, ok) values ('unread again', pg_temp.unread() = (select start from t_n));
select public.admin_archive_notification(pg_temp.nid('customer_registered'));
insert into t_results (check_name, ok) values
  ('archived: leaves the inbox, read', not 'customer_registered' = any (pg_temp.kinds()) and pg_temp.kinds('archived') = array['customer_registered']
    and pg_temp.unread() = (select start - 1 from t_n) and (public.admin_notification_overview() ->> 'total')::int = (select total - 1 from t_n));
select public.admin_archive_notification(pg_temp.nid('customer_registered'), false);
insert into t_results (check_name, ok) values
  ('restored: back, still read', 'customer_registered' = any (pg_temp.kinds('read')) and pg_temp.kinds('archived') = '{}');
reset role;
create temp table t_upto on commit drop as select max(id) as id from private.notifications;
grant select on t_upto to authenticated;
select pg_temp.as_user(null);
insert into public.profiles (id, full_name, role, email) values ('user_t22M', 'Later22', 'customer', 'm22@example.test');
select pg_temp.as_user('user_t22A');
set local role authenticated;
select public.admin_mark_all_notifications_read((select id from t_upto), 'customers');
insert into t_results (check_name, ok) values ('mark all of one category', not exists (
  select 1 from public.admin_list_notifications(p_category => 'customers', p_state => 'unread') where profile_name <> 'Later22')
  and exists (select 1 from public.admin_list_notifications(p_category => 'workers', p_state => 'unread')));
select public.admin_mark_all_notifications_read((select id from t_upto));
insert into t_results (check_name, ok) values
  ('mark all: one that arrived meanwhile stays', pg_temp.unread() = 1),
  ('mark: limits', pg_temp.code('select public.admin_mark_notifications_read(''{}'')') = '22023'
    and pg_temp.code('select public.admin_mark_notifications_read(array(select generate_series(1, 101))::bigint[])') = '22023'
    and pg_temp.code('select public.admin_mark_all_notifications_read(null)') = '22023');

-- Filters, search, sort and pages ----------------------------------------------------------
select pg_temp.as_user('user_t22T');
insert into t_results (check_name, ok) values
  ('filter: category', (select bool_and(category = 'security') and count(*) > 0 from public.admin_list_notifications(p_category => 'security', p_limit => 100))),
  ('filter: priority', (select bool_and(priority = 'critical') and count(*) > 0 from public.admin_list_notifications(p_priority => 'critical', p_limit => 100))),
  ('filter: both', (select count(*) = 0 from public.admin_list_notifications(p_category => 'workers', p_priority => 'critical'))),
  ('filter: dates', (select count(*) = 0 from public.admin_list_notifications(p_to => current_date - 2)) and (select count(*) > 0 from public.admin_list_notifications(p_from => current_date - 2))),
  ('search: worker', (select bool_and(worker_name = 'Worker22 1') and count(*) > 0 from public.admin_list_notifications(p_search => 'worker22 1', p_limit => 100))),
  ('search: customer', exists (select 1 from public.admin_list_notifications(p_search => 'newperson'))),
  ('search: payment reference', (select count(*) = 1 from public.admin_list_notifications(p_search => 'T22-REF-2'))),
  ('search: words on the page', (select bool_and(kind = 'job_failed') and count(*) = 2 from public.admin_list_notifications(p_search => 'zzz', p_kinds => array['job_failed']))),
  ('search: % is a letter', (select count(*) = 0 from public.admin_list_notifications(p_search => '%'))),
  ('unknown filters refused', pg_temp.code('select public.admin_list_notifications(p_state => ''x'')') = '22023' and pg_temp.code('select public.admin_list_notifications(p_category => ''x'')') = '22023'
    and pg_temp.code('select public.admin_list_notifications(p_sort => ''x'')') = '22023' and pg_temp.code('select public.admin_list_notifications(p_priority => ''x'')') = '22023'
    and pg_temp.code('select public.admin_list_notifications(p_search => repeat(''x'', 101))') = '22023');
create temp table t_all on commit drop as select row_number() over () as n, * from public.admin_list_notifications(p_limit => 100);
insert into t_results (check_name, ok) values
  ('newest first', (select array_agg(notification_id order by n) = array_agg(notification_id order by occurred_at desc, notification_id desc) from t_all)),
  ('oldest first', (select (array_agg(notification_id))[1] from public.admin_list_notifications(p_sort => 'oldest', p_limit => 1)) = (select notification_id from t_all order by n desc limit 1)),
  ('priority first', (select priority from public.admin_list_notifications(p_sort => 'priority', p_limit => 1)) = 'critical'),
  ('pages do not overlap', (select count(distinct notification_id) = 14 from (
    select notification_id from public.admin_list_notifications(p_limit => 7) union all select notification_id from public.admin_list_notifications(p_limit => 7, p_offset => 7)) x)),
  ('total on every page', (select bool_and(total_count = (select count(*) from t_all)) from public.admin_list_notifications(p_limit => 3, p_offset => 3))),
  ('past the end: empty', (select count(*) = 0 from public.admin_list_notifications(p_offset => 500))),
  ('categories add up', (select sum(value::int) from jsonb_each_text(public.admin_notification_overview() -> 'categories')) = (public.admin_notification_overview() ->> 'total')::int);

-- Details and content -----------------------------------------------------------------------
insert into t_results (check_name, ok) values
  ('details: worker', public.admin_get_notification(pg_temp.nid('worker_status_changed')) #>> '{worker,status}' = 'pending'),
  ('details: payment', public.admin_get_notification(pg_temp.nid('payment_confirmed')) #>> '{payment,status}' = 'succeeded'),
  ('details: customer', public.admin_get_notification(pg_temp.nid('customer_registered')) #>> '{person,role}' = 'customer'),
  ('no phone, email or free text anywhere', not (
    (select string_agg(to_jsonb(x)::text || public.admin_get_notification(x.notification_id)::text, '') from t_all x) ~* '\+2519|@example|secretbio'));

-- Preferences --------------------------------------------------------------------------------
insert into t_results (check_name, ok) values ('preferences: on by default', (select system and payments and workers and customers from public.admin_get_notification_preferences()));
select public.admin_save_notification_preferences(false, false, true, true);
select public.admin_save_notification_preferences(false, false, true, true);
reset role;
insert into t_results (check_name, ok) values
  ('preferences: one audit event, for the change', (select count(*) = 1 and bool_and(details -> 'changes' -> 'system' = '{"from": true, "to": false}'::jsonb)
    from private.audit_events where kind = 'notification_preferences_changed' and actor_id = 'user_t22T'));
select pg_temp.as_user('user_t22S');
select pg_temp.log('settings', 'price_rules_changed'), pg_temp.log('role', 'admin_turned_on');
insert into t_results (check_name, ok) values
  ('preferences: off means none', pg_temp.got('price_rules_changed') = ''),
  ('preferences: security always arrives', pg_temp.got('admin_turned_on') = 'T'),
  ('preferences: no place to turn security off', not exists (select 1 from information_schema.columns where table_schema = 'private'
    and table_name = 'notification_preferences' and column_name like '%secur%') and not exists (
    select 1 from pg_proc where proname = 'admin_save_notification_preferences' and pg_get_function_arguments(oid) like '%secur%'));
select pg_temp.as_user('user_t22T');
set local role authenticated;
insert into t_results (check_name, ok) values
  ('preferences: earlier ones stay', 'maintenance_on' = any (pg_temp.kinds())),
  ('preferences: null refused', pg_temp.code('select public.admin_save_notification_preferences(null, true, true, true)') = '22023');

-- Live channel -------------------------------------------------------------------------------
select set_config('realtime.topic', 'admin-notifications:user_t22T', true);
insert into t_results (check_name, ok) values ('channel: my own', exists (select 1 from realtime.messages)), ('channel: cannot send',
  pg_temp.code('insert into realtime.messages (topic, extension) values (''admin-notifications:user_t22T'', ''broadcast'')') = '42501');
select set_config('realtime.topic', 'admin-notifications:user_t22A', true);
insert into t_results (check_name, ok) values ('channel: not another admin''s', not exists (select 1 from realtime.messages));
select pg_temp.as_user('user_t22C'), set_config('realtime.topic', 'admin-notifications:user_t22C', true);
insert into t_results (check_name, ok) values ('channel: not a customer', not exists (select 1 from realtime.messages));
reset role;

-- A role change counts at once ----------------------------------------------------------------
select pg_temp.as_user('user_t22F');
update public.profiles set role = 'admin' where id = 'user_t22F';
set local role authenticated;
insert into t_results (check_name, ok) values
  ('lost finance: old payment notifications are gone', pg_temp.kinds() = '{}' and pg_temp.unread() = 0
    and pg_temp.code(format('select public.admin_get_notification(%s)', pg_temp.nid('payment_failed'))) = 'P0002');
reset role;

-- A deleted worker ----------------------------------------------------------------------------
delete from public.workers where id = pg_temp.w(3);
select pg_temp.as_user('user_t22T');
set local role authenticated;
insert into t_results (check_name, ok) values ('deleted worker: no name left', exists (
  select 1 from public.admin_list_notifications(p_limit => 100) where kind = 'worker_created' and worker_id is null and worker_name is null));
reset role;

-- Clean-up ------------------------------------------------------------------------------------
create temp table t_old on commit drop as select count(*) as events from private.audit_events;
update private.notifications set occurred_at = now() - interval '91 days' where id = pg_temp.nid('maintenance_on');
update private.notifications set occurred_at = now() - interval '89 days' where id = pg_temp.nid('maintenance_off');
insert into private.notification_deliveries (notification_id, admin_id, channel) values (pg_temp.nid('maintenance_on'), 'user_t22T', 'email');
select private.delete_old_notifications();
insert into t_results (check_name, ok) values
  ('clean-up: 91 days goes, 89 stays, events stay', pg_temp.made('maintenance_on') = 0 and pg_temp.made('maintenance_off') = 1
    and (select count(*) from private.audit_events) = (select events from t_old) and not exists (select 1 from private.notification_deliveries));

-- Removing an admin -----------------------------------------------------------------------------
insert into private.notification_preferences (admin_id) values ('user_t22T') on conflict do nothing;
create temp table t_had on commit drop as select count(*) as n from private.notification_receipts where admin_id = 'user_t22T';
select pg_temp.as_user('user_t22S');
set local role authenticated;
select public.admin_remove_admin('user_t22T');
reset role;
insert into t_results (check_name, ok) values
  ('removed admin: notifications and choices are gone', (select n > 0 from t_had)
    and not exists (select 1 from private.notification_receipts where admin_id = 'user_t22T')
    and not exists (select 1 from private.notification_preferences where admin_id = 'user_t22T'));

-- A broken notification never blocks the change -------------------------------------------------
alter table private.notifications add constraint t22_break check (kind <> 'worker_suspended') not valid;
update public.workers set verification_status = 'suspended' where id = pg_temp.w(1);
drop function realtime.send(jsonb, text, text, boolean);
insert into public.profiles (id, full_name, role, email) values ('user_t22Z', 'Nosignal22', 'customer', 'z22@example.test');
insert into t_results (check_name, ok) values
  ('failed notification: the change stays', (select verification_status = 'suspended' from public.workers where id = pg_temp.w(1)) and pg_temp.made('worker_suspended') = 0
    and exists (select 1 from private.audit_events where kind = 'worker_suspended' and worker_id = pg_temp.w(1))),
  ('failed signal: the notification stays', exists (select 1 from private.notifications n join private.audit_events e on e.id = n.event_id where e.profile_id = 'user_t22Z'));

select check_name, ok from t_results order by ok nulls first, n;

rollback;
