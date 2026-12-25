-- Admin settings (spec 0016), run as one transaction that rolls back.
-- Paste into the SQL editor (or execute_sql): every row must have ok = true.

begin;

create temp table t_results (n serial, check_name text, ok boolean) on commit drop;
grant insert, select on t_results to anon, authenticated, service_role;
grant usage on sequence t_results_n_seq to anon, authenticated, service_role;

-- Fixtures (as the table owner) ---------------------------------------------
insert into public.profiles (id, full_name, role, email, deleted_at, disabled_at) values
  ('user_t20S', 'Super S', 'super_admin', 's20@example.test', null, null),
  ('user_t20Z', 'Super Z', 'super_admin', 'z20@example.test', null, null),
  ('user_t20A', 'Admin A', 'admin', 'a20@example.test', null, null),
  ('user_t20F', 'Finance F', 'finance_admin', 'f20@example.test', null, null),
  ('user_t20C', 'Customer C', 'customer', 'c20@example.test', null, null),
  ('user_t20D', 'Customer D', 'customer', 'd20@example.test', null, null),
  ('user_t20N', 'New Admin', 'customer', 'n20@example.test', null, null),
  ('user_t20X', 'Suspended X', 'customer', 'x20@example.test', null, now()),
  ('user_t20G', '', 'customer', null, now(), null);
insert into public.categories (id, slug, name, sort_order) values
  ('00000000-0000-4000-8000-0000000020a1', 't20-a', 'T20 A', 910),
  ('00000000-0000-4000-8000-0000000020a2', 't20-b', 'T20 B', 920);
insert into public.workers (id, display_name, profession, category_id, location, location_slug, years_experience,
  unlock_price_santim, is_listed, consent_recorded_at, verification_status)
select ('00000000-0000-4000-8000-0000000020b' || g)::uuid, 'T20 W' || g, 'Tester', '00000000-0000-4000-8000-0000000020a1',
  'Addis Ababa', 'addis-ababa', 3, 5000, true, now(), 'verified' from generate_series(1, 4) g;
insert into public.worker_contacts (worker_id, phone_e164)
select ('00000000-0000-4000-8000-0000000020b' || g)::uuid, '+25190000200' || g from generate_series(1, 4) g;
insert into public.payment_providers (code, name, mode, is_enabled) values
  ('zz_on', 'ZZ On', 'live', true), ('zz_new', 'ZZ New', 'test', false);

create function pg_temp.w(p_n integer) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000020b' || p_n)::uuid $$;
create function pg_temp.cat(p_n integer) returns uuid language sql as $$
  select ('00000000-0000-4000-8000-0000000020a' || p_n)::uuid $$;
-- fva as Clerk sends it; null leaves it out.
create function pg_temp.as_user(p_id text, p_fva jsonb default null) returns void language sql as $$
  select set_config('request.jwt.claims', case when p_id is null then '{"role":"anon"}'
    else (jsonb_build_object('sub', p_id, 'role', 'authenticated')
      || case when p_fva is null then '{}'::jsonb else jsonb_build_object('fva', p_fva) end)::text end, true) $$;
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
create function pg_temp.setting(p_name text) returns text language sql security definer as $$
  select to_jsonb(s) ->> p_name from private.platform_settings s $$;
create function pg_temp.person(p_id text) returns jsonb language sql security definer as $$
  select to_jsonb(p) from public.profiles p where id = p_id $$;
create function pg_temp.queued(p_key text) returns boolean language sql security definer as $$
  select exists (select 1 from private.outbox_jobs where kind = 'r2_delete_public' and payload ->> 'key' = p_key) $$;

