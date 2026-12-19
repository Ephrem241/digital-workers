-- Worker form completion (spec 0012), run as one transaction that rolls
-- back. Paste into the SQL editor (or execute_sql): every row must have
-- ok = true.

begin;

create temp table t_results (n serial, check_name text, ok boolean) on commit drop;
grant insert, select on t_results to anon, authenticated, service_role;
grant usage on sequence t_results_n_seq to anon, authenticated, service_role;

-- Fixtures (as the table owner) ---------------------------------------------
insert into public.profiles (id, full_name, role, email) values
  ('user_t16S', 'Super S', 'super_admin', 's16@example.test'),
  ('user_t16A', 'Admin A', 'admin', 'a16@example.test'),
  ('user_t16F', 'Finance F', 'finance_admin', 'f16@example.test'),
  ('user_t16C', 'Buyer C', 'customer', 'c16@example.test'),
  ('user_t16D', 'Other D', 'customer', 'd16@example.test');
insert into public.categories (slug, name, is_active) values ('t16-nannies', 'T16 Nannies', true);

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
create function pg_temp.wid(p_name text) returns uuid language sql security definer as $$
  select id from public.workers where display_name = 'T16 ' || p_name
$$;
create function pg_temp.w(p_name text) returns public.workers language sql security definer as $$
  select w from public.workers w where display_name = 'T16 ' || p_name
$$;
create function pg_temp.events(p_name text) returns setof jsonb language sql security definer as $$
  select details from private.audit_events where worker_id = pg_temp.wid(p_name) order by id
$$;
-- A complete, publishable worker unless told otherwise.
create function pg_temp.save(
  p_name text, p_id uuid default null, p_listed boolean default true,
  p_city text default 'Addis Ababa', p_city_slug text default 'addis-ababa', p_area text default 'Bole',
  p_specialization text default 'Newborn care', p_neighborhood text default 'Near the old airport',
  p_decision text default null, p_checks text[] default '{}', p_phone text default '+251900000160'
) returns uuid language sql as $$
  select public.admin_save_worker(p_id, 'T16 ' || p_name, 'Nanny', 't16-nannies', p_city, p_city_slug, 4,
    'Cares for babies', '{Feeding}', '{Amharic}', 'flexible', 6000, true, p_listed, p_phone,
    'Private ' || p_name, 'p16@example.test', p_area, p_decision, p_checks, null,
    p_specialization, p_neighborhood)
$$;

-- Access: who may save ---------------------------------------------------------
set local role anon;
select pg_temp.as_user(null);
insert into t_results (check_name, ok) values ('signed out: cannot save', pg_temp.code('select pg_temp.save(''X'')') = '42501');
set local role authenticated;
select pg_temp.as_user('user_t16C');
insert into t_results (check_name, ok) values ('customer: cannot save', pg_temp.code('select pg_temp.save(''X'')') = '42501');
select pg_temp.as_user('user_t16F');
insert into t_results (check_name, ok) values ('finance: cannot save', pg_temp.code('select pg_temp.save(''X'')') = '42501');

-- Saving as an admin --------------------------------------------------------------
select pg_temp.as_user('user_t16A');
select pg_temp.save('Draft', p_listed => false);
select pg_temp.save('Live', p_decision => 'verified', p_checks => '{id_seen,phone_confirmed}');
select pg_temp.save('Other', p_city => 'Adama', p_city_slug => 'adama', p_area => 'Near the bus station', p_specialization => null);
insert into t_results (check_name, ok) values
  ('admin: saves specialization and neighborhood',
    (pg_temp.w('Draft')).specialization = 'Newborn care' and (pg_temp.w('Draft')).neighborhood = 'Near the old airport'),
  ('admin: a draft was never published', (pg_temp.w('Draft')).first_published_at is null),
  ('admin: publishing sets first_published_at', (pg_temp.w('Live')).first_published_at is not null),
  ('admin: blank fields become null', (pg_temp.w('Other')).specialization is null),
  ('admin: free text area outside Addis Ababa', (pg_temp.w('Other')).area = 'Near the bus station'),
  ('admin: new workers are pending', (pg_temp.w('Draft')).verification_status = 'pending'),
  ('admin: verifying on create still needs the checks',
    pg_temp.code('select pg_temp.save(''NoChecks'', p_decision => ''verified'')') = 'DW013'),
  ('admin: get_worker returns the new fields',
    (select specialization = 'Newborn care' and neighborhood = 'Near the old airport' and first_published_at is not null
       from public.admin_get_worker(pg_temp.wid('Live')))),
  ('admin: list returns specialization',
    (select specialization = 'Newborn care' from public.admin_list_workers(p_search => 'T16 Live'))),
  ('admin: search covers specialization',
    (select count(*) = 2 from public.admin_list_workers(p_search => 'newborn') where display_name like 'T16 %'));

