-- Admin customer management (spec 0013), run as one transaction that rolls
-- back. Paste into the SQL editor (or execute_sql): every row must have
-- ok = true.

begin;

create temp table t_results (n serial, check_name text, ok boolean) on commit drop;
grant insert, select on t_results to anon, authenticated, service_role;
grant usage on sequence t_results_n_seq to anon, authenticated, service_role;

-- Fixtures (as the table owner) ---------------------------------------------
-- Joined long before any real customer, so the period counts are exact.
insert into public.profiles (id, full_name, role, email, created_at) values
  ('user_t17S', 'Super S', 'super_admin', 's17@example.test', now()),
  ('user_t17A', 'Admin A', 'admin', 'a17@example.test', now()),
  ('user_t17B', 'Admin B', 'admin', 'b17@example.test', now()),
  ('user_t17F', 'Finance F', 'finance_admin', 'f17@example.test', now()),
  ('user_t17C', 'T17 Chaltu', 'customer', 't17c@example.test', '2001-03-10 10:00+03'),
  ('user_t17D', 'T17 Dawit 50%_off', 'customer', 't17d@example.test', '2001-03-20 10:00+03'),
  ('user_t17E', 'T17 Eden', 'customer', 't17e@example.test', '2001-02-20 10:00+03'),
  ('user_t17G', 'T17 Girma', 'customer', 't17g@example.test', '2001-03-31 23:30+03');

insert into public.categories (slug, name, is_active) values ('t17-cat', 'T17', true);
insert into public.workers (display_name, profession, category_id, location, location_slug, years_experience,
                            unlock_price_santim, is_listed, consent_recorded_at, verification_status)
select 'T17 W' || i, 'Tester', (select id from public.categories where slug = 't17-cat'),
       'Addis Ababa', 'addis-ababa', 4, 5000, true, now(), 'verified'
from generate_series(1, 6) i;
insert into public.worker_contacts (worker_id, phone_e164)
select id, '+25190017000' || right(display_name, 1) from public.workers where display_name like 'T17 W%';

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
  select id from public.workers where display_name = 'T17 W' || p_n
$$;
create function pg_temp.ids(p_search text default 'T17', p_status text default null, p_from date default null,
  p_to date default null, p_activity text default null, p_sort text default null, p_limit integer default 20, p_offset integer default 0)
returns text language sql as $$
  select coalesce(string_agg(right(l.id, 1), '' order by l.ord), '')
  from public.admin_list_customers(p_search, p_status, p_from, p_to, p_activity, p_sort, p_limit, p_offset)
    with ordinality as l(id, customer_number, full_name, email, phone_e164, image_url, created_at, deleted_at,
                         disabled_at, purchase_count, spent_santim, total_count, ord)
$$;
create function pg_temp.events(p_kind text, p_profile text default null) returns bigint language sql security definer as $$
  select count(*) from private.audit_events e
  where e.kind = p_kind and (p_profile is null or e.profile_id = p_profile)
$$;
create function pg_temp.last_event() returns jsonb language sql security definer as $$
  select to_jsonb(e) from private.audit_events e order by e.id desc limit 1
$$;
create function pg_temp.buy(p_user text, p_n integer, p_amount integer, p_mode text default 'live', p_status text default 'succeeded')
returns void language sql as $$
  with pay as (
    insert into public.payments (customer_id, worker_id, amount_santim, provider, provider_reference, status, succeeded_at, mode)
    values (p_user, pg_temp.wid(p_n), p_amount, 'zz', 'ref-0017-' || p_user || p_n, p_status, now(), p_mode) returning id
  )
  insert into public.contact_purchases (customer_id, worker_id, payment_id, price_santim)
  select p_user, pg_temp.wid(p_n), id, p_amount from pay;
$$;
-- C: three live (frequent). D: one live, one test. E: one refunded and revoked.
select pg_temp.buy('user_t17C', 1, 5000), pg_temp.buy('user_t17C', 2, 6000), pg_temp.buy('user_t17C', 3, 7000);
select pg_temp.buy('user_t17D', 1, 90000), pg_temp.buy('user_t17D', 2, 1000000, 'test');
select pg_temp.buy('user_t17E', 1, 5000, 'live', 'refunded');
update public.contact_purchases set revoked_at = now() where customer_id = 'user_t17E';
insert into public.saved_workers (customer_id, worker_id) values ('user_t17C', pg_temp.wid(4)), ('user_t17D', pg_temp.wid(5));

