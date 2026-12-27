-- Admin Support Center (spec 0019), run as one transaction that rolls back.
-- Paste into the SQL editor (or execute_sql): every row must have ok = true.

begin;

create temp table t_results (n serial, check_name text, ok boolean) on commit drop;
grant insert, select on t_results to anon, authenticated, service_role;
grant usage on sequence t_results_n_seq to anon, authenticated, service_role;
create temp table t_ids (name text primary key, id bigint, file uuid) on commit drop;
grant insert, select, update on t_ids to anon, authenticated, service_role;

-- Fixtures (as the table owner) ---------------------------------------------
insert into public.profiles (id, full_name, role, email, phone_e164, disabled_at) values
  ('user_t24S', 'Sara Super24', 'super_admin', 's24@example.test', null, null),
  ('user_t24A', 'Abel Admin24', 'admin', 'a24@example.test', null, null),
  ('user_t24B', 'Bruk Admin24', 'admin', 'b24@example.test', null, null),
  ('user_t24F', 'Fikir Finance24', 'finance_admin', 'f24@example.test', null, null),
  ('user_t24O', 'Off Admin24', 'admin', 'o24@example.test', null, now()),
  ('user_t24C', 'Customer Hana24', 'customer', 'c24@example.test', '+251900002401', null),
  ('user_t24D', 'Customer Dawit24', 'customer', 'd24@example.test', '+251900002402', null),
  ('user_t24X', 'Suspended Xena24', 'customer', 'x24@example.test', null, now()),
  ('user_t24L', 'Limit Lily24', 'customer', 'l24@example.test', null, null),
  ('user_t24G', 'Gone Gelila24', 'customer', 'g24@example.test', null, null);
insert into public.categories (id, slug, name, sort_order) values
  ('00000000-0000-4000-8000-0000000024a1', 't24-a', 'T24 A', 910);
insert into public.payment_providers (code, name, mode, is_enabled) values ('zz_24', 'ZZ 24', 'test', false);

create function pg_temp.w(p_n integer) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000024b' || p_n)::uuid $$;
create function pg_temp.pay(p_n integer) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000024c' || p_n)::uuid $$;
create function pg_temp.k(p_n integer) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-' || lpad(p_n::text, 12, '0'))::uuid $$;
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
create function pg_temp.t(p_name text) returns bigint language sql as $$ select id from t_ids where name = p_name $$;
create function pg_temp.f(p_name text) returns uuid language sql as $$ select file from t_ids where name = p_name $$;
create function pg_temp.row(p_name text) returns private.support_tickets language sql security definer as $$
  select t from private.support_tickets t where t.id = (select id from t_ids where name = p_name) $$;
-- Who received the newest notification of a kind, as initials.
create function pg_temp.got(p_kind text) returns text language sql security definer as $$
  select coalesce(string_agg(right(r.admin_id, 1), '' order by r.admin_id), '')
  from private.notification_receipts r
  where r.admin_id like 'user_t24%'
    and r.notification_id = (select max(id) from private.notifications where kind = p_kind) $$;
create function pg_temp.rule(p_kind text) returns text language sql security definer as $$
  select category || '/' || priority from private.notifications where kind = p_kind order by id desc limit 1 $$;
create function pg_temp.made(p_kind text) returns bigint language sql security definer as $$
  select count(*) from private.notifications where kind = p_kind $$;
create function pg_temp.logged(p_kind text) returns bigint language sql security definer as $$
  select count(*) from private.audit_events where area = 'support' and kind = p_kind $$;
create function pg_temp.signals(p_topic text) returns bigint language sql security definer as $$
  select count(*) from realtime.messages where topic = p_topic $$;
create function pg_temp.money() returns text language sql security definer as $$
  select md5(concat((select string_agg(y::text, '|' order by y.id) from public.payments y),
    (select string_agg(cp::text, '|' order by cp.id) from public.contact_purchases cp),
    (select string_agg(r::text, '|' order by r.id) from public.refunds r))) $$;
create function pg_temp.mine() returns bigint[] language sql as $$
  select coalesce(array_agg(id order by id), '{}') from public.list_my_tickets(50) $$;
create function pg_temp.seen(p_search text default null, p_state text default null, p_category text default null,
  p_priority text default null, p_assignee text default null, p_sort text default null) returns bigint[] language sql as $$
  select coalesce(array_agg(l.id), '{}') from public.admin_list_tickets(p_search, p_state, p_category, p_priority, p_assignee, p_sort, 100) l $$;
create function pg_temp.start(p_name text, p_type text, p_as text default 'file.pdf') returns void language sql as $$
  insert into t_ids (name, file) select p_name, id from public.start_support_upload(p_as, p_type, 1000) $$;
create function pg_temp.bell() returns text[] language sql as $$
  select coalesce(array_agg(kind order by kind), '{}') from public.admin_list_notifications(p_category => 'support', p_limit => 100) $$;
create function pg_temp.support_total() returns bigint language sql as $$
  select (public.admin_support_overview() ->> 'total')::bigint $$;

delete from private.notifications;
delete from private.support_tickets;
select pg_temp.as_user('user_t24A');
insert into public.workers (id, display_name, profession, category_id, location, location_slug, years_experience,
  unlock_price_santim, is_listed, consent_recorded_at, verification_status, bio)
select pg_temp.w(g), 'Worker24 ' || g, 'Cook', '00000000-0000-4000-8000-0000000024a1',
  'Addis Ababa', 'addis-ababa', 3, 5000, false, now(), 'pending', 'Bio' from generate_series(1, 3) g;
insert into public.worker_contacts (worker_id, phone_e164) values (pg_temp.w(1), '+251900002411');
select pg_temp.as_user(null);
insert into public.payments (id, customer_id, worker_id, amount_santim, provider, provider_reference, status, mode) values
  (pg_temp.pay(1), 'user_t24C', pg_temp.w(1), 5000, 'zz_24', 'T24-REF-1', 'pending', 'live'),
  (pg_temp.pay(2), 'user_t24C', pg_temp.w(2), 5000, 'zz_24', 'T24-REF-2', 'pending', 'live'),
  (pg_temp.pay(3), 'user_t24D', pg_temp.w(1), 5000, 'zz_24', 'T24-REF-3', 'pending', 'live');
update public.payments set status = 'succeeded', succeeded_at = now() where id = pg_temp.pay(1);
insert into public.contact_purchases (customer_id, worker_id, payment_id, price_santim) values ('user_t24C', pg_temp.w(1), pg_temp.pay(1), 5000);
delete from private.notifications;
create temp table t_before on commit drop as select pg_temp.money() as money;
grant select on t_before to authenticated;