-- Rules ----------------------------------------------------------------------------
insert into t_results (check_name, ok) values
  ('rule: Addis Ababa needs a listed sub-city',
    pg_temp.code('select pg_temp.save(''Bad'', p_area => ''Somewhere'')') = 'DW014'),
  ('rule: every listed sub-city is accepted',
    (select bool_and(pg_temp.code(format('select pg_temp.save(%L, p_listed => false, p_area => %L)', 'Sub ' || s, s)) = 'ok')
       from unnest(private.addis_sub_cities()) s)),
  ('rule: Addis Ababa without a sub-city', pg_temp.code('select pg_temp.save(''NoArea'', p_area => null)') = 'ok'),
  ('rule: specialization over 60 characters', pg_temp.code(format('select pg_temp.save(''Long'', p_specialization => %L)', repeat('a', 61))) = '22001'),
  ('rule: neighborhood over 80 characters', pg_temp.code(format('select pg_temp.save(''Long'', p_neighborhood => %L)', repeat('a', 81))) = '22001'),
  ('rule: 60 characters is fine', pg_temp.code(format('select pg_temp.save(''Sixty'', p_listed => false, p_specialization => %L)', repeat('a', 60))) = 'ok');

-- An Addis Ababa worker saved before the list keeps the old area until it changes.
reset role;
update public.workers set area = 'Old Area' where id = pg_temp.wid('Draft');
set local role authenticated;
insert into t_results (check_name, ok) values
  ('rule: an older area is kept on edit',
    pg_temp.code('select pg_temp.save(''Draft'', pg_temp.wid(''Draft''), false, p_area => ''Old Area'')') = 'ok'),
  ('rule: changing it to another free text is refused',
    pg_temp.code('select pg_temp.save(''Draft'', pg_temp.wid(''Draft''), false, p_area => ''New Area'')') = 'DW014'),
  ('rule: moving to Adama allows free text',
    pg_temp.code('select pg_temp.save(''Draft'', pg_temp.wid(''Draft''), false, ''Adama'', ''adama'', ''New Area'')') = 'ok');
select pg_temp.save('Draft', pg_temp.wid('Draft'), false);

-- first_published_at is set once and kept.
select pg_temp.save('Draft', pg_temp.wid('Draft'), true);
create temp table t_first on commit drop as select (pg_temp.w('Draft')).first_published_at as at;
grant select on t_first to authenticated;
select pg_temp.save('Draft', pg_temp.wid('Draft'), false);
select * from public.admin_update_workers(array[pg_temp.wid('Draft')], 'publish');
select * from public.admin_update_workers(array[pg_temp.wid('Draft')], 'unpublish');
insert into t_results (check_name, ok) values
  ('published: first time recorded', (select at is not null from t_first)),
  ('published: kept after unpublish and republish',
    (pg_temp.w('Draft')).first_published_at = (select at from t_first) and not (pg_temp.w('Draft')).is_listed),
  ('published: editing never changes the status', (pg_temp.w('Draft')).verification_status = 'pending'),
  ('published: still needs every item',
    pg_temp.code('select pg_temp.save(''Draft'', pg_temp.wid(''Draft''), true, p_phone => null)') = 'DW010');