create temp table t_before as
  select (select jsonb_agg(to_jsonb(p) order by p.id) from public.payments p where p.customer_id like 'user_t17%') as pay,
         (select jsonb_agg(to_jsonb(c) order by c.id) from public.contact_purchases c where c.customer_id like 'user_t17%') as buy;

create temp table t_calls (q text) on commit drop;
insert into t_calls values
  ('select * from public.admin_list_customers()'),
  ('select * from public.admin_customer_stats(''2001-03-01'', ''2001-03-31'')'),
  ('select * from public.admin_get_customer(''user_t17C'')'),
  ('select * from public.admin_list_customer_contacts(''user_t17C'')'),
  ('select * from public.admin_list_customer_favorites(''user_t17C'')'),
  ('select * from public.admin_list_customer_activity(''user_t17C'')'),
  ('select public.admin_update_customer(''user_t17C'', ''X'', null)'),
  ('select public.admin_set_customer_disabled(''user_t17C'', true, ''x'')'),
  ('select public.admin_set_customer_disabled(''user_t17C'', false)'),
  ('select * from public.admin_list_customer_notes(''user_t17C'')'),
  ('select public.admin_add_customer_note(''user_t17C'', ''x'')'),
  ('select public.admin_delete_customer_note(1)'),
  ('select * from public.admin_list_message_templates()'),
  ('select * from public.admin_list_customer_messages(''user_t17C'')'),
  ('select public.admin_send_customer_message(''user_t17C'', ''check_details'')'),
  ('select public.admin_export_customers()');
create temp table t_never (q text) on commit drop;
insert into t_never values
  ('select * from public.customer_notes'), ('select * from public.customer_messages'), ('select * from public.message_templates'),
  ('insert into public.customer_notes (customer_id, body) values (''user_t17C'', ''x'')'),
  ('insert into public.customer_messages (customer_id, template_key, title, body) values (''user_t17C'', ''check_details'', ''x'', ''x'')'),
  ('update public.customer_messages set read_at = now()'), ('delete from public.customer_notes'),
  ('update public.message_templates set body = ''x'''),
  ('update public.profiles set phone_e164 = null'), ('update public.profiles set image_url = null'),
  ('update public.profiles set disabled_at = null'), ('update public.profiles set role = ''super_admin'''),
  ('update public.profiles set email = ''x@example.test'''),
  ('select customer_number from public.profiles'), ('select disabled_reason from public.profiles'),
  ('select * from private.find_customers(null, null, null, null, null, null, true)'),
  ('select private.lock_customer(''user_t17C'')'), ('select private.refuse_if_suspended()'),
  ('select public.sync_clerk_user(''updated'', ''user_t17C'', ''x@y.z'', ''X'', 1, null)');
grant select on t_calls, t_never, t_before to anon, authenticated;

-- Who may call what -------------------------------------------------------------
set local role anon;
select pg_temp.as_user(null);
insert into t_results (check_name, ok) select 'signed out: ' || q, pg_temp.code(q) = '42501' from t_calls;
insert into t_results (check_name, ok) select 'signed out: ' || q, pg_temp.code(q) = '42501' from t_never;
insert into t_results (check_name, ok) values
  ('signed out: set_my_phone', pg_temp.code('select public.set_my_phone(null)') = '42501'),
  ('signed out: list_my_messages', pg_temp.code('select * from public.list_my_messages()') = '42501'),
  ('signed out: mark_my_message_read', pg_temp.code('select public.mark_my_message_read(gen_random_uuid())') = '42501');
set local role authenticated;
select pg_temp.as_user('user_t17D');
insert into t_results (check_name, ok) select 'customer: ' || q, pg_temp.code(q) = '42501' from t_calls;
insert into t_results (check_name, ok) select 'customer: ' || q, pg_temp.code(q) = '42501' from t_never;
select pg_temp.as_user('user_t17F');
insert into t_results (check_name, ok) select 'finance admin: ' || q, pg_temp.code(q) = '42501' from t_calls;
select pg_temp.as_user('user_t17S');
insert into t_results (check_name, ok) select 'super admin, directly: ' || q, pg_temp.code(q) = '42501' from t_never;

-- Phone and isolation ---------------------------------------------------------------
select pg_temp.as_user('user_t17C');
insert into t_results (check_name, ok) values
  ('phone: saved', public.set_my_phone(' +251911170001 ') = '+251911170001');
