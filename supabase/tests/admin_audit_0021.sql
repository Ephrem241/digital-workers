-- Audit logs (spec 0017), run as one transaction that rolls back.
-- Paste into the SQL editor (or execute_sql): every row must have ok = true.
-- It uses its own signing secret and puts the real one back by rolling back.

begin;

create temp table t_results (n serial, check_name text, ok boolean) on commit drop;
grant insert, select on t_results to anon, authenticated, service_role;
grant usage on sequence t_results_n_seq to anon, authenticated, service_role;

-- Fixtures (as the table owner) ---------------------------------------------
insert into public.profiles (id, full_name, role, email, disabled_at) values
  ('user_t21S', 'Sara Super21', 'super_admin', 's21@example.test', null),
  ('user_t21A', 'Abel Admin21', 'admin', 'a21@example.test', null),
  ('user_t21F', 'Fikir Finance21', 'finance_admin', 'f21@example.test', null),
  ('user_t21O', 'Off Admin21', 'admin', 'o21@example.test', now()),
  ('user_t21C', 'Customer Super21', 'customer', 'c21@example.test', null);
insert into public.categories (id, slug, name, sort_order) values
  ('00000000-0000-4000-8000-0000000021a1', 't21-a', 'T21 A', 910),
  ('00000000-0000-4000-8000-0000000021a2', 't21-b', 'T21 B', 920);
insert into public.workers (id, display_name, profession, category_id, location, location_slug, years_experience,
  unlock_price_santim, is_listed, consent_recorded_at, verification_status, bio)
select ('00000000-0000-4000-8000-0000000021b' || g)::uuid, 'Oldname' || g, 'Oldjob', '00000000-0000-4000-8000-0000000021a1',
  'Addis Ababa', 'addis-ababa', 3, 5000, false, now(), 'pending', 'Oldbio' from generate_series(1, 3) g;
insert into public.worker_contacts (worker_id, phone_e164) values ('00000000-0000-4000-8000-0000000021b1', '+251900002101');
insert into public.payment_providers (code, name, mode, is_enabled) values ('zz_21', 'ZZ 21', 'test', false);
insert into public.payments (id, customer_id, worker_id, amount_santim, provider, provider_reference, status, mode)
values ('00000000-0000-4000-8000-0000000021c1', 'user_t21C', '00000000-0000-4000-8000-0000000021b2', 5000, 'zz_21', 't21-ref', 'pending', 'live');

create function pg_temp.w(p_n integer) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000021b' || p_n)::uuid $$;
create function pg_temp.pay() returns uuid language sql as $$ select '00000000-0000-4000-8000-0000000021c1'::uuid $$;
create function pg_temp.as_user(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', case when p_id is null then '{"role":"anon"}'
    else jsonb_build_object('sub', p_id, 'role', 'authenticated')::text end, true) $$;
create function pg_temp.headers(p jsonb) returns void language sql as $$
  select set_config('request.headers', coalesce(p::text, ''), true) $$;