reset role;
update public.workers set first_published_at = null where id = pg_temp.wid('Draft');
insert into t_results (check_name, ok) values
  ('published: not cleared even by the owner', (pg_temp.w('Draft')).first_published_at = (select at from t_first));

-- Audit: field names only ------------------------------------------------------------
set local role authenticated;
select pg_temp.as_user('user_t16A');
select pg_temp.save('Live', pg_temp.wid('Live'), p_specialization => 'Twins', p_neighborhood => 'Behind the church');
reset role;
insert into t_results (check_name, ok) values
  ('audit: names specialization and neighborhood',
    exists (select 1 from pg_temp.events('Live') d(details)
       where details -> 'changed' @> '["specialization", "neighborhood"]')),
  ('audit: never the values',
    not exists (select 1 from private.audit_events
       where details::text ~* 'twins|church|newborn|airport|old area|new area'));

-- Public reads ------------------------------------------------------------------------
set local role anon;
select pg_temp.as_user(null);
insert into t_results (check_name, ok) values
  ('public: reads specialization', (select specialization = 'Twins' from public.workers where id = pg_temp.wid('Live'))),
  ('public: search returns it', (select specialization = 'Twins' from public.search_public_workers('T16 Live'))),
  ('public: search matches it', (select count(*) = 1 from public.search_public_workers('twins'))),
  ('public: no neighborhood', pg_temp.code('select neighborhood from public.workers') = '42501'),
  ('public: no area', pg_temp.code('select area from public.workers') = '42501'),
  ('public: no first_published_at', pg_temp.code('select first_published_at from public.workers') = '42501'),
  ('public: no phone numbers', pg_temp.code('select phone_e164 from public.worker_contacts') = '42501'),
  ('public: drafts stay hidden', not exists (select 1 from public.search_public_workers('T16 Draft'))),
  ('public: pending stays hidden', not exists (select 1 from public.search_public_workers('T16 NoArea')));
set local role authenticated;
select pg_temp.as_user('user_t16C');
insert into t_results (check_name, ok) values
  ('customer: no neighborhood', pg_temp.code('select neighborhood from public.workers') = '42501'),
  ('customer: cannot write specialization', pg_temp.code('update public.workers set specialization = ''x''') = '42501');
select public.save_worker(pg_temp.wid('Live'));
insert into t_results (check_name, ok) values
  ('saved: returns specialization', (select specialization = 'Twins' from public.list_my_saved_workers())),
  ('saved: search matches it', (select count(*) = 1 from public.list_my_saved_workers(p_query => 'twins')));

-- Purchases survive every edit ------------------------------------------------------------
reset role;
with pay as (
  insert into public.payments (customer_id, worker_id, amount_santim, provider, provider_reference, status, succeeded_at)
  values ('user_t16C', pg_temp.wid('Live'), 6000, 'zz', 'ref-0016-1', 'succeeded', now()) returning id, worker_id
)
insert into public.contact_purchases (customer_id, worker_id, payment_id, price_santim) select 'user_t16C', worker_id, id, 6000 from pay;

set local role authenticated;
select pg_temp.as_user('user_t16A');
select pg_temp.save('Live', pg_temp.wid('Live'), false, p_specialization => null, p_neighborhood => null);
insert into t_results (check_name, ok) values
  ('bought: the phone cannot be removed on save',
    pg_temp.code('select pg_temp.save(''Live'', pg_temp.wid(''Live''), false, p_phone => null)') = 'DW008');
select pg_temp.as_user('user_t16C');
insert into t_results (check_name, ok) values
  ('bought: buyer keeps the number after edit and unpublish',
    (select status = 'unlocked' and phone_e164 = '+251900000160' from public.get_worker_contact(pg_temp.wid('Live'))));
select pg_temp.as_user('user_t16D');
insert into t_results (check_name, ok) values
  ('bought: another customer gets nothing',
    (select phone_e164 is null from public.get_worker_contact(pg_temp.wid('Live'))));
reset role;

select check_name, ok from t_results order by ok nulls first, n;

rollback;