insert into t_results (check_name, ok) values
  ('phone: owner reads it', (select phone_e164 = '+251911170001' from public.profiles where id = 'user_t17C')),
  ('phone: bad number refused', pg_temp.code('select public.set_my_phone(''0911'')') = 'DW003');
insert into t_results (check_name, ok) values
  ('audit: own phone change names the field only',
    (select e ->> 'kind' = 'customer_details_changed' and e ->> 'actor_id' = 'user_t17C'
        and e -> 'details' = '{"changed": ["phone"]}'::jsonb from pg_temp.last_event() e));
select pg_temp.as_user('user_t17D');
insert into t_results (check_name, ok) values
  ('isolation: only own profile', (select count(*) = 1 and min(id) = 'user_t17D' from public.profiles)),
  ('isolation: only own payments', (select count(*) = 2 and bool_and(customer_id = 'user_t17D') from public.payments)),
  ('isolation: only own purchases', (select count(*) = 2 and bool_and(customer_id = 'user_t17D') from public.contact_purchases)),
  ('isolation: only own favourites', (select count(*) = 1 and bool_and(customer_id = 'user_t17D') from public.saved_workers)),
  ('isolation: an unbought phone stays hidden', (select phone_e164 is null from public.get_worker_contact(pg_temp.wid(3))));
update public.profiles set full_name = 'Hacked' where id = 'user_t17C';
reset role;
insert into t_results (check_name, ok) values
  ('isolation: cannot rename someone else', (select full_name = 'T17 Chaltu' from public.profiles where id = 'user_t17C'));

-- Lists and figures ---------------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user('user_t17A');
insert into t_results (check_name, ok) values
  ('list: newest first', pg_temp.ids() = 'GDCE'),
  ('list: oldest', pg_temp.ids(p_sort => 'oldest') = 'ECDG'),
  ('list: name', pg_temp.ids(p_sort => 'name') = 'CDEG'),
  ('list: purchases', pg_temp.ids(p_sort => 'purchases') = 'CDGE'),
  ('list: unknown sort', pg_temp.ids(p_sort => 'x') = 'GDCE'),
  ('list: pages', pg_temp.ids(p_limit => 2, p_offset => 2) = 'CE'),
  ('list: total is not the page', (select min(total_count) = 4 from public.admin_list_customers('T17', p_limit => 1))),
  ('list: no admins', pg_temp.ids('17@example') = ''),
  ('search: email', pg_temp.ids('T17E@example') = 'E'),
  ('search: local phone', pg_temp.ids('0911 17 00 01') = 'C'),
  ('search: international phone', pg_temp.ids('+251911170001') = 'C'),
  ('search: customer number', pg_temp.ids((select 'cu' || lpad(customer_number::text, 5, '0')
     from public.admin_get_customer('user_t17D'))) = 'D'),
  ('search: percent and underscore are text', pg_temp.ids('50%_off') = 'D' and pg_temp.ids('T17%Eden') = ''),
  ('filter: joined, to the end of the Ethiopian day', pg_temp.ids(p_from => '2001-03-20', p_to => '2001-03-31') = 'GD'),
  ('filter: joined before midnight', pg_temp.ids(p_to => '2001-03-30') = 'DCE'),
  ('filter: none bought (revoked is not bought)', pg_temp.ids(p_activity => 'none') = 'GE'),
  ('filter: bought', pg_temp.ids(p_activity => 'bought') = 'DC'),
  ('filter: frequent', pg_temp.ids(p_activity => 'frequent') = 'C'),
  ('stats: new and previous period', (select current_count = 3 and previous_count = 1 and frequent_min = 3
     from public.admin_customer_stats('2001-03-01', '2001-03-31'))),
  ('stats: bad range', pg_temp.code('select * from public.admin_customer_stats(''2001-03-02'', ''2001-03-01'')') = '22023'),
  ('stats: null range', pg_temp.code('select * from public.admin_customer_stats(null, null)') = '22023');
reset role;
insert into t_results (check_name, ok) select 'stats: totals match the tables',
  s.total = (select count(*) from public.profiles where role = 'customer' and deleted_at is null)
  and s.active = (select count(*) from public.profiles where role = 'customer' and deleted_at is null and disabled_at is null)
  and s.frequent >= 1
from (select pg_temp.as_user('user_t17A')) a, public.admin_customer_stats('2001-03-01', '2001-03-31') s;