-- Who may call what: every function, for every kind of caller ----------------------
create temp table t_calls (allowed text[], q text) on commit drop;
grant select on t_calls to anon, authenticated;
insert into t_calls values
  ('{S}', 'select * from public.admin_get_settings()'),
  ('{S}', 'select public.admin_save_general(''x'', ''x'', null, null, -1)'),
  ('{S}', 'select public.admin_set_maintenance(null, '''')'),
  ('{S}', 'select public.admin_set_brand_image(''nope'', null)'),
  ('{S,A}', 'select * from public.admin_get_price_rules()'),
  ('{S}', 'select public.admin_save_price_rules(null, 100, 200, -1)'),
  ('{S}', 'select * from public.admin_list_price_history()'),
  ('{S}', 'select * from public.admin_list_admins()'),
  ('{S}', 'select * from public.admin_role_permissions()'),
  ('{S}', 'select public.admin_grant_role(''nobody@example.test'', ''admin'')'),
  ('{S}', 'select public.admin_update_admin(''user_none'', ''x'', ''admin'')'),
  ('{S}', 'select public.admin_remove_admin(''user_none'')'),
  ('{S}', 'select public.admin_set_admin_active(''user_none'', false)'),
  ('{S}', 'select public.admin_record_sign_out(''user_none'')'),
  ('{S}', 'select public.admin_set_require_2fa(null)'),
  ('{S,A}', 'select public.admin_reorder_categories(''{}'')'),
  ('{S,A}', 'select public.admin_reorder_subcategories(gen_random_uuid(), ''{}'')'),
  ('{S,A}', 'select * from public.admin_category_usage()'),
  ('{S,A}', 'insert into public.subcategories (category_id, name) values (gen_random_uuid(), ''X'')'),
  ('{S,F}', 'select * from public.admin_provider_status()'),
  ('{S}', 'select public.admin_set_payment_provider(''none'', false, ''live'')'),
  ('{S,A,F}', 'select * from public.admin_list_alerts()'),
  ('{S,A,F}', 'select public.admin_mark_alerts_seen(''2001-01-01'')'),
  ('{S,A,F}', 'select * from public.admin_get_alert_settings()'),
  ('{S,A,F}', 'select public.admin_save_alert_settings(null, true, true, true)'),
  ('{S}', 'select public.admin_system_status()'),
  ('{S}', 'select public.admin_retry_job(-1)');
create temp table t_never (q text) on commit drop;
grant select on t_never to anon, authenticated;
insert into t_never values
  ('select * from private.platform_settings'),
  ('update private.platform_settings set require_admin_2fa = false where id'),
  ('select * from private.admin_alert_settings'),
  ('select * from private.my_admin_state()'),
  ('select private.lock_admins()'),
  ('select subcategory_id from public.workers'),
  ('update public.payment_providers set is_enabled = true where code = ''zz_new'''),
  ('update public.profiles set role = ''super_admin'' where id = ''user_t20C''');

set local role anon;
select pg_temp.as_user(null);
insert into t_results (check_name, ok) select 'signed out: ' || q, pg_temp.code(q) = '42501' from t_calls;
insert into t_results (check_name, ok) select 'signed out: ' || q, pg_temp.code(q) = '42501' from t_never;
insert into t_results (check_name, ok) values
  ('signed out: subcategories are not public', pg_temp.code('select * from public.subcategories') = '42501'),
  ('signed out: reads the public settings', (select name = 'Digital Workers' and not maintenance_on and logo_key is null from public.get_public_settings())),
  ('public settings: nothing private in them', (select (to_jsonb(s) - array['name', 'description', 'support_email', 'support_phone', 'logo_key',
     'logo_dark_key', 'favicon_key', 'maintenance_on', 'maintenance_message']) = '{}' from public.get_public_settings() s));

set local role authenticated;
create function pg_temp.check_role(p_letter text) returns void language plpgsql as $$
begin
  insert into t_results (check_name, ok)
  select p_letter || ': ' || c.q, (pg_temp.code(c.q) = '42501') = not (p_letter = any (c.allowed)) from t_calls c;
  insert into t_results (check_name, ok) select p_letter || ' never: ' || q, pg_temp.code(q) = '42501' from t_never;
end $$;
select pg_temp.as_user('user_t20C');
select pg_temp.check_role('C');
insert into t_results (check_name, ok) values ('customer: sees no subcategories', (select count(*) = 0 from public.subcategories));
select pg_temp.as_user('user_t20A');
select pg_temp.check_role('A');
select pg_temp.as_user('user_t20F');
select pg_temp.check_role('F');
select pg_temp.as_user('user_t20S');
select pg_temp.check_role('S');
insert into t_results (check_name, ok) values
  ('super: has settings', public.has_admin_permission('settings')),
  ('super: access row', (select blocked is null and permissions = array['workers','customers','finance','roles','settings'] from public.get_my_admin_access()));