create function pg_temp.code(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlstate;
end $$;
create function pg_temp.events(p_kind text) returns bigint language sql security definer as $$
  select count(*) from private.audit_events where kind = p_kind $$;
create function pg_temp.last_event(p_kind text) returns jsonb language sql security definer as $$
  select to_jsonb(e) from private.audit_events e where kind = p_kind order by id desc limit 1 $$;
create function pg_temp.last_id() returns bigint language sql security definer as $$ select max(id) from private.audit_events $$;
create function pg_temp.request(p_kind text) returns jsonb language sql security definer as $$
  select to_jsonb(r) || jsonb_build_object('host', host(r.ip)) from private.audit_requests r
  where r.event_id = (select max(id) from private.audit_events where kind = p_kind) $$;
-- What the website sends. p_t shifts the time, p_secret forges the signature.
create function pg_temp.signed(p_user text, p_ip text, p_t integer default 0, p_secret text default repeat('k', 40)) returns jsonb
language sql as $$
  select jsonb_build_object('x-forwarded-for', '10.0.0.1', 'x-dw-client',
    b || '.' || encode(extensions.hmac(b, p_secret, 'sha256'), 'hex'))
  from (select replace(encode(convert_to(jsonb_build_object('t', floor(extract(epoch from now())) + p_t, 'u', p_user,
    'ip', p_ip, 'ua', 'Browser 1')::text, 'UTF8'), 'base64'), E'\n', '') as b) x $$;
do $$ begin
  delete from vault.secrets where name = 'audit_signing_secret';
  perform vault.create_secret(repeat('k', 40), 'audit_signing_secret');
end $$;

-- Integrity: nobody changes the log, not even the owner --------------------------
insert into t_results (check_name, ok) values
  ('owner: no update', pg_temp.code('update private.audit_events set kind = ''worker_created''') = 'DW018'),
  ('owner: no update of nothing', pg_temp.code('update private.audit_events set kind = ''x'' where false') = 'DW018'),
  ('owner: no delete', pg_temp.code('delete from private.audit_events') = 'DW018'),
  ('owner: no truncate', pg_temp.code('truncate private.audit_events') = 'DW018'),
  ('owner: no update of addresses', pg_temp.code('update private.audit_requests set ip = null') = 'DW018');
insert into private.audit_requests (event_id, occurred_at, ip) values
  (-1, now() - interval '89 days', '192.0.2.1'), (-2, now() - interval '91 days', '192.0.2.2');
insert into t_results (check_name, ok) values
  ('address: not deleted early', pg_temp.code('delete from private.audit_requests where event_id = -1') = 'DW018');
select private.delete_old_audit_requests();
insert into t_results (check_name, ok) values
  ('retention: only older than 90 days', (select array_agg(event_id) = '{-1}' from private.audit_requests where event_id < 0)),
  ('retention: scheduled', (select count(*) = 1 from cron.job where jobname = 'audit-requests-retention'));
set local role service_role;
insert into t_results (check_name, ok) values
  ('service role: no update', pg_temp.code('update private.audit_events set kind = ''x''') = '42501'),
  ('service role: no delete', pg_temp.code('delete from private.audit_events') = '42501'),
  ('service role: cannot read addresses', pg_temp.code('select * from private.audit_requests') = '42501');
reset role;

-- Who may call what -----------------------------------------------------------------
create temp table t_calls (q text, need text) on commit drop;
grant select on t_calls to anon, authenticated, service_role;
insert into t_calls values
  ('select * from public.admin_list_audit_events()', 'any'),
  ('select * from public.admin_audit_overview(''2001-01-01'', ''2100-01-01'')', 'any'),
  ('select public.admin_get_audit_event(pg_temp.last_id())', 'super'),
  ('select public.admin_export_audit_events()', 'super'),
  ('select public.record_admin_session(''m0'', ''created'', ''user_t21A'')', 'service'),
  ('select private.log_event(''role'', ''role_changed'')', 'never'),
  ('select * from private.audit_event_rows(''{1}'')', 'never'),
  ('select * from private.find_audit_events(null, null, null, null, null, null, null, 10, 0)', 'never'),
  ('select private.signed_client(''x'', ''y'')', 'never');
set local role anon;
select pg_temp.as_user(null);
insert into t_results (check_name, ok) select 'signed out: ' || q, pg_temp.code(q) = '42501' from t_calls;
insert into t_results (check_name, ok) values
  ('signed out: cannot report a failure', pg_temp.code('select public.admin_record_failure(''open_page'', ''roles'')') = '42501');
set local role authenticated;
select pg_temp.as_user('user_t21C');
insert into t_results (check_name, ok) select 'customer: ' || q, pg_temp.code(q) = '42501' from t_calls;
insert into t_results (check_name, ok) values
  ('customer: cannot report a failure', pg_temp.code('select public.admin_record_failure(''open_page'', ''roles'')') = '42501');
select pg_temp.as_user('user_t21O');
insert into t_results (check_name, ok) select 'turned off: ' || q, pg_temp.code(q) = '42501' from t_calls;

-- Sign-ins ------------------------------------------------------------------------------
set local role service_role;
select pg_temp.as_user(null);
select public.record_admin_session('msg_1', 'created', 'user_t21A', now(), '203.0.113.7', 'Phone' || chr(10) || ' browser');
select public.record_admin_session('msg_1', 'created', 'user_t21A', now(), '203.0.113.7', 'again');
select public.record_admin_session('msg_2', 'created', 'user_t21C', now(), '203.0.113.8', 'x');
select public.record_admin_session('msg_3', 'created', 'user_unknown', now(), '203.0.113.8', 'x');
insert into t_results (check_name, ok) values
  ('session: recorded once, admins only', pg_temp.events('admin_session_started') = 1),
  ('session: who', pg_temp.last_event('admin_session_started') @> '{"actor_id":"user_t21A","actor_role":"admin","area":"security","result":"success"}'),
  ('session: address from Clerk', pg_temp.request('admin_session_started') @> '{"host":"203.0.113.7","ip_verified":true,"user_agent":"Phone browser"}'),
  ('session: unknown event refused', pg_temp.code('select public.record_admin_session(''m'', ''pending'', ''user_t21A'')') = '22023'),
  ('session: needs a message id', pg_temp.code('select public.record_admin_session('''', ''created'', ''user_t21A'')') = '22023');
select public.record_admin_session('msg_4', 'removed', 'user_t21A', now(), 'not an ip', null);
select public.record_admin_session('msg_5', 'revoked', 'user_t21A', now(), '203.0.113.9', 'x');
insert into t_results (check_name, ok) values
  ('session: a bad address is dropped', pg_temp.events('admin_session_left') = 1 and pg_temp.request('admin_session_left') ->> 'host' is null),
  ('session: revoked has no actor and no address', pg_temp.last_event('admin_session_revoked') ->> 'actor_id' is null
    and pg_temp.last_event('admin_session_revoked') ->> 'profile_id' = 'user_t21A' and pg_temp.request('admin_session_revoked') is null);

-- Changes, with values -----------------------------------------------------------------------
reset role;
select pg_temp.as_user('user_t21A');
select pg_temp.headers(pg_temp.signed('user_t21A', '198.51.100.4'));
update public.workers set display_name = 'Newname1', profession = 'Newjob', bio = 'Newbio', years_experience = 7,
  location = 'Hawassa', location_slug = 'hawassa', category_id = '00000000-0000-4000-8000-0000000021a2',
  consent_recorded_at = null where id = pg_temp.w(1);
insert into t_results (check_name, ok) values
  ('changes: values kept', pg_temp.last_event('worker_updated') -> 'details' -> 'changes' @>
    '{"experience":{"from":3,"to":7},"location":{"from":"Addis Ababa","to":"Hawassa"},"category":{"from":"T21 A","to":"T21 B"},"consent":{"from":true,"to":false}}'),
  ('changes: personal fields by name only', pg_temp.last_event('worker_updated') -> 'details' -> 'changed' @> '["name","profession","about"]'
    and pg_temp.last_event('worker_updated')::text !~* '(old|new)(name|job|bio)'),
  ('changes: who, role, time, result', pg_temp.last_event('worker_updated') @> '{"actor_id":"user_t21A","actor_role":"admin","result":"success"}'
    and (pg_temp.last_event('worker_updated') ->> 'occurred_at')::timestamptz = now()),
  ('address: signed is verified', pg_temp.request('worker_updated') @> '{"host":"198.51.100.4","ip_verified":true,"user_agent":"Browser 1"}');
update public.workers set unlock_price_santim = 6000 where id = pg_temp.w(1);
insert into t_results (check_name, ok) values
  ('changes: price keeps its keys', pg_temp.last_event('worker_price_changed') -> 'details' @> '{"old_price_santim":5000,"price_santim":6000}');
update public.worker_contacts set phone_e164 = '+251900002199' where worker_id = pg_temp.w(1);
insert into t_results (check_name, ok) values
  ('changes: never the phone number', pg_temp.events('worker_phone_changed') >= 1 and pg_temp.last_event('worker_phone_changed')::text !~ '9000021');
update public.categories set sort_order = 915, name = 'T21 AA' where slug = 't21-a';
insert into t_results (check_name, ok) values
  ('changes: category', pg_temp.last_event('category_updated') -> 'details' -> 'changes' = '{"name":{"from":"T21 A","to":"T21 AA"},"order":{"from":910,"to":915}}');
update public.payment_providers set mode = 'live' where code = 'zz_21';
insert into t_results (check_name, ok) values
  ('changes: provider', pg_temp.last_event('payment_provider_changed') -> 'details' -> 'changes' = '{"mode":{"from":"test","to":"live"}}');

-- The address header --------------------------------------------------------------------------
create function pg_temp.touch(p_headers jsonb) returns jsonb language plpgsql as $$
begin
  perform pg_temp.headers(p_headers);
  update public.workers set years_experience = years_experience + 1 where id = pg_temp.w(3);
  return pg_temp.request('worker_updated');
end $$;
insert into t_results (check_name, ok) values
  ('address: forged signature', pg_temp.touch(pg_temp.signed('user_t21A', '198.51.100.5', 0, repeat('x', 40))) is null),
  ('address: another user''s signature', pg_temp.touch(pg_temp.signed('user_t21S', '198.51.100.5')) is null),
  ('address: expired', pg_temp.touch(pg_temp.signed('user_t21A', '198.51.100.5', -400)) is null),
  ('address: garbage header', pg_temp.touch('{"x-dw-client":"%%%.zz"}') is null),
  ('address: direct call is not verified', pg_temp.touch('{"x-forwarded-for":"192.0.2.50, 10.0.0.1","user-agent":"App"}')
    @> '{"host":"192.0.2.50","ip_verified":false,"user_agent":"App"}'),
  ('address: bad address never blocks', pg_temp.touch('{"x-forwarded-for":"nonsense"}') is null);
insert into t_results (check_name, ok) values
  ('address: every change still logged', (select years_experience = 9 from public.workers where id = pg_temp.w(3)));
delete from vault.secrets where name = 'audit_signing_secret';
insert into t_results (check_name, ok) values
  ('address: no secret set', pg_temp.touch(pg_temp.signed('user_t21A', '198.51.100.5')) is null);
select pg_temp.as_user('user_t21C');
insert into t_results (check_name, ok) values
  ('address: never a customer''s', pg_temp.touch('{"x-forwarded-for":"192.0.2.60"}') is null);
select pg_temp.headers(null);

-- Failures ----------------------------------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user('user_t21F');
insert into t_results (check_name, ok) values
  ('failure: the refund itself is refused', pg_temp.code('select public.admin_record_refund(pg_temp.pay(), ''x'')') = 'DW005'),
  ('failure: no success event', pg_temp.events('refund_recorded') = (select count(*) from public.admin_list_audit_events(p_kinds => '{refund_recorded}', p_limit => 100)));
select public.admin_record_failure('admin_record_refund', 'DW005', null, null, pg_temp.pay());
select public.admin_record_failure('admin_record_refund', 'DW005', null, null, pg_temp.pay());
insert into t_results (check_name, ok) values
  ('failure: recorded once', pg_temp.events('action_failed') = 1),
  ('failure: about the caller', pg_temp.last_event('action_failed') @>
    '{"actor_id":"user_t21F","area":"finance","result":"failed","details":{"action":"admin_record_refund","code":"DW005"}}'),
  ('failure: unknown action', pg_temp.code('select public.admin_record_failure(''drop_table'', ''X'')') = '22023'),
  ('failure: a message is refused', pg_temp.code('select public.admin_record_failure(''admin_record_refund'', ''phone 0911 is bad'')') = '22023'),
  ('failure: a name as id is refused', pg_temp.code('select public.admin_record_failure(''admin_record_refund'', ''X'', null, ''Some Name'')') = '22023');
select public.admin_record_failure('admin_save_worker', '42501');
insert into t_results (check_name, ok) values
  ('denied: a security event', pg_temp.last_event('access_denied') @> '{"actor_id":"user_t21F","area":"security","result":"denied"}'),
  ('denied: Finance does not see it', (select count(*) = 0 from public.admin_list_audit_events(p_limit => 100) where area = 'security')),
  ('timeline: payment without the failure', (select public.admin_payment_history(pg_temp.pay()) -> 'changes')::text !~ 'action_failed'),
  ('dashboard: without the failure', (select count(*) = 0 from public.admin_list_activity(p_limit => 100) where kind in ('action_failed', 'access_denied')));
select pg_temp.as_user('user_t21O');
select public.admin_record_failure('open_page', 'turned_off');
insert into t_results (check_name, ok) values
  ('denied: a turned-off admin is recorded', pg_temp.last_event('access_denied') ->> 'actor_id' = 'user_t21O');
select pg_temp.as_user('user_t21A');
insert into t_results (check_name, ok)
select 'bulk: one works, one fails', count(*) filter (where ok) = 1 and count(*) filter (where not ok) = 1
from public.admin_update_workers(array[pg_temp.w(2), '00000000-0000-4000-8000-0000000021ff'::uuid], 'set_price', null, 7000);
insert into t_results (check_name, ok) values
  ('bulk: the failure is logged', pg_temp.last_event('action_failed') @>
    '{"area":"worker","worker_id":"00000000-0000-4000-8000-0000000021ff","details":{"action":"admin_update_workers","code":"P0002"}}');
do $$ begin
  for i in 1..70 loop perform public.admin_record_failure('admin_save_worker', 'E' || i); end loop;
end $$;
insert into t_results (check_name, ok) values
  ('failure: at most 60 an hour', (select count(*) = 60 from public.admin_list_audit_events(p_actions => '{admin_save_worker}', p_limit => 100)));

-- Reading: areas, addresses, filters ------------------------------------------------------------------
insert into t_results (check_name, ok) values
  ('Admin: own areas only', (select bool_and(area in ('worker', 'category', 'customer', 'purchase')) from public.admin_list_audit_events(p_limit => 100))),
  ('Admin: no address', (select bool_and(ip is null and user_agent is null and ip_verified is null) from public.admin_list_audit_events(p_limit => 100))),
  ('Admin: no payment or amount', (select bool_and(payment_id is null and amount_santim is null) from public.admin_list_audit_events(p_limit => 100))),
  ('Admin: another area is empty', (select count(*) = 0 from public.admin_list_audit_events(p_area => 'security'))),
  ('Admin: a guessed id is not found', pg_temp.code(format('select public.admin_get_audit_event(%s)', pg_temp.last_event('access_denied') ->> 'id')) = 'P0002'),
  ('Admin: own event opens, no address', (select e -> 'event' ->> 'kind' = 'worker_price_changed' and e -> 'event' ->> 'ip' is null
    from public.admin_get_audit_event((pg_temp.last_event('worker_price_changed') ->> 'id')::bigint) e)),
  ('Admin: no search by email', (select count(*) = 0 from public.admin_list_audit_events(p_admin => 'a21@example'))),
  ('Admin: no security figure', (select security_alerts is null and total > 0 from public.admin_audit_overview(current_date - 2, current_date + 2))),
  ('Admin: export refused', pg_temp.code('select public.admin_export_audit_events()') = '42501');
select pg_temp.as_user('user_t21F');
insert into t_results (check_name, ok) values
  ('Finance: own areas only', (select bool_and(area in ('purchase', 'finance')) from public.admin_list_audit_events(p_limit => 100))),
  ('Finance: export refused', pg_temp.code('select public.admin_export_audit_events()') = '42501'),
  ('Finance: a worker event is not found', pg_temp.code(format('select public.admin_get_audit_event(%s)', pg_temp.last_event('worker_updated') ->> 'id')) = 'P0002');
select pg_temp.as_user('user_t21S');
insert into t_results (check_name, ok) values
  ('Super: sees addresses', (select bool_or(ip = '203.0.113.7' and ip_verified) from public.admin_list_audit_events(p_area => 'security', p_limit => 100))),
  ('Super: opens an event with its address', (select e -> 'event' ->> 'ip' = '203.0.113.7' and not (e -> 'related' -> 0) ? 'ip'
    from public.admin_get_audit_event((pg_temp.last_event('admin_session_started') ->> 'id')::bigint) e)),
  ('related: same worker, not itself, at most 10', (select jsonb_array_length(e -> 'related') between 1 and 10
      and (select bool_and(r ->> 'worker_id' = pg_temp.w(2)::text and r -> 'id' <> e -> 'event' -> 'id') from jsonb_array_elements(e -> 'related') r)
    from public.admin_get_audit_event((pg_temp.last_event('worker_price_changed') ->> 'id')::bigint) e)),
  ('missing event', pg_temp.code('select public.admin_get_audit_event(-5)') = 'P0002'),
  ('filter: admin by name', (select count(*) > 0 and bool_and(actor_id = 'user_t21F') from public.admin_list_audit_events(p_admin => ' fikir ', p_limit => 100))),
  ('filter: admin by email', (select count(*) > 0 from public.admin_list_audit_events(p_admin => 'F21@example'))),
  ('filter: a customer is not an admin', (select count(*) = 0 from public.admin_list_audit_events(p_admin => 'Customer Super21'))),
  ('filter: % is not a wildcard', (select count(*) = 0 from public.admin_list_audit_events(p_admin => '%'))),
  ('filter: finds a revoked session by its owner', (select count(*) = 1 from public.admin_list_audit_events(p_admin => 'Abel Admin21', p_kinds => '{admin_session_revoked}'))),
  ('filter: kind or action', (select count(*) = 2 and count(distinct kind) = 2 from public.admin_list_audit_events(p_kinds => '{admin_session_started}', p_actions => '{admin_record_refund}'))),
  ('filter: empty lists match nothing', (select count(*) = 0 from public.admin_list_audit_events(p_kinds => '{}', p_actions => '{}'))),
  ('filter: result', (select bool_and(result = 'denied') and count(*) = 2 from public.admin_list_audit_events(p_result => 'denied', p_from => current_date - 1))),
  ('filter: unknown result', pg_temp.code('select * from public.admin_list_audit_events(p_result => ''maybe'')') = '22023'),
  ('filter: dates', (select count(*) = 0 from public.admin_list_audit_events(p_from => '2001-01-01', p_to => '2001-01-02'))),
  ('filter: together', (select count(*) = 1 from public.admin_list_audit_events('Fikir', null, '{admin_record_refund}', 'finance', 'failed', current_date - 1, current_date + 1))),
  ('pages: no overlap, same total', (select count(distinct x.id) = 10 and count(distinct x.total_count) = 1 from (
    select id, total_count from public.admin_list_audit_events(p_limit => 5) union all
    select id, total_count from public.admin_list_audit_events(p_limit => 5, p_offset => 5)) x)),
  ('pages: past the end', (select count(*) = 0 from public.admin_list_audit_events(p_kinds => '{admin_session_left}', p_offset => 50))),
  ('overview: figures', (select total >= 60 and active_admins >= 2 and not_succeeded >= 60 and security_alerts >= 3 and succeeded > 0
    from public.admin_audit_overview(current_date - 2, current_date + 2))),
  ('overview: a wrong range', pg_temp.code('select * from public.admin_audit_overview(current_date, current_date - 1)') = '22023');

-- Export --------------------------------------------------------------------------------------------------
insert into t_results (check_name, ok)
select 'export: rows without addresses', jsonb_array_length(x) = 1 and not (x -> 0) ? 'ip' and not (x -> 0) ? 'user_agent'
  and x -> 0 ->> 'actor_name' = 'Fikir Finance21'
from public.admin_export_audit_events('Fikir', null, '{admin_record_refund}', 'finance', 'failed') x;
insert into t_results (check_name, ok) values
  ('export: logged with filters, not the search text', pg_temp.events('audit_exported') = 1
    and pg_temp.last_event('audit_exported') -> 'details' = '{"rows":1,"filter_area":"finance","filter_result":"failed","searched_admin":true,"searched_action":true}'),
  ('export: unknown area', pg_temp.code('select public.admin_export_audit_events(p_area => ''nope'')') = '22023');
do $$ begin
  for i in 1..9 loop perform public.admin_export_audit_events(p_kinds => '{admin_session_left}'); end loop;
end $$;
insert into t_results (check_name, ok) values
  ('export: 10 an hour', pg_temp.code('select public.admin_export_audit_events()') = 'PT429');
reset role;
delete from private.rate_limit_counters where user_id = 'user_t21S';
insert into private.audit_events (area, kind) select 'system', 'job_retried' from generate_series(1, 5001);
set local role authenticated;
insert into t_results (check_name, ok) values
  ('export: at most 5,000 rows', pg_temp.code('select public.admin_export_audit_events(p_kinds => ''{job_retried}'')') = 'DW017');

-- The other readers never show a failure ------------------------------------------------------------------
insert into t_results (check_name, ok) values
  ('price history: only changes', (select count(*) > 0 and bool_and(details ? 'price_santim' or kind = 'price_rules_changed') from public.admin_list_price_history(100))),
  ('bell: no failures', (select count(*) = 0 from public.admin_list_alerts(50) where kind in ('action_failed', 'access_denied'))),
  ('dashboard: no failures or security', (select count(*) = 0 from public.admin_list_activity(p_limit => 100) where area = 'security' or kind = 'action_failed'));
select public.admin_record_failure('admin_set_customer_disabled', 'DW016', null, 'user_t21C');
insert into t_results (check_name, ok) values
  ('customer timeline: no failures', (select count(*) = 0 from public.admin_list_customer_activity('user_t21C', 100) where kind = 'action_failed'));

select check_name, ok from t_results order by ok nulls first, n;

rollback;