-- Money ------------------------------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user('user_t17A');
insert into t_results (check_name, ok) values
  ('admin: no spending in the list', (select bool_and(spent_santim is null) from public.admin_list_customers('T17'))),
  ('admin: spent sort reveals nothing', pg_temp.ids(p_sort => 'spent') = pg_temp.ids()),
  ('admin: no spending in details', (select paid_santim is null and purchase_count = 3 and saved_count = 1 from public.admin_get_customer('user_t17C'))),
  ('admin: no price or payment in contacts', (select count(*) = 3 and bool_and(price_santim is null and payment_id is null)
     from public.admin_list_customer_contacts('user_t17C'))),
  ('admin: no finance events or amounts', (select bool_and(amount_santim is null and kind not like 'payment%')
     and count(*) filter (where kind = 'contact_purchased') = 3 and count(*) filter (where kind = 'favorite_added') = 1
     from public.admin_list_customer_activity('user_t17C'))),
  ('admin: no payments', pg_temp.code('select * from public.admin_list_customer_payments(''user_t17C'')') = '42501'),
  ('admin: no amounts in the export', (select bool_and(r ->> 'spent_santim' is null) from jsonb_array_elements(public.admin_export_customers('T17')) r));
select pg_temp.as_user('user_t17S');
insert into t_results (check_name, ok) values
  ('super: spent sort, test and refunded money left out', pg_temp.ids(p_sort => 'spent') = 'DCGE'),
  ('super: spending', (select paid_santim = 18000 from public.admin_get_customer('user_t17C'))),
  ('super: test money is not spending', (select paid_santim = 90000 from public.admin_get_customer('user_t17D'))),
  ('super: refunded is not spending', (select paid_santim = 0 and purchase_count = 0 from public.admin_get_customer('user_t17E'))),
  ('super: removed access is shown', (select revoked_at is not null and price_santim = 5000 from public.admin_list_customer_contacts('user_t17E'))),
  ('super: finance events', (select count(*) filter (where kind = 'payment_confirmed' and amount_santim is not null) = 3
     from public.admin_list_customer_activity('user_t17C'))),
  ('super: payments', (select count(*) = 3 from public.admin_list_customer_payments('user_t17C'))),
  ('favourites', (select worker_name = 'T17 W4' from public.admin_list_customer_favorites('user_t17C'))),
  ('an admin account is not a customer', (select count(*) = 0 from public.admin_get_customer('user_t17A'))
     and (select count(*) = 0 from public.admin_list_customer_activity('user_t17A')));

-- Editing --------------------------------------------------------------------------------------
select pg_temp.as_user('user_t17A');
select public.admin_update_customer('user_t17G', '  T17   Girma B ', '+251911170009');
insert into t_results (check_name, ok) values
  ('edit: saved and tidied', (select full_name = 'T17 Girma B' and phone_e164 = '+251911170009' from public.admin_get_customer('user_t17G'))),
  ('audit: edit', (select e ->> 'actor_id' = 'user_t17A' and e -> 'details' -> 'changed' = '["name", "phone"]'::jsonb from pg_temp.last_event() e)),
  ('edit: empty name', pg_temp.code('select public.admin_update_customer(''user_t17G'', ''  '', null)') = '22023'),
  ('edit: bad phone', pg_temp.code('select public.admin_update_customer(''user_t17G'', ''G'', ''12'')') = 'DW003'),
  ('edit: an admin account', pg_temp.code('select public.admin_update_customer(''user_t17B'', ''G'', null)') = 'DW004'),
  ('edit: unknown', pg_temp.code('select public.admin_update_customer(''user_nobody'', ''G'', null)') = 'P0002');

-- Suspending --------------------------------------------------------------------------------------
reset role;
insert into public.payment_providers (code, name, mode, is_enabled) values ('zz_live', 'Live', 'live', true);
set local role authenticated;
select pg_temp.as_user('user_t17C');
create temp table t_open as select * from public.create_contact_payment(pg_temp.wid(5), 'zz_live', 5000);
select pg_temp.as_user('user_t17A');
insert into t_results (check_name, ok) values
  ('suspend: needs a reason', pg_temp.code('select public.admin_set_customer_disabled(''user_t17C'', true, ''  '')') = 'DW012'),
  ('suspend: never an admin', pg_temp.code('select public.admin_set_customer_disabled(''user_t17A'', true, ''x'')') = 'DW004'
     and pg_temp.code('select public.admin_set_customer_disabled(''user_t17S'', true, ''x'')') = 'DW004');