-- General settings ----------------------------------------------------------------------
select public.admin_save_general('  New   Name ', 'About us', ' Help@Example.test ', '+251911000000', pg_temp.setting('general_version')::integer);
insert into t_results (check_name, ok) values
  ('general: saved and tidied', (select name = 'New Name' and support_email = 'help@example.test' and support_phone = '+251911000000' from public.get_public_settings())),
  ('general: an old page cannot overwrite', pg_temp.code('select public.admin_save_general(''Old'', ''x'', null, null, 1)') = 'DW021'),
  ('general: name needed', pg_temp.code(format('select public.admin_save_general('' '', ''x'', null, null, %s)', pg_temp.setting('general_version'))) = '23514'),
  ('general: bad email', pg_temp.code(format('select public.admin_save_general(''x'', ''x'', ''nope'', null, %s)', pg_temp.setting('general_version'))) = '23514'),
  ('general: bad phone', pg_temp.code(format('select public.admin_save_general(''x'', ''x'', null, ''0911'', %s)', pg_temp.setting('general_version'))) = '23514'),
  ('general: logged by field name', pg_temp.last_event('settings_changed') -> 'details' -> 'changed' = '["name","description","support email","support phone"]'),
  ('general: no contact details in the log', position('911000000' in pg_temp.last_event('settings_changed')::text) = 0
     and position('example' in pg_temp.last_event('settings_changed')::text) = 0),
  ('general: who did it', pg_temp.last_event('settings_changed') ->> 'actor_id' = 'user_t20S');

-- Brand images ---------------------------------------------------------------------------
select public.admin_set_brand_image('logo', 'brand/' || repeat('a', 32) || '.png');
select public.admin_set_brand_image('logo_dark', 'brand/' || repeat('a', 32) || '.png');
select public.admin_set_brand_image('logo', 'brand/' || repeat('b', 32) || '.png');
insert into t_results (check_name, ok) values
  ('image: a file still in use is kept', not pg_temp.queued('brand/' || repeat('a', 32) || '.png')),
  ('image: public', (select logo_key = 'brand/' || repeat('b', 32) || '.png' from public.get_public_settings())),
  ('image: a worker photo key is refused', pg_temp.code('select public.admin_set_brand_image(''logo'', ''workers/x/y.png'')') = '23514'),
  ('image: svg is refused', pg_temp.code(format('select public.admin_set_brand_image(''logo'', ''brand/%s.svg'')', repeat('c', 32))) = '23514');
select public.admin_set_brand_image('logo_dark', null);
insert into t_results (check_name, ok) values
  ('image: the last use removed deletes the file', pg_temp.queued('brand/' || repeat('a', 32) || '.png')),
  ('image: the other logo stays', pg_temp.setting('logo_key') = 'brand/' || repeat('b', 32) || '.png');