-- Nothing is reachable without a function ------------------------------------------------
insert into t_results (check_name, ok)
select 'no grants and RLS on: ' || c.relname, c.relrowsecurity
  and not exists (select 1 from pg_policies p where p.schemaname = 'private' and p.tablename = c.relname)
  and not has_table_privilege('anon', c.oid, 'select,insert,update,delete')
  and not has_table_privilege('authenticated', c.oid, 'select,insert,update,delete')
from pg_class c where c.relnamespace = 'private'::regnamespace and c.relkind = 'r' and c.relname like 'support\_%';
insert into t_results (check_name, ok)
select 'anon cannot call ' || p.proname, not has_function_privilege('anon', p.oid, 'execute')
from pg_proc p where p.pronamespace = 'public'::regnamespace
  and (p.proname ~ 'ticket' or p.proname ~ 'support');
insert into t_results (check_name, ok)
select 'private stays private: ' || p.proname, not has_function_privilege('authenticated', p.oid, 'execute')
from pg_proc p where p.pronamespace = 'private'::regnamespace and (p.proname ~ 'ticket' or p.proname ~ 'support');
insert into t_results (check_name, ok) values
  ('only the service role finishes an upload', not has_function_privilege('authenticated', 'public.finish_support_upload(uuid, boolean)', 'execute')
    and has_function_privilege('service_role', 'public.finish_support_upload(uuid, boolean)', 'execute'));

-- Creating ---------------------------------------------------------------------------------
select pg_temp.as_user('user_t24C');
set local role authenticated;
insert into t_ids (name, id) values
  ('pay', public.create_my_ticket('payment', '  Paid   twice ', 'Secretbody24 I paid twice', pg_temp.k(1), pg_temp.pay(1))),
  ('worker', public.create_my_ticket('worker_complaint', 'Worker late', 'Secretbody24 late', pg_temp.k(2), null, pg_temp.w(1)));
insert into t_results (check_name, ok) values
  ('sent twice: one ticket', public.create_my_ticket('payment', 'Paid twice', 'Again', pg_temp.k(1)) = pg_temp.t('pay')),
  ('someone else''s payment', pg_temp.code(format('select public.create_my_ticket(''payment'', ''Subject'', ''Body'', %L, %L)', pg_temp.k(3), pg_temp.pay(3))) = 'DW033'),
  ('a worker not bought', pg_temp.code(format('select public.create_my_ticket(''worker_complaint'', ''Subject'', ''Body'', %L, null, %L)', pg_temp.k(3), pg_temp.w(2))) = 'DW033'),
  ('unknown category', pg_temp.code(format('select public.create_my_ticket(''other'', ''Subject'', ''Body'', %L)', pg_temp.k(3))) = '22023'),
  ('short subject', pg_temp.code(format('select public.create_my_ticket(''general'', '' ab '', ''Body'', %L)', pg_temp.k(3))) = '22023'),
  ('empty message', pg_temp.code(format('select public.create_my_ticket(''general'', ''Subject'', ''  '', %L)', pg_temp.k(3))) = '22023'),
  ('message too long', pg_temp.code(format('select public.create_my_ticket(''general'', ''Subject'', repeat(''x'', 4001), %L)', pg_temp.k(3))) = '22023'),
  ('no key', pg_temp.code('select public.create_my_ticket(''general'', ''Subject'', ''Body'', null)') = '22023');
reset role;
insert into t_results (check_name, ok) values
  ('subject tidied, high, open', (pg_temp.row('pay')).subject = 'Paid twice' and (pg_temp.row('pay')).priority = 'high' and (pg_temp.row('pay')).status = 'open'),
  ('a refused ticket leaves nothing', (select count(*) = 2 from private.support_tickets)),
  ('new ticket: high priority, all who can handle it', pg_temp.made('ticket_created') = 2 and (select n.priority = 'high' and n.category = 'support'
    and (select string_agg(right(r.admin_id, 1), '' order by r.admin_id) from private.notification_receipts r where r.notification_id = n.id and r.admin_id like 'user_t24%') = 'ABFS'
    from private.notifications n where n.ticket_id = pg_temp.t('pay'))),
  ('complaint: normal priority, not to finance', pg_temp.rule('ticket_created') = 'support/normal' and pg_temp.got('ticket_created') = 'ABS'),
  ('first priority per category', (select array_agg(private.default_ticket_priority(c) order by c) from unnest(array['payment', 'worker_complaint', 'account', 'technical', 'contact_unlock', 'general', 'refund']) c)
    = array['medium', 'high', 'low', 'high', 'medium', 'medium', 'medium']);

select pg_temp.as_user('user_t24X');
set local role authenticated;
insert into t_ids (name, id) values ('account', public.create_my_ticket('account', 'Why suspended', 'Please explain', pg_temp.k(10)));
insert into t_results (check_name, ok) values ('a suspended customer can write', pg_temp.t('account') is not null);
select pg_temp.as_user('user_t24A');
insert into t_results (check_name, ok) values
  ('an admin account cannot open its own', pg_temp.code(format('select public.create_my_ticket(''general'', ''Subject'', ''Body'', %L)', pg_temp.k(11))) = 'DW004');
select pg_temp.as_user(null);
insert into t_results (check_name, ok) values
  ('signed out: create', pg_temp.code(format('select public.create_my_ticket(''general'', ''Subject'', ''Body'', %L)', pg_temp.k(12))) = '42501'),
  ('signed out: list', pg_temp.code('select * from public.list_my_tickets()') = '42501'),
  ('signed out: nothing unread', public.my_unread_ticket_count() = 0),
  ('signed out: upload', pg_temp.code('select * from public.start_support_upload(''a.pdf'', ''application/pdf'', 10)') = '42501');

select pg_temp.as_user('user_t24L');
select public.create_my_ticket('general', 'Limit ' || g, 'Body', pg_temp.k(100 + g)) from generate_series(1, 5) g;
insert into t_results (check_name, ok) values
  ('five new tickets a day', pg_temp.code(format('select public.create_my_ticket(''general'', ''Subject'', ''Body'', %L)', pg_temp.k(120))) = 'PT429');
reset role;
insert into private.support_tickets (customer_id, opened_by, category, subject, priority, client_key)
select 'user_t24L', 'user_t24L', 'general', 'More', 'low', pg_temp.k(130 + g) from generate_series(1, 5) g;
set local role authenticated;
insert into t_results (check_name, ok) values
  ('ten unfinished at once', pg_temp.code(format('select public.create_my_ticket(''general'', ''Subject'', ''Body'', %L)', pg_temp.k(121))) = 'DW032');