insert into t_results (check_name, ok) values
  ('suspend: done', public.admin_set_customer_disabled('user_t17C', true, 'Secret fraud reason') is not null);
insert into t_results (check_name, ok) values
  ('audit: suspended, without the reason', (select e ->> 'kind' = 'customer_disabled' and e ->> 'actor_id' = 'user_t17A'
     and e::text not like '%fraud%' from pg_temp.last_event() e)),
  ('suspend: who and why', (select disabled_by_name = 'Admin A' and disabled_reason = 'Secret fraud reason' from public.admin_get_customer('user_t17C'))),
  ('filter: suspended', pg_temp.ids(p_status => 'suspended') = 'C' and pg_temp.ids(p_status => 'disabled') = 'C'),
  ('filter: active', pg_temp.ids(p_status => 'active') = 'GDE');
select pg_temp.as_user('user_t17C');
insert into t_results (check_name, ok) values
  ('suspended: sees it', (select disabled_at is not null from public.profiles where id = 'user_t17C')),
  ('suspended: unlock refused', (select status = 'account_disabled' from public.start_contact_unlock(pg_temp.wid(6)))),
  ('suspended: payment refused', (select status = 'account_disabled' from public.create_contact_payment(pg_temp.wid(6), 'zz_live', 5000))),
  ('suspended: favourite refused', pg_temp.code('select public.save_worker(pg_temp.wid(6))') = 'DW015'),
  ('suspended: phone refused', pg_temp.code('select public.set_my_phone(null)') = 'DW015'),
  ('suspended: name refused', pg_temp.code('update public.profiles set full_name = ''x'' where id = ''user_t17C''') = '42501'),
  ('suspended: cannot lift it', pg_temp.code('select public.admin_set_customer_disabled(''user_t17C'', false)') = '42501'),
  ('suspended: still reads a bought contact', (select status = 'unlocked' and phone_e164 = '+251900170001' from public.get_worker_contact(pg_temp.wid(1)))),
  ('suspended: lists all bought contacts', (select count(*) = 3 and bool_and(phone_e164 is not null) from public.list_my_contacts())),
  ('suspended: an unbought contact stays hidden', (select phone_e164 is null from public.get_worker_contact(pg_temp.wid(6)))),
  ('suspended: reads purchases', (select count(*) >= 3 from public.list_my_purchases())),
  ('suspended: may remove a favourite', public.unsave_worker(pg_temp.wid(4)));

-- A payment opened before the suspension was paid for, so it still counts, once.
reset role;
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
reset role;
grant select on t_open to service_role;
insert into t_results (check_name, ok) select 'open payment: recorded while suspended',
  public.record_verified_payment('zz_live', p.provider_reference, 'tx-17', 5000, 'ETB', 'live') in ('recorded', 'already_recorded')
from public.payments p where p.customer_id = 'user_t17C' and p.worker_id = pg_temp.wid(5);
select public.record_verified_payment('zz_live', p.provider_reference, 'tx-17', 5000, 'ETB', 'live')
from public.payments p where p.customer_id = 'user_t17C' and p.worker_id = pg_temp.wid(5);
insert into t_results (check_name, ok) values
  ('open payment: paid twice is one purchase', (select count(*) = 1 from public.contact_purchases
     where customer_id = 'user_t17C' and worker_id = pg_temp.wid(5)));

set local role authenticated;
select pg_temp.as_user('user_t17B');
insert into t_results (check_name, ok) values
  ('restore', public.admin_set_customer_disabled('user_t17C', false) is null);
insert into t_results (check_name, ok) values
  ('restore: reason cleared', (select disabled_at is null and disabled_reason is null and disabled_by_name is null from public.admin_get_customer('user_t17C'))),
  ('audit: restored', (select e ->> 'kind' = 'customer_enabled' and e ->> 'actor_id' = 'user_t17B' from pg_temp.last_event() e));
select pg_temp.as_user('user_t17C');
insert into t_results (check_name, ok) values
  ('restored: favourite works', public.save_worker(pg_temp.wid(6))),
  ('restored: unlock works', (select status <> 'account_disabled' from public.start_contact_unlock(pg_temp.wid(6)))),
  ('restored: name works', pg_temp.code('update public.profiles set full_name = ''T17 Chaltu K'' where id = ''user_t17C''') = 'ok');