-- Prices ------------------------------------------------------------------------------------
select public.admin_save_price_rules(4000, 3000, 4500, 1);
insert into t_results (check_name, ok) values
  ('price: rules saved', (select default_santim = 4000 and min_santim = 3000 and max_santim = 4500 and version = 2 from public.admin_get_price_rules())),
  ('price: workers outside are counted', (select outside_count >= 4 from public.admin_get_price_rules())),
  ('price: an old page cannot overwrite', pg_temp.code('select public.admin_save_price_rules(null, 100, 200, 1)') = 'DW021'),
  ('price: default outside the limits', pg_temp.code('select public.admin_save_price_rules(1, 3000, 4500, 2)') = '23514'),
  ('price: minimum above maximum', pg_temp.code('select public.admin_save_price_rules(null, 500, 400, 2)') = '23514'),
  ('price: above the hard limit', pg_temp.code('select public.admin_save_price_rules(null, 100, 100000001, 2)') = '23514'),
  ('price: old prices stay', (select bool_and(unlock_price_santim = 5000) from public.workers where display_name like 'T20 W%')),
  ('price: a worker outside can still be hidden and shown', pg_temp.code(format('select * from public.admin_update_workers(array[%L]::uuid[], ''unpublish'')', pg_temp.w(4))) = 'ok'),
  ('price: too high one by one', pg_temp.code(format('select * from public.admin_update_workers(array[%L]::uuid[], ''set_price'', null, 4501)', pg_temp.w(1))) = 'DW022'),
  ('price: too low in bulk', pg_temp.code(format('select * from public.admin_update_workers(array[%L, %L]::uuid[], ''set_price'', null, 2999)', pg_temp.w(1), pg_temp.w(2))) = 'DW022'),
  ('price: too high on the form', pg_temp.code('select public.admin_save_worker(null, ''T20 New'', ''x'', ''t20-a'', ''Adama'', ''adama'', 1, '''', ''{}'', ''{}'', ''flexible'', 9000, false, false, null)') = 'DW022'),
  ('price: inside the limits', pg_temp.code(format('select * from public.admin_update_workers(array[%L]::uuid[], ''set_price'', null, 4500)', pg_temp.w(3))) = 'ok');
insert into t_results (check_name, ok) values
  ('price history: newest first', (select kind = 'worker_price_changed' and worker_name = 'T20 W3' and actor_name = 'Super S'
     and details @> '{"old_price_santim":5000,"price_santim":4500}' from public.admin_list_price_history(1))),
  ('price history: rules too', (select kind = 'price_rules_changed' and details @> '{"old_max":100000000,"max":4500}' from public.admin_list_price_history(1, 1)));
select public.admin_save_price_rules(null, 100, 100000000, 2);

-- Admins -------------------------------------------------------------------------------------
insert into t_results (check_name, ok) values
  ('admins: lists the four', (select count(*) = 4 and bool_or(is_me and id = 'user_t20S') from public.admin_list_admins() where id like 'user_t20%')),
  ('admins: roles come from one map', (select permissions = array['finance'] from public.admin_role_permissions() where role = 'finance_admin')),
  ('grant: unknown email', pg_temp.code('select public.admin_grant_role(''nobody@example.test'', ''admin'')') = 'P0002'),
  ('grant: empty email never matches', pg_temp.code('select public.admin_grant_role(null, ''admin'')') = 'P0002'),
  ('grant: unknown role', pg_temp.code('select public.admin_grant_role(''n20@example.test'', ''owner'')') = '22023'),
  ('grant: customer is not a role to grant', pg_temp.code('select public.admin_grant_role(''n20@example.test'', ''customer'')') = '22023'),
  ('grant: suspended account', pg_temp.code('select public.admin_grant_role(''x20@example.test'', ''admin'')') = 'DW027'),
  ('grant: already an admin', pg_temp.code('select public.admin_grant_role(''a20@example.test'', ''finance_admin'')') = 'DW023'),
  ('grant: works, any letter case', public.admin_grant_role(' N20@Example.test ', 'admin') = 'user_t20N'),
  ('self: not my role', pg_temp.code('select public.admin_update_admin(''user_t20S'', ''Super S'', ''admin'')') = 'DW024'),
  ('self: not my access', pg_temp.code('select public.admin_set_admin_active(''user_t20S'', false)') = 'DW024'),
  ('self: not removed', pg_temp.code('select public.admin_remove_admin(''user_t20S'')') = 'DW024'),
  ('self: my name is fine', pg_temp.code('select public.admin_update_admin(''user_t20S'', ''Super Es'', ''super_admin'')') = 'ok'),
  ('edit: a customer is not an admin', pg_temp.code('select public.admin_update_admin(''user_t20C'', ''x'', ''admin'')') = 'P0002'),
  ('edit: empty name', pg_temp.code('select public.admin_update_admin(''user_t20N'', '' '', ''admin'')') = '22023');
insert into t_results (check_name, ok) values
  ('grant: stored and logged', pg_temp.person('user_t20N') ->> 'role' = 'admin'
     and pg_temp.last_event('role_changed') @> '{"profile_id":"user_t20N","actor_id":"user_t20S","details":{"old_role":"customer","role":"admin"}}');
select public.admin_update_admin('user_t20N', 'New Name', 'finance_admin');
insert into t_results (check_name, ok) values
  ('edit: role and name', pg_temp.person('user_t20N') @> '{"role":"finance_admin","full_name":"New Name"}'),
  ('edit: name logged without the name', pg_temp.last_event('admin_details_changed') -> 'details' = '{"changed":["name"]}');
select public.admin_set_admin_active('user_t20N', false);
insert into t_results (check_name, ok) values
  ('off: logged as a role event', pg_temp.last_event('admin_turned_off') @> '{"area":"role","profile_id":"user_t20N"}'),
  ('off: not logged as a customer', (select count(*) = 0 from public.admin_list_activity('customer') where kind = 'customer_disabled' and profile_id = 'user_t20N'));
select pg_temp.as_user('user_t20N');
insert into t_results (check_name, ok) values
  ('off: refused at once', pg_temp.code('select * from public.admin_list_payments()') = '42501' and not public.is_admin()),
  ('off: told why, with no permissions', (select blocked = 'turned_off' and permissions = '{}' from public.get_my_admin_access()));
select pg_temp.as_user('user_t20S');
select public.admin_set_admin_active('user_t20N', true);
select public.admin_record_sign_out('user_t20N');
insert into t_results (check_name, ok) values
  ('on again: works', pg_temp.person('user_t20N') ->> 'disabled_at' is null and pg_temp.events('admin_turned_on') >= 1),
  ('sign out: recorded', pg_temp.last_event('admin_signed_out') ->> 'profile_id' = 'user_t20N');

-- Two Super Admins removing each other: the second is no longer allowed to.
select public.admin_remove_admin('user_t20Z');
select pg_temp.as_user('user_t20Z');
insert into t_results (check_name, ok) values
  ('remove: the removed one cannot answer back', pg_temp.code('select public.admin_remove_admin(''user_t20S'')') = '42501'),
  ('remove: is a customer again', pg_temp.person('user_t20Z') ->> 'role' = 'customer');

-- Two-factor -------------------------------------------------------------------------------------
select pg_temp.as_user('user_t20S');
insert into t_results (check_name, ok) values ('2fa: not without it (no claim)', pg_temp.code('select public.admin_set_require_2fa(true)') = 'DW025');
select pg_temp.as_user('user_t20S', '[5, -1]');
insert into t_results (check_name, ok) values ('2fa: not without it (-1)', pg_temp.code('select public.admin_set_require_2fa(true)') = 'DW025');
select pg_temp.as_user('user_t20S', '[5, "x"]');
insert into t_results (check_name, ok) values ('2fa: a strange claim counts as no', pg_temp.code('select public.admin_set_require_2fa(true)') = 'DW025');
select pg_temp.as_user('user_t20S', '[5, 0]');
insert into t_results (check_name, ok) values ('2fa: works with it', pg_temp.code('select public.admin_set_require_2fa(true)') = 'ok');
insert into t_results (check_name, ok) values ('2fa: the session keeps working', public.has_admin_permission('settings')),
  ('2fa: logged', pg_temp.events('two_factor_required') = 1);
select pg_temp.as_user('user_t20A', '[5, -1]');
insert into t_results (check_name, ok) values
  ('2fa: an admin without it is refused', not public.is_admin() and pg_temp.code('select * from public.admin_list_workers()') = '42501'
     and (select count(*) = 0 from public.subcategories)),
  ('2fa: told why', (select blocked = 'needs_two_factor' and permissions = '{}' from public.get_my_admin_access()));
select pg_temp.as_user('user_t20A', '[5, 3]');
insert into t_results (check_name, ok) values ('2fa: an admin with it works', public.has_admin_permission('workers'));
select pg_temp.as_user('user_t20C', '[5, -1]');
insert into t_results (check_name, ok) values
  ('2fa: customers are not asked', pg_temp.code('select * from public.list_my_purchases()') = 'ok');
select pg_temp.as_user('user_t20S', '[5, 3]');
select public.admin_set_require_2fa(false);

-- Categories ----------------------------------------------------------------------------------------
select pg_temp.as_user('user_t20A');
insert into public.subcategories (category_id, name) values (pg_temp.cat(1), 'Sub One'), (pg_temp.cat(1), 'Sub Two'), (pg_temp.cat(2), 'Other');
create function pg_temp.sub(p_name text) returns uuid language sql security definer as $$
  select id from public.subcategories where name = p_name and category_id in (pg_temp.cat(1), pg_temp.cat(2)) $$;
create function pg_temp.save(p_worker integer, p_cat text, p_sub uuid) returns uuid language sql as $$
  select public.admin_save_worker(pg_temp.w(p_worker), 'T20 W' || p_worker, 'Tester', p_cat, 'Adama', 'adama', 3, '', '{}', '{}',
    'flexible', 5000, true, false, '+25190000200' || p_worker, p_subcategory_id => p_sub) $$;
insert into t_results (check_name, ok) values
  ('sub: same name in one category', pg_temp.code(format('insert into public.subcategories (category_id, name) values (%L, ''sub one'')', pg_temp.cat(1))) = '23505'),
  ('sub: cannot move to another category', pg_temp.code(format('update public.subcategories set category_id = %L where name = ''Sub One''', pg_temp.cat(2))) = '42501'),
  ('sub: saved on a worker', pg_temp.save(4, 't20-a', pg_temp.sub('Sub One')) = pg_temp.w(4)),
  ('sub: from another category is refused', pg_temp.code(format('select pg_temp.save(4, ''t20-a'', %L)', pg_temp.sub('Other'))) = 'DW028'),
  ('sub: stays behind when the category changes', pg_temp.code(format('select pg_temp.save(4, ''t20-b'', %L)', pg_temp.sub('Sub One'))) = 'DW028');