reset role;
delete from private.support_tickets where customer_id = 'user_t24L';

-- Ownership -----------------------------------------------------------------------------------
select pg_temp.as_user('user_t24D');
set local role authenticated;
insert into t_results (check_name, ok) values
  ('other customer: list', pg_temp.mine() = '{}'),
  ('other customer: read', pg_temp.code(format('select public.get_my_ticket(%s)', pg_temp.t('pay'))) = 'P0002'),
  ('other customer: reply', pg_temp.code(format('select public.reply_to_my_ticket(%s, ''Hi'', %L)', pg_temp.t('pay'), pg_temp.k(20))) = 'P0002'),
  ('other customer: mark read', pg_temp.code(format('select public.mark_my_ticket_read(%s, 999999)', pg_temp.t('pay'))) = 'P0002');
insert into t_results (check_name, ok)
select 'customer refused: ' || left(q, 45), pg_temp.code(q) = '42501' from unnest(array[
  'select public.admin_support_overview()', 'select * from public.admin_list_tickets()',
  format('select public.admin_get_ticket(%s)', pg_temp.t('pay')),
  format('select * from public.admin_list_ticket_handlers(%s)', pg_temp.t('pay')),
  format('select public.admin_mark_ticket_read(%s, 1)', pg_temp.t('pay')),
  format('select public.admin_create_ticket(''user_t24C'', ''general'', ''Subject'', ''Body'', %L)', pg_temp.k(21)),
  format('select public.admin_reply_to_ticket(%s, ''Hi'', %L)', pg_temp.t('pay'), pg_temp.k(21)),
  format('select public.admin_add_ticket_note(%s, ''Hi'')', pg_temp.t('pay')),
  format('select public.admin_assign_ticket(%s, null)', pg_temp.t('pay')),
  format('select public.admin_set_ticket_priority(%s, ''low'')', pg_temp.t('pay')),
  format('select public.admin_set_ticket_category(%s, ''general'')', pg_temp.t('pay')),
  format('select public.admin_set_ticket_status(%s, ''closed'')', pg_temp.t('pay')),
  format('select public.admin_link_ticket_payment(%s, null)', pg_temp.t('pay')),
  format('select * from public.admin_list_ticket_payments(%s)', pg_temp.t('pay'))]) q;
select pg_temp.as_user('user_t24O');
insert into t_results (check_name, ok) values
  ('turned-off admin: list', pg_temp.code('select * from public.admin_list_tickets()') = '42501'),
  ('turned-off admin: ticket', pg_temp.code(format('select public.admin_get_ticket(%s)', pg_temp.t('pay'))) = '42501');