reset role;
insert into t_results (check_name, ok) select 'suspend and restore change no payment or purchase',
  b.pay = (select jsonb_agg(to_jsonb(p) order by p.id) from public.payments p
            where p.customer_id like 'user_t17%' and p.provider = 'zz')
  and b.buy = (select jsonb_agg(to_jsonb(c) order by c.id) from public.contact_purchases c
            where c.customer_id like 'user_t17%' and c.worker_id <> pg_temp.wid(5))
from t_before b;

-- Notes ---------------------------------------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user('user_t17A');
create temp table t_note as select public.admin_add_customer_note('user_t17C', E'  Called about a private matter\n') as id;
insert into t_results (check_name, ok) values
  ('note: listed for the author', (select body = 'Called about a private matter' and author_name = 'Admin A' and can_delete
     from public.admin_list_customer_notes('user_t17C'))),
  ('audit: note without its text', (select e ->> 'kind' = 'customer_note_added' and e::text not like '%private matter%' from pg_temp.last_event() e)),
  ('note: empty', pg_temp.code('select public.admin_add_customer_note(''user_t17C'', E'' \n '')') = '22023'),
  ('note: too long', pg_temp.code('select public.admin_add_customer_note(''user_t17C'', repeat(''x'', 1001))') = '22023');
select pg_temp.as_user('user_t17B');
insert into t_results (check_name, ok) values
  ('note: another admin reads, cannot delete', (select not can_delete from public.admin_list_customer_notes('user_t17C'))
     and pg_temp.code('select public.admin_delete_customer_note((select id from t_note))') = '42501');
select pg_temp.as_user('user_t17S');
insert into t_results (check_name, ok) values
  ('note: super admin deletes', pg_temp.code('select public.admin_delete_customer_note((select id from t_note))') = 'ok'),
  ('note: already gone', pg_temp.code('select public.admin_delete_customer_note((select id from t_note))') = 'P0002');
insert into t_results (check_name, ok) values ('audit: note deleted', pg_temp.last_event() ->> 'kind' = 'customer_note_deleted');

-- Messages --------------------------------------------------------------------------------------------
select pg_temp.as_user('user_t17A');
insert into t_results (check_name, ok) values
  ('templates: the four approved texts', (select array_agg(key) = array['check_details', 'payment_review', 'refund_recorded', 'account_restored']
     from public.admin_list_message_templates())),
  ('message: unknown template', pg_temp.code('select public.admin_send_customer_message(''user_t17C'', ''hello'')') = '22023');
create temp table t_msg as select public.admin_send_customer_message('user_t17C', 'check_details') as id;
insert into t_results (check_name, ok) values
  ('audit: message', (select e ->> 'kind' = 'customer_message_sent' and e -> 'details' = '{"template": "check_details"}'::jsonb from pg_temp.last_event() e));
select public.admin_send_customer_message('user_t17C', 'check_details') from generate_series(1, 4);
insert into t_results (check_name, ok) values
  ('message: the sixth in a day is refused', pg_temp.code('select public.admin_send_customer_message(''user_t17C'', ''check_details'')') = 'PT429'),
  ('message: the limit is per customer', pg_temp.code('select public.admin_send_customer_message(''user_t17D'', ''check_details'')') = 'ok');
grant select on t_msg to authenticated;
select pg_temp.as_user('user_t17D');
insert into t_results (check_name, ok) values
  ('message: customers see only their own', (select count(*) = 1 from public.list_my_messages())),
  ('message: cannot mark someone else''s', pg_temp.code('select public.mark_my_message_read((select id from t_msg))') = 'P0002');
select pg_temp.as_user('user_t17C');
select public.mark_my_message_read((select id from t_msg));
insert into t_results (check_name, ok) values
  ('message: read', (select count(*) filter (where read_at is not null) = 1 and count(*) = 5 from public.list_my_messages()));
select pg_temp.as_user('user_t17A');
insert into t_results (check_name, ok) values
  ('message: the admin sees it was read', (select count(*) filter (where read_at is not null) = 1 from public.admin_list_customer_messages('user_t17C')));

-- Export ------------------------------------------------------------------------------------------------
select pg_temp.as_user('user_t17B');
insert into t_results (check_name, ok) select 'export: filters, fields and no ids or images',
  jsonb_array_length(x) = 2 and (x -> 0 ->> 'customer_number') is not null and not (x -> 0 ? 'id') and not (x -> 0 ? 'image_url')