insert into t_results (check_name, ok) values
  ('sub: read back', (select subcategory_name = 'Sub One' from public.admin_get_worker(pg_temp.w(4)))),
  ('sub: counted', (select workers = 1 from public.admin_category_usage() where subcategory_id = pg_temp.sub('Sub One'))),
  ('sub: in use cannot be deleted', pg_temp.code('delete from public.subcategories where name = ''Sub One''') = '23503'),
  ('sub: logged', pg_temp.last_event('subcategory_created') -> 'details' ->> 'category' = 'T20 B');
select pg_temp.save(4, 't20-a', null);
insert into t_results (check_name, ok) values
  ('sub: cleared', (select subcategory_id is null from public.admin_get_worker(pg_temp.w(4)))),
  ('sub: then it can be deleted', pg_temp.code('delete from public.subcategories where name = ''Sub One''') = 'ok'),
  ('order: a missing category is refused', pg_temp.code(format('select public.admin_reorder_categories(array[%L]::uuid[])', pg_temp.cat(1))) = 'DW021'),
  ('order: a repeated category is refused', pg_temp.code('select public.admin_reorder_categories((select array_agg((select id from public.categories limit 1)) from public.categories))') = 'DW021'),
  ('order: null is refused', pg_temp.code('select public.admin_reorder_categories(null)') = 'DW021'),
  ('order: subcategories of another category', pg_temp.code(format('select public.admin_reorder_subcategories(%L, array[%L]::uuid[])', pg_temp.cat(1), pg_temp.sub('Other'))) = 'DW021');