-- Reading as each role --------------------------------------------------------------------------
select pg_temp.as_user('user_t24F');
insert into t_results (check_name, ok) values
  ('finance: money tickets only', pg_temp.seen() = array[pg_temp.t('pay')]),
  ('finance: figures', pg_temp.support_total() = 1 and public.admin_support_overview() -> 'complaints' = 'null'::jsonb),
  ('finance: search finds no others', pg_temp.seen('late') = '{}' and pg_temp.seen('TK-' || pg_temp.t('worker')) = '{}'),
  ('finance: other category filter', pg_temp.seen(null, null, 'worker_complaint') = '{}'),
  ('finance: other ticket is not found', pg_temp.code(format('select public.admin_get_ticket(%s)', pg_temp.t('worker'))) = 'P0002'
    and pg_temp.code(format('select public.admin_add_ticket_note(%s, ''x'')', pg_temp.t('worker'))) = 'P0002'
    and pg_temp.code(format('select * from public.admin_list_ticket_payments(%s)', pg_temp.t('worker'))) = 'P0002'),
  ('finance: payment facts', public.admin_get_ticket(pg_temp.t('pay')) #>> '{payment,reference}' = 'T24-REF-1'
    and (public.admin_get_ticket(pg_temp.t('pay')) #>> '{payment,has_contact}')::boolean),
  ('finance: no phone or customer link', public.admin_get_ticket(pg_temp.t('pay')) #>> '{customer,phone}' is null
    and public.admin_get_ticket(pg_temp.t('pay')) #>> '{customer,id}' is null
    and public.admin_get_ticket(pg_temp.t('pay')) #>> '{customer,email}' = 'c24@example.test'
    and (select customer_id is null from public.admin_list_tickets())),
  ('finance: cannot change the category or open one', pg_temp.code(format('select public.admin_set_ticket_category(%s, ''general'')', pg_temp.t('pay'))) = '42501'
    and pg_temp.code(format('select public.admin_create_ticket(''user_t24C'', ''payment'', ''Subject'', ''Body'', %L)', pg_temp.k(22))) = '42501'),
  ('finance: bell', pg_temp.bell() = array['ticket_created']);
select pg_temp.as_user('user_t24A');
insert into t_results (check_name, ok) values
  ('admin: every ticket, newest first', pg_temp.seen() = array[pg_temp.t('account'), pg_temp.t('worker'), pg_temp.t('pay')]),
  ('admin: oldest first', pg_temp.seen(p_sort => 'oldest') = array[pg_temp.t('pay'), pg_temp.t('worker'), pg_temp.t('account')]),
  ('admin: phone but no money', public.admin_get_ticket(pg_temp.t('pay')) #>> '{customer,phone}' = '+251900002401'
    and (public.admin_get_ticket(pg_temp.t('pay')) ->> 'payment_linked')::boolean
    and public.admin_get_ticket(pg_temp.t('pay')) -> 'payment' = 'null'::jsonb
    and public.admin_get_ticket(pg_temp.t('pay'))::text !~ 'T24-REF|5000'),
  ('admin: cannot list or link payments', pg_temp.code(format('select * from public.admin_list_ticket_payments(%s)', pg_temp.t('pay'))) = '42501'
    and pg_temp.code(format('select public.admin_link_ticket_payment(%s, null)', pg_temp.t('pay'))) = '42501'),
  ('search: number, subject, name, email', pg_temp.seen('TK-' || lpad(pg_temp.t('pay')::text, 5, '0')) = array[pg_temp.t('pay')]
    and pg_temp.seen('paid TWICE') = array[pg_temp.t('pay')] and pg_temp.seen('xena24') = array[pg_temp.t('account')]
    and pg_temp.seen('x24@example') = array[pg_temp.t('account')]),
  ('search: not messages, wildcards are plain', pg_temp.seen('Secretbody24') = '{}' and pg_temp.seen('%') = '{}'),
  ('filters', pg_temp.seen(null, 'open', 'payment', 'high', 'none') = array[pg_temp.t('pay')] and pg_temp.seen(null, 'finished') = '{}'
    and pg_temp.seen(null, 'unfinished', null, 'high') = array[pg_temp.t('pay')] and pg_temp.seen(p_assignee => 'me') = '{}'),
  ('unknown filters', pg_temp.code('select * from public.admin_list_tickets(p_state => ''x'')') = '22023' and pg_temp.code('select * from public.admin_list_tickets(p_sort => ''x'')') = '22023'
    and pg_temp.code('select * from public.admin_list_tickets(p_search => repeat(''x'', 81))') = '22023'),
  ('pages', (select count(*) = 1 and min(total_count) = 3 from public.admin_list_tickets(p_limit => 1, p_offset => 1))),
  ('figures match the lists', (public.admin_support_overview() ->> 'open')::int = cardinality(pg_temp.seen(null, 'open'))
    and (public.admin_support_overview() ->> 'high')::int = cardinality(pg_temp.seen(null, 'unfinished', null, 'high'))
    and (public.admin_support_overview() ->> 'complaints')::int = 1 and (public.admin_support_overview() ->> 'created_now')::int = 3),
  ('filter names only active admins', (select count(*) = 0 from jsonb_array_elements(public.admin_support_overview() -> 'admins') a where a ->> 'id' in ('user_t24O', 'user_t24C'))),
  ('unread for me', (select bool_and(unread) from public.admin_list_tickets()));
select public.admin_mark_ticket_read(pg_temp.t('pay'), 9223372036854775807);
insert into t_results (check_name, ok) values
  ('read by me', (select not unread from public.admin_list_tickets(pg_temp.t('pay')::text)));
select pg_temp.as_user('user_t24B');
insert into t_results (check_name, ok) values
  ('still unread for another admin', (select unread from public.admin_list_tickets(pg_temp.t('pay')::text)));

-- Notes ---------------------------------------------------------------------------------------------
create temp table t_sig on commit drop as select pg_temp.signals('support-customer:user_t24C') as c, pg_temp.signals('support-admin') as a;
select pg_temp.as_user('user_t24F');
insert into t_results (check_name, ok) values
  ('finance adds a note', public.admin_add_ticket_note(pg_temp.t('pay'), 'Secretnote24') > 0),
  ('empty or long note', pg_temp.code(format('select public.admin_add_ticket_note(%s, '' '')', pg_temp.t('pay'))) = '22023'
    and pg_temp.code(format('select public.admin_add_ticket_note(%s, repeat(''x'', 2001))', pg_temp.t('pay'))) = '22023');
select public.admin_assign_ticket(pg_temp.t('pay'), 'user_t24F'), public.admin_set_ticket_priority(pg_temp.t('pay'), 'medium');
insert into t_results (check_name, ok) values
  ('note, assignment and priority: no customer signal', pg_temp.signals('support-customer:user_t24C') = (select c from t_sig)
    and pg_temp.signals('support-admin') = (select a + 3 from t_sig)),
  ('other admins read the note', public.admin_get_ticket(pg_temp.t('pay')) #>> '{notes,0,body}' = 'Secretnote24');
select pg_temp.as_user('user_t24C');
insert into t_results (check_name, ok) values
  ('customer: exactly these fields', (select array_agg(k order by k) from jsonb_object_keys(public.get_my_ticket(pg_temp.t('pay'))) k)
    = array['by_support', 'can_reply', 'category', 'created_at', 'id', 'message_count', 'messages', 'payment_id', 'reply_until', 'status', 'subject', 'worker_name']),
  ('customer: message fields', (select array_agg(k order by k) from jsonb_object_keys(public.get_my_ticket(pg_temp.t('pay')) #> '{messages,0}') k)
    = array['body', 'created_at', 'files', 'id', 'side']),
  ('customer: no trace of notes, admin or priority', public.get_my_ticket(pg_temp.t('pay'))::text !~* 'secretnote24|fikir|user_t24|note|medium');
reset role;
insert into t_results (check_name, ok)
select 'no customer function reads notes: ' || p.proname, p.prosrc !~ 'support_notes'
from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in
  ('create_my_ticket', 'list_my_tickets', 'my_unread_ticket_count', 'get_my_ticket', 'reply_to_my_ticket', 'mark_my_ticket_read', 'support_attachment_keys');

-- Assignment ------------------------------------------------------------------------------------------
insert into t_results (check_name, ok) values
  ('nobody is told about their own assignment', pg_temp.got('ticket_assigned') = '');
select pg_temp.as_user('user_t24S');
set local role authenticated;
select public.admin_assign_ticket(pg_temp.t('worker'), 'user_t24A');
insert into t_results (check_name, ok) values
  ('assigned: only the assignee is told', pg_temp.got('ticket_assigned') = 'A' and pg_temp.rule('ticket_assigned') = 'support/normal'),
  ('assign: finance cannot take a complaint', pg_temp.code(format('select public.admin_assign_ticket(%s, ''user_t24F'')', pg_temp.t('worker'))) = 'DW031'),
  ('assign: turned-off admin or customer', pg_temp.code(format('select public.admin_assign_ticket(%s, ''user_t24O'')', pg_temp.t('worker'))) = 'DW031'
    and pg_temp.code(format('select public.admin_assign_ticket(%s, ''user_t24D'')', pg_temp.t('worker'))) = 'DW031'),
  ('handlers: complaint', (select string_agg(right(id, 1), '' order by id) from public.admin_list_ticket_handlers(pg_temp.t('worker')) where id like 'user_t24%') = 'ABS'),
  ('handlers: payment', (select string_agg(right(id, 1), '' order by id) from public.admin_list_ticket_handlers(pg_temp.t('pay')) where id like 'user_t24%') = 'ABFS'),
  ('assigned to me filter', pg_temp.seen(p_assignee => 'user_t24A') = array[pg_temp.t('worker')]);
reset role;
insert into t_ids (name, id) select 'note', id from private.notifications where ticket_id = pg_temp.t('pay') and kind = 'ticket_created';
set local role authenticated;
select pg_temp.as_user('user_t24F');
insert into t_results (check_name, ok) values ('finance: opens it before', pg_temp.code(format('select public.admin_get_notification(%s)', pg_temp.t('note'))) = 'ok');
select pg_temp.as_user('user_t24S');
select public.admin_set_ticket_category(pg_temp.t('pay'), 'technical');
insert into t_results (check_name, ok) values ('category change unassigns finance', (pg_temp.row('pay')).assignee_id is null);
select pg_temp.as_user('user_t24F');
insert into t_results (check_name, ok) values
  ('finance loses it, in the list and the bell', pg_temp.seen() = '{}' and pg_temp.bell() = '{}'
    and (public.admin_notification_overview() #>> '{categories,support}')::int = 0),
  ('finance: old notification is not found', pg_temp.code(format('select public.admin_get_notification(%s)', pg_temp.t('note'))) = 'P0002');
select pg_temp.as_user('user_t24S');
select public.admin_set_ticket_category(pg_temp.t('pay'), 'payment');
select public.admin_assign_ticket(pg_temp.t('pay'), 'user_t24B');
reset role;
update public.profiles set disabled_at = now() where id = 'user_t24B';
insert into t_results (check_name, ok) values ('turning an admin off unassigns', (pg_temp.row('pay')).assignee_id is null);
update public.profiles set disabled_at = null where id = 'user_t24B';
update public.profiles set role = 'finance_admin' where id = 'user_t24A';
insert into t_results (check_name, ok) values ('a role change unassigns', (pg_temp.row('worker')).assignee_id is null);
update public.profiles set role = 'admin' where id = 'user_t24A';

-- Messages, status and reading ---------------------------------------------------------------------------
select pg_temp.as_user('user_t24A');
set local role authenticated;
select public.admin_reply_to_ticket(pg_temp.t('pay'), 'We are looking', pg_temp.k(30));
insert into t_results (check_name, ok) values
  ('reply twice: one', public.admin_reply_to_ticket(pg_temp.t('pay'), 'We are looking', pg_temp.k(30)) is not null
    and (public.admin_get_ticket(pg_temp.t('pay')) ->> 'message_count')::int = 2),
  ('first reply: in progress', (pg_temp.row('pay')).status = 'in_progress'),
  ('not seen yet', public.admin_get_ticket(pg_temp.t('pay')) ->> 'customer_read'
    = public.admin_get_ticket(pg_temp.t('pay')) #>> '{messages,0,id}'),
  ('admins see who replied', public.admin_get_ticket(pg_temp.t('pay')) #>> '{messages,1,author}' = 'Abel Admin24');
select public.admin_set_ticket_status(pg_temp.t('pay'), 'pending_customer');
select pg_temp.as_user('user_t24C');
insert into t_results (check_name, ok) values
  ('customer: one unread', public.my_unread_ticket_count() = 1 and (select unread = 1 from public.list_my_tickets() where id = pg_temp.t('pay'))),
  ('customer: a reply reached the signal', pg_temp.signals('support-customer:user_t24C') > (select c from t_sig));
select public.mark_my_ticket_read(pg_temp.t('pay'), 9223372036854775807);
insert into t_results (check_name, ok) values ('customer: read', public.my_unread_ticket_count() = 0);
select public.reply_to_my_ticket(pg_temp.t('pay'), 'Here it is', pg_temp.k(31));
insert into t_results (check_name, ok) values
  ('customer reply: open when unassigned', (pg_temp.row('pay')).status = 'open'),
  ('customer reply: told to all who can handle it', pg_temp.got('ticket_customer_replied') = 'ABFS' and pg_temp.rule('ticket_customer_replied') = 'support/normal'),
  ('messages in order', (select array_agg(m ->> 'side') from jsonb_array_elements(public.get_my_ticket(pg_temp.t('pay')) -> 'messages') m) = array['customer', 'support', 'customer']);
select public.reply_to_my_ticket(pg_temp.t('pay'), 'And this', pg_temp.k(32));
insert into t_results (check_name, ok) values ('two replies in an hour: told once', pg_temp.made('ticket_customer_replied') = 1);
select pg_temp.as_user('user_t24A');
insert into t_results (check_name, ok) values
  ('seen', public.admin_get_ticket(pg_temp.t('pay')) ->> 'customer_read' = public.admin_get_ticket(pg_temp.t('pay')) #>> '{messages,3,id}');
select public.admin_assign_ticket(pg_temp.t('pay'), 'user_t24A');
select public.admin_set_ticket_status(pg_temp.t('pay'), 'resolved');
select pg_temp.as_user('user_t24C');
insert into t_results (check_name, ok) values
  ('resolved: may reply for 14 days', (public.get_my_ticket(pg_temp.t('pay')) ->> 'can_reply')::boolean
    and (public.get_my_ticket(pg_temp.t('pay')) ->> 'reply_until')::timestamptz = (pg_temp.row('pay')).resolved_at + interval '14 days');
select public.reply_to_my_ticket(pg_temp.t('pay'), 'Not solved', pg_temp.k(33));
insert into t_results (check_name, ok) values
  ('reply reopens: in progress when assigned', (pg_temp.row('pay')).status = 'in_progress' and (pg_temp.row('pay')).reopened_count = 1 and (pg_temp.row('pay')).resolved_at is null),
  ('reopened: high, to the assignee', pg_temp.rule('ticket_reopened') = 'support/high' and pg_temp.got('ticket_reopened') = 'A');
reset role;

-- Every status change, as each role that may make it
create function pg_temp.move(p_from text, p_to text, p_as text) returns text language plpgsql security definer as $$
begin
  update private.support_tickets set status = p_from, resolved_at = case when p_from = 'resolved' then now() end,
    closed_at = case when p_from = 'closed' then now() end where id = (select id from t_ids where name = 'pay');
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_as, 'role', 'authenticated')::text, true);
  return pg_temp.code(format('select public.admin_set_ticket_status(%s, %L)', (select id from t_ids where name = 'pay'), p_to));
end $$;
insert into t_results (check_name, ok)
select 'status ' || a || ' to ' || b, pg_temp.move(a, b, 'user_t24A') = case
  when a = b then 'ok'
  when a = 'closed' and b = 'open' then '42501'
  when (a, b) in (('open', 'in_progress'), ('open', 'pending_customer'), ('open', 'resolved'), ('open', 'closed'),
    ('in_progress', 'pending_customer'), ('in_progress', 'resolved'), ('in_progress', 'closed'),
    ('pending_customer', 'open'), ('pending_customer', 'in_progress'), ('pending_customer', 'resolved'), ('pending_customer', 'closed'),
    ('resolved', 'open'), ('resolved', 'in_progress'), ('resolved', 'closed')) then 'ok'
  else 'DW029' end
from unnest(array['open', 'in_progress', 'pending_customer', 'resolved', 'closed']) a,
  unnest(array['open', 'in_progress', 'pending_customer', 'resolved', 'closed']) b;
insert into t_results (check_name, ok) values
  ('unknown status', pg_temp.move('open', 'gone', 'user_t24A') = '22023'),
  ('super admin reopens a closed one', pg_temp.move('closed', 'open', 'user_t24S') = 'ok' and (pg_temp.row('pay')).closed_at is null),
  ('put back to closed', pg_temp.move('open', 'closed', 'user_t24A') = 'ok');
select pg_temp.as_user('user_t24A');
set local role authenticated;
insert into t_results (check_name, ok)
select 'closed is read-only: ' || left(q, 40), pg_temp.code(q) = 'DW029' from unnest(array[
  format('select public.admin_reply_to_ticket(%s, ''Hi'', %L)', pg_temp.t('pay'), pg_temp.k(34)),
  format('select public.admin_add_ticket_note(%s, ''Hi'')', pg_temp.t('pay')),
  format('select public.admin_assign_ticket(%s, null)', pg_temp.t('pay')),
  format('select public.admin_set_ticket_priority(%s, ''low'')', pg_temp.t('pay')),
  format('select public.admin_set_ticket_category(%s, ''general'')', pg_temp.t('pay'))]) q;
insert into t_results (check_name, ok) values
  ('admin sees no reopen on closed', not (public.admin_get_ticket(pg_temp.t('pay')) ->> 'can_reopen')::boolean);
select pg_temp.as_user('user_t24C');
insert into t_results (check_name, ok) values
  ('customer cannot reply to a closed one', pg_temp.code(format('select public.reply_to_my_ticket(%s, ''Hi'', %L)', pg_temp.t('pay'), pg_temp.k(35))) = 'DW029'
    and not (public.get_my_ticket(pg_temp.t('pay')) ->> 'can_reply')::boolean);
reset role;
update private.support_tickets set status = 'resolved', closed_at = null, resolved_at = now() - interval '15 days' where id = pg_temp.t('pay');
set local role authenticated;
insert into t_results (check_name, ok) values
  ('day 15: too late', pg_temp.code(format('select public.reply_to_my_ticket(%s, ''Hi'', %L)', pg_temp.t('pay'), pg_temp.k(35))) = 'DW029');
reset role;
update private.support_tickets set resolved_at = now() - interval '13 days' where id = pg_temp.t('pay');
set local role authenticated;
insert into t_results (check_name, ok) values
  ('day 13: reopens', pg_temp.code(format('select public.reply_to_my_ticket(%s, ''Hi'', %L)', pg_temp.t('pay'), pg_temp.k(35))) = 'ok' and (pg_temp.row('pay')).status = 'in_progress');

-- Payment disputes ------------------------------------------------------------------------------------------
select pg_temp.as_user('user_t24F');
insert into t_results (check_name, ok) values
  ('only the customer''s payments are offered', (select array_agg(payment_id order by payment_id) from public.admin_list_ticket_payments(pg_temp.t('pay'))) = array[pg_temp.pay(1), pg_temp.pay(2)]),
  ('someone else''s payment cannot be linked', pg_temp.code(format('select public.admin_link_ticket_payment(%s, %L)', pg_temp.t('pay'), pg_temp.pay(3))) = 'DW033');
select public.admin_link_ticket_payment(pg_temp.t('pay'), pg_temp.pay(2));
insert into t_results (check_name, ok) values
  ('not paid: shown, and no contact', public.admin_get_ticket(pg_temp.t('pay')) #>> '{payment,status}' = 'pending'
    and not (public.admin_get_ticket(pg_temp.t('pay')) #>> '{payment,has_contact}')::boolean),
  ('no ticket function changed any money', pg_temp.money() = (select money from t_before));
reset role;
insert into t_results (check_name, ok)
select 'writes no money: ' || p.proname, p.prosrc !~* '(insert into|update|delete from) public\.(payments|refunds|contact_purchases|worker_contacts)'
from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.proname ~ 'ticket|support';

-- An admin opens one for a customer ----------------------------------------------------------------------------
select pg_temp.as_user('user_t24A');
set local role authenticated;
insert into t_ids (name, id) values ('called', public.admin_create_ticket('user_t24D', 'contact_unlock', 'Phone call', 'As we discussed', pg_temp.k(40)));
insert into t_results (check_name, ok) values
  ('for a customer: sent twice, one', public.admin_create_ticket('user_t24D', 'contact_unlock', 'Phone call', 'As we discussed', pg_temp.k(40)) = pg_temp.t('called')),
  ('for a customer: who opened it', public.admin_get_ticket(pg_temp.t('called')) ->> 'opened_by_admin' = 'Abel Admin24'),
  ('for an admin or a stranger: refused', pg_temp.code(format('select public.admin_create_ticket(''user_t24B'', ''general'', ''Subject'', ''Body'', %L)', pg_temp.k(41))) = 'DW004'
    and pg_temp.code(format('select public.admin_create_ticket(''user_nobody'', ''general'', ''Subject'', ''Body'', %L)', pg_temp.k(41))) = 'P0002');
select pg_temp.as_user('user_t24D');
insert into t_results (check_name, ok) values
  ('the customer sees it, unread and without a name', pg_temp.mine() = array[pg_temp.t('called')] and public.my_unread_ticket_count() = 1
    and (public.get_my_ticket(pg_temp.t('called')) ->> 'by_support')::boolean and public.get_my_ticket(pg_temp.t('called'))::text !~ 'Abel');
-- A customer who became an admin does not handle their own ticket.
reset role;
update public.profiles set role = 'super_admin' where id = 'user_t24D';
set local role authenticated;
insert into t_results (check_name, ok) values
  ('own ticket: not handled by its owner', not pg_temp.t('called') = any (pg_temp.seen())
    and pg_temp.code(format('select public.admin_get_ticket(%s)', pg_temp.t('called'))) = 'P0002'
    and pg_temp.code(format('select public.admin_add_ticket_note(%s, ''x'')', pg_temp.t('called'))) = 'P0002');
reset role;
update public.profiles set role = 'customer' where id = 'user_t24D';

-- Files ------------------------------------------------------------------------------------------------------------
select pg_temp.as_user('user_t24C');
set local role authenticated;
insert into t_results (check_name, ok)
select 'refused file: ' || q, pg_temp.code(format('select * from public.start_support_upload(''a'', %s)', q)) = '22023'
from unnest(array['''image/svg+xml'', 10', '''text/html'', 10', '''application/pdf'', 5242881', '''application/pdf'', 0', 'null, 10']) q;
select pg_temp.start('f' || g, 'application/pdf', E'C:\\docs/..\\re\u202Eceipt' || g || '.exe') from generate_series(1, 5) g;
insert into t_results (check_name, ok) values
  ('not checked yet: cannot be sent', pg_temp.code(format('select public.reply_to_my_ticket(%s, ''File'', %L, %L)', pg_temp.t('pay'), pg_temp.k(50), array[pg_temp.f('f1')])) = 'DW030'),
  ('my upload: keys I did not choose', (select upload_key ~ '^support-uploads/[0-9a-f-]{36}/[0-9a-f]{32}\.pdf$' and object_key ~ '^support/[0-9a-f-]{36}/[0-9a-f]{32}\.pdf$'
    from public.claim_my_support_upload(pg_temp.f('f1')))),
  ('checked only once', not exists (select 1 from public.claim_my_support_upload(pg_temp.f('f1'))));
select pg_temp.as_user('user_t24D');
insert into t_results (check_name, ok) values ('someone else''s upload', not exists (select 1 from public.claim_my_support_upload(pg_temp.f('f2'))));
select public.discard_my_support_upload(pg_temp.f('f1'));
reset role;
select public.finish_support_upload(pg_temp.f('f2'), true);
insert into t_results (check_name, ok) values ('not claimed: cannot be approved', (select status = 'uploading' from private.support_attachments where id = pg_temp.f('f2')));
update private.support_attachments set status = 'checking' where id in (select file from t_ids where name ~ '^f[2-5]$');
select public.finish_support_upload(pg_temp.f('f' || g), true) from generate_series(1, 4) g;
insert into t_results (check_name, ok) values
  ('others cannot discard it', exists (select 1 from private.support_attachments where id = pg_temp.f('f1'))),
  ('clean name with the real ending', (select file_name = 'receipt1.pdf' from private.support_attachments where id = pg_temp.f('f1'))),
  ('checked: the uploaded original is deleted later', exists (select 1 from private.outbox_jobs j join private.support_attachments a on j.payload ->> 'key' = a.upload_key
    where a.id = pg_temp.f('f1') and j.kind = 'r2_delete_private' and j.next_attempt_at > now() + interval '5 minutes'));
select public.finish_support_upload(pg_temp.f('f5'), false);
insert into t_results (check_name, ok) values
  ('failed the check: gone', not exists (select 1 from private.support_attachments where id = pg_temp.f('f5'))
    and exists (select 1 from private.outbox_jobs where payload ->> 'key' like 'support/' || pg_temp.f('f5') || '/%'));
set local role authenticated;
insert into t_results (check_name, ok) values
  ('someone else''s file cannot be sent', pg_temp.code(format('select public.reply_to_my_ticket(%s, ''File'', %L, %L)', pg_temp.t('called'), pg_temp.k(51), array[pg_temp.f('f1')])) = 'DW030');
select pg_temp.as_user('user_t24C');
insert into t_results (check_name, ok) values
  ('four files', pg_temp.code(format('select public.reply_to_my_ticket(%s, ''File'', %L, %L)', pg_temp.t('pay'), pg_temp.k(52), array[pg_temp.f('f1'), pg_temp.f('f2'), pg_temp.f('f3'), pg_temp.f('f4')])) = '22023'),
  ('not sent: no link', not exists (select 1 from public.support_attachment_keys(array[pg_temp.f('f1')])));
select public.reply_to_my_ticket(pg_temp.t('pay'), 'Files', pg_temp.k(53), array[pg_temp.f('f1'), pg_temp.f('f2')]);
insert into t_results (check_name, ok) values
  ('used already', pg_temp.code(format('select public.reply_to_my_ticket(%s, ''File'', %L, %L)', pg_temp.t('pay'), pg_temp.k(54), array[pg_temp.f('f1')])) = 'DW030'),
  ('owner opens it', (select count(*) = 2 from public.support_attachment_keys(array[pg_temp.f('f1'), pg_temp.f('f2')]))),
  ('conversation shows names, never keys', public.get_my_ticket(pg_temp.t('pay'))::text ~ 'receipt1.pdf' and public.get_my_ticket(pg_temp.t('pay'))::text !~ 'support/');
select pg_temp.as_user('user_t24D');
insert into t_results (check_name, ok) values ('another customer cannot open it', not exists (select 1 from public.support_attachment_keys(array[pg_temp.f('f1')])));
select pg_temp.as_user('user_t24F');
insert into t_results (check_name, ok) values ('finance opens it on a payment ticket', (select count(*) = 1 from public.support_attachment_keys(array[pg_temp.f('f1')])));
select pg_temp.as_user('user_t24A');
select public.admin_set_ticket_category(pg_temp.t('pay'), 'account');
select pg_temp.as_user('user_t24F');
insert into t_results (check_name, ok) values ('finance cannot on others', not exists (select 1 from public.support_attachment_keys(array[pg_temp.f('f1')])));
select pg_temp.as_user('user_t24O');
insert into t_results (check_name, ok) values
  ('turned-off admin cannot open it', not exists (select 1 from public.support_attachment_keys(array[pg_temp.f('f1')]))),
  ('turned-off admin cannot upload', pg_temp.code('select * from public.start_support_upload(''a'', ''image/png'', 10)') = '42501');
select pg_temp.as_user('user_t24L');
insert into t_results (check_name, ok) values
  ('30 uploads an hour', (select array_agg(pg_temp.code('select * from public.start_support_upload(''a'', ''image/png'', 10)') order by g) from generate_series(1, 31) g)
    = array_fill('ok'::text, array[30]) || 'PT429'::text);
reset role;

-- Audit log and notifications hold no text --------------------------------------------------------------------------------
insert into t_results (check_name, ok) values
  ('audit log: none of the text', not exists (select 1 from private.audit_events e
    where e.area = 'support' and e::text ~* 'secret|paid twice|worker late|receipt|we are looking')),
  ('audit log: every kind', (select count(distinct kind) = 10 from private.audit_events where area = 'support')),
  ('audit log: old and new values', exists (select 1 from private.audit_events where kind = 'ticket_priority_changed' and details #>> '{changes,priority,to}' = 'medium')),
  ('audit actions are in the support area', private.audit_action_area('admin_reply_to_ticket') = 'support' and private.audit_action_area('admin_link_ticket_payment') = 'support'),
  ('notifications: none of the text', not exists (select 1 from private.notifications n where n::text ~* 'secret|paid twice'));
select pg_temp.as_user('user_t24A');
set local role authenticated;
insert into t_results (check_name, ok) values
  ('audit log: an admin reads support', exists (select 1 from public.admin_list_audit_events(p_area => 'support'))),
  ('notification names its ticket', (select (public.admin_get_notification(n.notification_id) #>> '{ticket,id}')::bigint in (pg_temp.t('pay'), pg_temp.t('worker'), pg_temp.t('account'), pg_temp.t('called'))
    from public.admin_list_notifications(p_category => 'support') n limit 1));
select pg_temp.as_user('user_t24F');
insert into t_results (check_name, ok) values
  ('audit log: finance does not', not exists (select 1 from public.admin_list_audit_events() where area = 'support'));

-- Its own switch, and the older call without it
select pg_temp.as_user('user_t24B');
select public.admin_save_notification_preferences(true, true, true, true, false);
insert into t_results (check_name, ok) values ('switch off', (select not support from public.admin_get_notification_preferences()));
select public.admin_save_notification_preferences(true, true, true, true);
insert into t_results (check_name, ok) values ('an older site leaves it alone', (select not support from public.admin_get_notification_preferences()));
select pg_temp.as_user('user_t24C');
insert into t_ids (name, id) values ('quiet', public.create_my_ticket('technical', 'App is slow', 'Body', pg_temp.k(60)));
insert into t_results (check_name, ok) values ('switched off: not told', pg_temp.got('ticket_created') = 'AS');
insert into t_results (check_name, ok) values
  ('30 replies an hour', (select 'PT429' = any (array_agg(pg_temp.code(format('select public.reply_to_my_ticket(%s, ''Hi'', %L)', pg_temp.t('quiet'), pg_temp.k(200 + g))))) from generate_series(1, 31) g));

-- Missing required two-factor --------------------------------------------------------------------------------------------------
reset role;
update private.platform_settings set require_admin_2fa = true;
select pg_temp.as_user('user_t24A');
set local role authenticated;
insert into t_results (check_name, ok) values
  ('no two-factor: refused', pg_temp.code('select * from public.admin_list_tickets()') = '42501' and not exists (select 1 from public.support_attachment_keys(array[pg_temp.f('f1')])));
reset role;
update private.platform_settings set require_admin_2fa = false;

-- Realtime ------------------------------------------------------------------------------------------------------------------------
insert into t_results (check_name, ok) values
  ('signals are private and empty', (select bool_and(private and payload = '{}'::jsonb) from realtime.messages where topic like 'support-%'));
select pg_temp.as_user('user_t24C'), set_config('realtime.topic', 'support-customer:user_t24C', true);
set local role authenticated;
insert into t_results (check_name, ok) values ('channel: my own', exists (select 1 from realtime.messages)),
  ('channel: cannot send', pg_temp.code('insert into realtime.messages (topic, extension) values (''support-customer:user_t24C'', ''broadcast'')') = '42501');
select set_config('realtime.topic', 'support-customer:user_t24D', true);
insert into t_results (check_name, ok) values ('channel: not another customer''s', not exists (select 1 from realtime.messages));
select set_config('realtime.topic', 'support-admin', true);
insert into t_results (check_name, ok) values ('channel: a customer cannot join the admin one', not exists (select 1 from realtime.messages));
select pg_temp.as_user('user_t24F');
insert into t_results (check_name, ok) values ('channel: finance joins', exists (select 1 from realtime.messages));
select pg_temp.as_user('user_t24O');
insert into t_results (check_name, ok) values ('channel: a turned-off admin cannot', not exists (select 1 from realtime.messages));
reset role;

-- Clean-up ---------------------------------------------------------------------------------------------------------------------------
select pg_temp.as_user('user_t24G');
set local role authenticated;
insert into t_ids (name, id) values ('gone', public.create_my_ticket('general', 'Goodbye', 'Body', pg_temp.k(70)));
select pg_temp.start('unsent', 'image/webp');
reset role;
select pg_temp.as_user(null);
select public.sync_clerk_user('deleted', 'user_t24G', null, null, null);
insert into t_results (check_name, ok) values
  ('deleted account: tickets, files and notifications gone', not exists (select 1 from private.support_tickets where id = pg_temp.t('gone'))
    and not exists (select 1 from private.support_attachments where id = pg_temp.f('unsent'))
    and not exists (select 1 from private.notifications where ticket_id = pg_temp.t('gone'))),
  ('deleted account: file delete queued', exists (select 1 from private.outbox_jobs where payload ->> 'key' like 'support-uploads/' || pg_temp.f('unsent') || '/%')),
  ('deleted account: the log still knows', exists (select 1 from private.audit_events where kind = 'ticket_created' and (details ->> 'ticket')::bigint = pg_temp.t('gone')));

update private.support_tickets set status = 'resolved', resolved_at = now() - interval '13 days' where id = pg_temp.t('worker');
update private.support_tickets set status = 'resolved', resolved_at = now() - interval '15 days' where id = pg_temp.t('account');
update private.support_tickets set status = 'closed', closed_at = now() - interval '11 months' where id = pg_temp.t('called');
update private.support_tickets set status = 'closed', closed_at = now() - interval '13 months' where id = pg_temp.t('pay');
update private.support_attachments set created_at = now() - interval '25 hours' where id = pg_temp.f('f3');
select private.support_housekeeping();
insert into t_results (check_name, ok) values
  ('13 days: still resolved', (pg_temp.row('worker')).status = 'resolved'),
  ('15 days: closed', (pg_temp.row('account')).status = 'closed' and (pg_temp.row('account')).closed_at is not null),
  ('11 months: kept', (pg_temp.row('called')).id is not null),
  ('13 months: deleted with everything', (pg_temp.row('pay')).id is null and not exists (select 1 from private.support_messages where ticket_id = pg_temp.t('pay'))
    and not exists (select 1 from private.support_notes where ticket_id = pg_temp.t('pay')) and not exists (select 1 from private.support_attachments where id = pg_temp.f('f1'))),
  ('13 months: file delete queued', exists (select 1 from private.outbox_jobs where payload ->> 'key' like 'support/' || pg_temp.f('f1') || '/%')),
  ('unsent for a day: gone, newer kept', not exists (select 1 from private.support_attachments where id = pg_temp.f('f3')) and exists (select 1 from private.support_attachments where id = pg_temp.f('f4'))),
  ('payments untouched to the end', pg_temp.money() = (select money from t_before)),
  ('housekeeping is scheduled', exists (select 1 from cron.job where jobname = 'support-housekeeping'));

select check_name, ok from t_results order by ok nulls first, n;

rollback;