from (select public.admin_export_customers('T17', p_activity => 'bought') as x) s;
insert into t_results (check_name, ok) values
  ('audit: export with its row count', (select e ->> 'kind' = 'customers_exported' and e -> 'details' = '{"rows": 2}'::jsonb
     and e ->> 'actor_id' = 'user_t17B' from pg_temp.last_event() e)),
  ('export: chosen rows', jsonb_array_length(public.admin_export_customers(p_ids => array['user_t17C', 'user_t17A'])) = 1),
  ('export: no chosen rows', pg_temp.code('select public.admin_export_customers(p_ids => ''{}'')') = '22023');
select public.admin_export_customers('T17') from generate_series(1, 8);
insert into t_results (check_name, ok) values
  ('export: 10 an hour', pg_temp.code('select public.admin_export_customers(''T17'')') = 'PT429');

-- Clerk ---------------------------------------------------------------------------------------------------
select pg_temp.as_user('user_t17A');
select public.admin_add_customer_note('user_t17C', 'Another note');
select public.admin_set_customer_disabled('user_t17C', true, 'Personal reason');
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
select public.sync_clerk_user('updated', 'user_t17D', 't17d@example.test', 'D', 5, 'https://img.clerk.com/abc');
select public.sync_clerk_user('updated', 'user_t17E', 't17e@example.test', 'E', 5, 'https://evil.example/x.png');
select public.sync_clerk_user('updated', 'user_t17G', 't17g@example.test', 'G', 5);
select public.sync_clerk_user('deleted', 'user_t17C', null, null, 6);
reset role;
insert into t_results (check_name, ok) values
  ('clerk: image kept', (select image_url = 'https://img.clerk.com/abc' from public.profiles where id = 'user_t17D')),
  ('clerk: other hosts dropped', (select image_url is null from public.profiles where id = 'user_t17E')),
  ('clerk: the webhook that is live today still works', (select clerk_updated_at = 5 from public.profiles where id = 'user_t17G')),
  ('clerk: webhook changes are not logged as edits', pg_temp.events('customer_details_changed', 'user_t17D') = 0),
  ('deleted: personal details are gone', (select full_name = '' and email is null and phone_e164 is null and image_url is null
     and disabled_reason is null and deleted_at is not null from public.profiles where id = 'user_t17C')),
  ('deleted: notes and messages are gone', not exists (select 1 from public.customer_notes where customer_id = 'user_t17C')
     and not exists (select 1 from public.customer_messages where customer_id = 'user_t17C')),
  ('deleted: purchases and payments stay', (select count(*) = 4 from public.contact_purchases where customer_id = 'user_t17C')
     and (select count(*) = 4 from public.payments where customer_id = 'user_t17C')),
  ('audit: no personal text anywhere', not exists (select 1 from private.audit_events
     where details::text ~* 'chaltu|girma|fraud|personal|\+251|example\.test'));
set local role authenticated;
select pg_temp.as_user('user_t17A');
insert into t_results (check_name, ok) values
  ('deleted: left out of the list, found with the filter', pg_temp.ids() = 'GDE'
     and (select count(*) = 1 from public.admin_list_customers(p_status => 'deleted', p_activity => 'frequent', p_joined_to => '2001-12-31'))),
  ('deleted: still viewable', (select deleted_at is not null and purchase_count = 4 from public.admin_get_customer('user_t17C'))),
  ('deleted: cannot be edited', pg_temp.code('select public.admin_update_customer(''user_t17C'', ''X'', null)') = 'DW016'),
  ('deleted: cannot be suspended or messaged', pg_temp.code('select public.admin_set_customer_disabled(''user_t17C'', true, ''x'')') = 'DW016'
     and pg_temp.code('select public.admin_send_customer_message(''user_t17C'', ''check_details'')') = 'DW016');

-- Page views use up no customer numbers ---------------------------------------------------------------------
select pg_temp.as_user('user_t17New1');
select public.ensure_profile(), public.ensure_profile() from generate_series(1, 5);
select pg_temp.as_user('user_t17New2');
select public.ensure_profile();
reset role;
insert into t_results (check_name, ok) values
  ('numbers: no gaps from page views', (select max(customer_number) - min(customer_number) = 1
     from public.profiles where id in ('user_t17New1', 'user_t17New2')));

select check_name, ok from t_results order by ok nulls first, n;

rollback;