select public.admin_reorder_categories((select array_agg(id order by id = pg_temp.cat(2) desc, sort_order, id) from public.categories));
insert into t_results (check_name, ok) values
  ('order: saved', (select id = pg_temp.cat(2) from public.categories order by sort_order limit 1)),
  ('icon: own key', pg_temp.code(format('update public.categories set icon_key = ''categories/%s/%s.webp'' where id = %L', pg_temp.cat(1), repeat('d', 32), pg_temp.cat(1))) = 'ok'),
  ('icon: another category''s key', pg_temp.code(format('update public.categories set icon_key = ''categories/%s/%s.webp'' where id = %L', pg_temp.cat(1), repeat('d', 32), pg_temp.cat(2))) = '23514');
update public.categories set icon_key = null where id = pg_temp.cat(1);
insert into t_results (check_name, ok) values ('icon: the removed file is deleted', pg_temp.queued('categories/' || pg_temp.cat(1) || '/' || repeat('d', 32) || '.webp')),
  ('category with subcategories only: deleted', pg_temp.code(format('delete from public.categories where id = %L', pg_temp.cat(2))) = 'ok'),
  ('category delete: one event, not one per subcategory', pg_temp.last_event('subcategory_deleted') -> 'details' ->> 'subcategory' = 'Sub One');

-- Maintenance -------------------------------------------------------------------------------------------
-- W1 is bought, W2 has an open payment, W3 has nothing.
reset role;
insert into public.payments (customer_id, worker_id, amount_santim, provider, provider_reference, status, mode, succeeded_at) values
  ('user_t20C', pg_temp.w(1), 5000, 'zz_on', 'T20-1', 'succeeded', 'live', now()),
  ('user_t20C', pg_temp.w(2), 5000, 'zz_on', 'T20-2', 'pending', 'live', null);
insert into public.contact_purchases (customer_id, worker_id, payment_id, price_santim)
select customer_id, worker_id, id, amount_santim from public.payments where provider_reference = 'T20-1';
set local role authenticated;
select pg_temp.as_user('user_t20C');
insert into t_results (check_name, ok) values
  ('before: ready', (select status = 'ready' from public.get_checkout(pg_temp.w(3))));
select pg_temp.as_user('user_t20S');
insert into t_results (check_name, ok) values
  ('maintenance: message too long', pg_temp.code(format('select public.admin_set_maintenance(true, %L)', repeat('x', 201))) = '23514');
select public.admin_set_maintenance(true, ' Back  soon ');
select pg_temp.as_user('user_t20C');
insert into t_results (check_name, ok) values
  ('maintenance: the banner is public', (select maintenance_on and maintenance_message = 'Back soon' from public.get_public_settings())),
  ('maintenance: checkout says so', (select status = 'maintenance' and price_santim = 4500 from public.get_checkout(pg_temp.w(3)))),
  ('maintenance: a new payment is refused', (select status = 'maintenance' and payment_id is null from public.create_contact_payment(pg_temp.w(3), 'zz_on', 4500))),
  ('maintenance: nothing was created', (select count(*) = 0 from public.payments where worker_id = pg_temp.w(3))),
  ('maintenance: start_contact_unlock too', (select status = 'maintenance' from public.start_contact_unlock(pg_temp.w(3)))),
  ('maintenance: a bought contact is not hidden', (select status = 'already_unlocked' from public.get_checkout(pg_temp.w(1)))),
  ('maintenance: a bought contact opens', (select phone_e164 = '+251900002001' from public.get_worker_contact(pg_temp.w(1)))),
  ('maintenance: an open payment is still shown', (select status = 'payment_in_progress' from public.get_checkout(pg_temp.w(2)))),
  ('maintenance: a contact not bought stays closed', (select count(*) = 0 from public.get_worker_contact(pg_temp.w(3)) where phone_e164 is not null));
reset role;
insert into t_results (check_name, ok) values
  ('maintenance: a started payment is recorded', public.record_verified_payment('zz_on', 'T20-2', 'tx-20-2', 5000, 'ETB', 'live') = 'recorded');
set local role authenticated;
insert into t_results (check_name, ok) values
  ('maintenance: and opens the contact', (select phone_e164 = '+251900002002' from public.get_worker_contact(pg_temp.w(2))));
select pg_temp.as_user('user_t20D');
insert into t_results (check_name, ok) values
  ('maintenance: someone else gets nothing', (select count(*) = 0 from public.get_worker_contact(pg_temp.w(2)) where phone_e164 is not null));
select pg_temp.as_user('user_t20S');
select public.admin_set_maintenance(false, 'Back soon');
insert into t_results (check_name, ok) values
  ('maintenance: message hidden while off', (select maintenance_message = '' from public.get_public_settings())),
  ('maintenance: both logged once', pg_temp.events('maintenance_on') = 1 and pg_temp.events('maintenance_off') = 1),
  ('purchase prices never change', (select bool_and(price_santim = 5000) from public.contact_purchases where worker_id in (pg_temp.w(1), pg_temp.w(2))));

-- Providers -------------------------------------------------------------------------------------------------
insert into t_results (check_name, ok) values
  ('provider: test mode cannot be turned on', pg_temp.code('select public.admin_set_payment_provider(''zz_new'', true, ''test'')') = 'DW026'),
  ('provider: mode changes while off', pg_temp.code('select public.admin_set_payment_provider(''zz_new'', false, ''live'')') = 'ok'),
  ('provider: not tested, not on', pg_temp.code('select public.admin_set_payment_provider(''zz_new'', true, ''live'')') = 'DW026'),
  ('provider: mode is fixed while on', pg_temp.code('select public.admin_set_payment_provider(''zz_on'', true, ''test'')') = 'DW026'),
  ('provider: off always works', pg_temp.code('select public.admin_set_payment_provider(''zz_on'', false, ''live'')') = 'ok'),
  ('provider: logged', pg_temp.last_event('payment_provider_changed') -> 'details' @> '{"provider":"zz_on","enabled":false}'),
  ('provider: no secret in the answer', (select bool_and(not (to_jsonb(p)::text ~* 'secret|key|token')) from public.admin_provider_status() p));
reset role;
update public.payment_providers set ready_at = now() where code = 'zz_new';
set local role authenticated;
insert into t_results (check_name, ok) values
  ('provider: tested and live turns on', pg_temp.code('select public.admin_set_payment_provider(''zz_new'', true, ''live'')') = 'ok');

-- System and alerts ------------------------------------------------------------------------------------------------
reset role;
insert into private.outbox_jobs (kind, payload, idempotency_key, status, attempts)
values ('r2_delete_public', '{"key":"t20"}', 't20-job', 'running', 8);
-- The outbox worker has no signed-in user.
select pg_temp.as_user(null);
select public.finish_outbox_job((select id from private.outbox_jobs where idempotency_key = 't20-job'), false, 'boom');
create function pg_temp.job(p_col text) returns text language sql security definer as $$
  select to_jsonb(j) ->> p_col from private.outbox_jobs j where idempotency_key = 't20-job' $$;
set local role authenticated;
select pg_temp.as_user('user_t20S');
insert into t_results (check_name, ok) values
  ('system: counts failed jobs', (public.admin_system_status() -> 'jobs' ->> 'failed')::integer >= 1),
  ('system: database and schedules', (public.admin_system_status() -> 'database' ->> 'size_bytes')::bigint > 0
     and jsonb_typeof(public.admin_system_status() -> 'schedules') = 'array'),
  ('system: failure is logged', pg_temp.last_event('job_failed') @> '{"area":"system","details":{"job":"r2_delete_public"}}'),
  ('alerts: super sees the failed job, new', (select bool_or(kind = 'job_failed' and is_new) from public.admin_list_alerts(50))),
  ('alerts: not my own actions', (select bool_and(actor_id is distinct from 'user_t20S') from public.admin_list_alerts(50))),
  ('alerts: sees the purchase', (select bool_or(kind = 'contact_purchased') from public.admin_list_alerts(50)));
select public.admin_retry_job(pg_temp.job('id')::bigint);
insert into t_results (check_name, ok) values
  ('retry: queued again', pg_temp.job('status') = 'pending' and pg_temp.job('attempts') = '0'),
  ('retry: only failed jobs', pg_temp.code(format('select public.admin_retry_job(%s)', pg_temp.job('id'))) = 'P0002'),
  ('retry: logged', pg_temp.events('job_retried') = 1);
select public.admin_save_alert_settings(true, true, true, false);
insert into t_results (check_name, ok) values
  ('alerts: switched off kinds disappear', (select count(*) = 0 from public.admin_list_alerts(50) where kind = 'job_failed')),
  ('alerts: settings read back', (select purchases and not system from public.admin_get_alert_settings())),
  ('alerts: the count matches', (select max(total_count) = count(*) filter (where is_new) from public.admin_list_alerts(50)));
-- now() stands still in one transaction, so everything here is seen at once.
select public.admin_mark_alerts_seen(now() + interval '1 day');
insert into t_results (check_name, ok) values
  ('alerts: seen', (select max(total_count) = 0 and not bool_or(is_new) from public.admin_list_alerts(50))),
  ('alerts: settings kept', (select not system from public.admin_get_alert_settings()));
select public.admin_mark_alerts_seen('2001-01-01');
insert into t_results (check_name, ok) values ('alerts: seen never goes back', (select max(total_count) = 0 from public.admin_list_alerts(50)));
select pg_temp.as_user('user_t20A');
insert into t_results (check_name, ok) values
  ('alerts: Admin sees no money or system alerts', (select count(*) = 0 from public.admin_list_alerts(50) where area in ('finance', 'system', 'settings') or amount_santim is not null)),
  ('alerts: Admin still sees all as new', (select max(total_count) > 0 from public.admin_list_alerts(50))),
  ('log: Admin does not see settings', (select count(*) = 0 from public.admin_list_activity(p_limit => 100) where area in ('settings', 'system')));
select pg_temp.as_user('user_t20F');
insert into t_results (check_name, ok) values
  ('alerts: Finance sees provider changes', (select bool_or(kind = 'payment_provider_changed') from public.admin_list_alerts(50))),
  ('alerts: Finance sees no workers or system', (select count(*) = 0 from public.admin_list_alerts(50) where area in ('worker', 'system')));
select pg_temp.as_user('user_t20S');
insert into t_results (check_name, ok) values
  ('log: super sees settings', (select count(*) > 0 from public.admin_list_activity('settings')) and (select count(*) > 0 from public.admin_list_activity('system')));

select check_name, ok from t_results order by ok nulls first, n;

rollback;
