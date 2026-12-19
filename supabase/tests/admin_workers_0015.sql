-- Admin worker management (spec 0011), run as one transaction that rolls
-- back. Paste into the SQL editor (or execute_sql): every row must have
-- ok = true.

begin;

create temp table t_results (n serial, check_name text, ok boolean) on commit drop;
grant insert, select on t_results to anon, authenticated, service_role;
grant usage on sequence t_results_n_seq to anon, authenticated, service_role;

-- Fixtures (as the table owner) ---------------------------------------------
insert into public.profiles (id, full_name, role, email) values
  ('user_t15S', 'Super S', 'super_admin', 's15@example.test'),
  ('user_t15A', 'Admin A', 'admin', 'a15@example.test'),
  ('user_t15F', 'Finance F', 'finance_admin', 'f15@example.test'),
  ('user_t15X', 'Gone Admin', 'super_admin', null),
  ('user_t15C', 'Buyer C', 'customer', 'c15@example.test'),
  ('user_t15D', 'Other D', 'customer', 'd15@example.test');
update public.profiles set deleted_at = now() where id = 'user_t15X';
insert into public.categories (slug, name, is_active) values ('t15-cooks', 'T15 Cooks', true), ('t15-other', 'T15 Other', true);

create function pg_temp.as_user(p_id text) returns void language sql as $$
  select set_config('request.jwt.claims', case when p_id is null then '{"role":"anon"}'
    else jsonb_build_object('sub', p_id, 'role', 'authenticated')::text end, true)
$$;
-- The error code of a statement, or 'ok'.
create function pg_temp.code(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlstate;
end $$;
create function pg_temp.detail(p_sql text) returns text language plpgsql as $$
declare v text;
begin
  execute p_sql;
  return 'ok';
exception when others then
  get stacked diagnostics v = pg_exception_detail;
  return v;
end $$;
create function pg_temp.wid(p_name text) returns uuid language sql security definer as $$
  select id from public.workers where display_name = 'T15 ' || p_name
$$;
create function pg_temp.w(p_name text) returns public.workers language sql security definer as $$
  select w from public.workers w where display_name = 'T15 ' || p_name
$$;
create function pg_temp.key(p_name text, p_hex text) returns text language sql security definer as $$
  select 'workers/' || pg_temp.wid(p_name) || '/' || repeat(p_hex, 16) || '.webp'
$$;
create function pg_temp.photos(p_name text) returns setof public.worker_photos language sql security definer as $$
  select * from public.worker_photos where worker_id = pg_temp.wid(p_name) order by created_at, photo_key
$$;
create function pg_temp.jobs(p_kind text, p_key text default null) returns bigint language sql security definer as $$
  select count(*) from private.outbox_jobs where kind = p_kind and (p_key is null or payload ->> 'key' = p_key)
$$;
create function pg_temp.events(p_kind text, p_name text) returns bigint language sql security definer as $$
  select count(*) from private.audit_events where kind = p_kind and worker_id = pg_temp.wid(p_name)
$$;
create function pg_temp.history(p_name text) returns setof public.worker_status_history language sql security definer as $$
  select * from public.worker_status_history where worker_id = pg_temp.wid(p_name) order by id
$$;
-- A complete, publishable worker unless told otherwise.
create function pg_temp.save(
  p_name text, p_id uuid default null, p_listed boolean default true, p_consent boolean default true,
  p_phone text default '+251900000150', p_bio text default 'Cooks well', p_skills text[] default '{Baking}',
  p_languages text[] default '{Amharic}', p_price integer default 5000, p_decision text default null,
  p_checks text[] default '{}', p_note text default null, p_category text default 't15-cooks'
) returns uuid language sql as $$
  select public.admin_save_worker(p_id, 'T15 ' || p_name, 'Cook', p_category, 'Adama', 'adama', 3, p_bio, p_skills,
    p_languages, 'flexible', p_price, p_consent, p_listed, p_phone, 'Private ' || p_name, 'p15@example.test', 'Bole',
    p_decision, p_checks, p_note)
$$;
create function pg_temp.bulk(p_names text[], p_action text, p_note text default null, p_price integer default null)
returns table (n text, ok boolean, code text, detail text) language sql as $$
  select substr(w.display_name, 5), u.ok, u.code, u.detail
  from public.admin_update_workers(array(select pg_temp.wid(x) from unnest(p_names) x), p_action, p_note, p_price) u
  join public.workers w on w.id = u.id
$$;

-- Access: who may call what --------------------------------------------------
create temp table t_calls (q text) on commit drop;
grant select on t_calls to anon, authenticated;
insert into t_calls values
  ('select * from public.admin_list_workers()'),
  ('select * from public.admin_worker_counts()'),
  ('select * from public.admin_worker_locations()'),
  ('select * from public.admin_get_worker(gen_random_uuid())'),
  ('select * from public.admin_list_worker_history(gen_random_uuid())'),
  ('select pg_temp.save(''X'')'),
  ('select public.admin_review_worker(gen_random_uuid(), ''verified'', ''{id_seen,phone_confirmed}'')'),
  ('select * from public.admin_update_workers(array[gen_random_uuid()], ''publish'')'),
  ('select public.admin_add_worker_photo(gen_random_uuid(), ''x'')'),
  ('select public.admin_set_main_photo(gen_random_uuid(), gen_random_uuid())'),
  ('select public.admin_remove_worker_photo(gen_random_uuid(), gen_random_uuid())'),
  ('select * from public.admin_photo_keys(array[gen_random_uuid()])'),
  ('select public.admin_delete_worker(gen_random_uuid())');
create temp table t_never (q text) on commit drop;
grant select on t_never to anon, authenticated;
insert into t_never values
  ('select * from public.worker_private_details'),
  ('select * from public.worker_photos'),
  ('select * from public.worker_status_history'),
  ('insert into public.worker_status_history (worker_id, new_status) values (gen_random_uuid(), ''verified'')'),
  ('update public.workers set verification_status = ''verified'''),
  ('insert into public.workers (display_name) values (''x'')'),
  ('delete from public.workers'),
  ('update public.worker_contacts set phone_e164 = ''+251900000000'''),
  ('delete from public.worker_contacts'),
  ('select area from public.workers'),
  ('select worker_number from public.workers'),
  ('select suspended_from from public.workers'),
  ('select public.finish_photo_publish(''x'')'),
  ('select private.change_worker_status(gen_random_uuid(), ''verified'', ''{}'', null)'),
  ('select private.missing_to_publish(gen_random_uuid())');

set local role anon;
select pg_temp.as_user(null);
insert into t_results (check_name, ok) select 'signed out: ' || q, pg_temp.code(q) = '42501' from t_calls;
insert into t_results (check_name, ok) select 'signed out: ' || q, pg_temp.code(q) = '42501' from t_never;
set local role authenticated;
select pg_temp.as_user('user_t15C');
insert into t_results (check_name, ok) select 'customer: ' || q, pg_temp.code(q) = '42501' from t_calls;
insert into t_results (check_name, ok) select 'customer: ' || q, pg_temp.code(q) = '42501' from t_never;
select pg_temp.as_user('user_t15F');
insert into t_results (check_name, ok) select 'finance: ' || q, pg_temp.code(q) = '42501' from t_calls;
select pg_temp.as_user('user_t15X');
insert into t_results (check_name, ok) select 'deleted admin: ' || q, pg_temp.code(q) = '42501' from t_calls;
select pg_temp.as_user('user_t15S');
insert into t_results (check_name, ok) select 'super: ' || q, pg_temp.code(q) = '42501' from t_never;
insert into t_results (check_name, ok) select 'super: allowed ' || q, pg_temp.code(q) <> '42501' from t_calls where q not like '%save%';

-- Create ------------------------------------------------------------------------
select pg_temp.as_user('user_t15A');
select pg_temp.save('Draft', p_listed => false, p_consent => false, p_phone => null, p_bio => '', p_skills => '{}', p_languages => '{}');
select pg_temp.save('Pend');
select pg_temp.save('Good', p_decision => 'verified', p_checks => '{phone_confirmed,id_seen,id_seen}', p_note => 'Passport seen');
select pg_temp.save('Bad', p_listed => false, p_decision => 'rejected', p_note => 'Wrong documents');
insert into t_results (check_name, ok) values
  ('create: draft is pending and hidden', (select verification_status = 'pending' and not is_listed and consent_recorded_at is null from pg_temp.w('Draft'))),
  ('create: published but pending', (select verification_status = 'pending' and is_listed from pg_temp.w('Pend'))),
  ('create: verified at once, with history', (select verification_status = 'verified' from pg_temp.w('Good'))
     and (select count(*) = 1 and bool_and(old_status = 'pending' and new_status = 'verified' and checks = '{id_seen,phone_confirmed}'
            and note = 'Passport seen' and actor_id = 'user_t15A') from pg_temp.history('Good'))),
  ('create: rejected', (select verification_status = 'rejected' from pg_temp.w('Bad'))),
  ('create: numbers differ', (pg_temp.w('Good')).worker_number > (pg_temp.w('Draft')).worker_number),
  ('create: one event, private details not repeated', pg_temp.events('worker_created', 'Pend') = 1
     and pg_temp.events('worker_private_details_changed', 'Pend') = 0),
  ('create: verified without checks refused', pg_temp.code('select pg_temp.save(''No1'', p_decision => ''verified'', p_checks => ''{id_seen}'')') = 'DW013'),
  ('create: rejected without a note refused', pg_temp.code('select pg_temp.save(''No2'', p_decision => ''rejected'', p_note => ''  '')') = 'DW012'),
  ('create: suspended refused', pg_temp.code('select pg_temp.save(''No3'', p_decision => ''suspended'', p_note => ''x'')') = '22023'),
  ('create: unknown check refused', pg_temp.code('select pg_temp.save(''No4'', p_decision => ''verified'', p_checks => ''{id_seen,phone_confirmed,vibes}'')') = '23514'),
  ('create: bad email refused', pg_temp.code('select public.admin_save_worker(null,''T15 No5'',''x'',''t15-cooks'',''x'',''x'',1,'''',''{}'',''{}'',''flexible'',5000,false,false,null,null,''nope'')') = '23514'),
  ('create: a refused worker is not left behind', pg_temp.wid('No1') is null and pg_temp.wid('No2') is null),
  ('publish: names everything missing', pg_temp.detail('select pg_temp.save(''No6'', p_phone => null, p_bio => '' '', p_skills => ''{}'', p_languages => ''{}'')') = 'phone,bio,skills,languages'),
  ('publish: needs consent', pg_temp.code('select pg_temp.save(''No7'', p_consent => false)') = 'DW002');

-- Read ------------------------------------------------------------------------------
insert into t_results (check_name, ok) values
  ('read: detail', (select full_name = 'Private Good' and email = 'p15@example.test' and area = 'Bole' and phone_e164 = '+251900000150'
     and photos = '[]'::jsonb and category_name = 'T15 Cooks' from public.admin_get_worker(pg_temp.wid('Good')))),
  ('read: history with the name', (select actor_name = 'Admin A' from public.admin_list_worker_history(pg_temp.wid('Good')))),
  ('read: counts', (select c.total = (select count(*) from public.workers) and c.verified + c.pending + c.rejected + c.suspended = c.total
     and c.drafts >= 2 from public.admin_worker_counts() c)),
  ('read: locations', (select count(*) = 1 from public.admin_worker_locations() where slug = 'adama')),
  ('list: by name', (select count(*) = 4 and bool_and(total_count = 4) from public.admin_list_workers('T15 '))),
  ('list: by private full name', (select array_agg(display_name) = '{T15 Good}' from public.admin_list_workers('private good'))),
  ('list: by skill', (select count(*) = 3 from public.admin_list_workers('bakin', 't15-cooks'))),
  ('list: by DW number', (select count(*) = 1 and min(display_name) = 'T15 Good' from public.admin_list_workers('dw' || lpad((pg_temp.w('Good')).worker_number::text, 5, '0')))),
  ('list: wildcards are literal', (select count(*) = 0 from public.admin_list_workers('%'))),
  ('list: by status', (select array_agg(display_name) = '{T15 Pend}' from public.admin_list_workers('T15', null, null, 'pending') where is_listed)),
  ('list: drafts', (select count(*) = 2 from public.admin_list_workers('T15', null, null, 'draft'))),
  ('list: published', (select count(*) = 2 from public.admin_list_workers('T15', null, null, 'published'))),
  ('list: by city', (select count(*) = 4 from public.admin_list_workers('T15', null, 'adama')) and (select count(*) = 0 from public.admin_list_workers('T15', null, 'gondar'))),
  ('list: sort by name', (select array_agg(display_name order by o) = '{T15 Bad,T15 Draft,T15 Good,T15 Pend}' from public.admin_list_workers('T15', p_sort => 'name') with ordinality x(a,b,display_name,d,e,f,g,h,i,j,k,l,m,n,q,r,o))),
  ('list: pages', (select count(*) = 1 and bool_and(total_count = 4) from public.admin_list_workers('T15', p_limit => 3, p_offset => 3))),
  ('list: unknown sort works', (select count(*) = 4 from public.admin_list_workers('T15', p_sort => 'x; drop table')));

-- The public rule --------------------------------------------------------------------
set local role anon;
select pg_temp.as_user(null);
insert into t_results (check_name, ok) values
  ('public: only published and verified', (select array_agg(display_name) = '{T15 Good}' from public.search_public_workers('T15'))),
  ('public: table too', (select array_agg(display_name) = '{T15 Good}' from public.workers where display_name like 'T15 %')),
  ('public: counts', (select worker_count = 1 from public.public_worker_category_counts() where category_slug = 't15-cooks'));
set local role authenticated;
select pg_temp.as_user('user_t15D');
insert into t_results (check_name, ok) values
  ('customer: saves a verified worker', public.save_worker(pg_temp.wid('Good'))),
  ('customer: cannot save a pending one', pg_temp.code('select public.save_worker(pg_temp.wid(''Pend''))') = 'P0002'),
  ('customer: checkout of a pending one', (select status = 'not_available' and display_name is null from public.get_checkout(pg_temp.wid('Pend')))),
  ('customer: checkout of a verified one', (select status <> 'not_available' from public.get_checkout(pg_temp.wid('Good')))),
  ('customer: unlock of a pending one', (select status = 'not_available' from public.start_contact_unlock(pg_temp.wid('Pend'))));
select pg_temp.as_user('user_t15A');
insert into t_results (check_name, ok) values
  ('admin as a customer: unlock of a pending one', (select status = 'not_available' from public.start_contact_unlock(pg_temp.wid('Pend'))));

-- Status moves ---------------------------------------------------------------------------
insert into t_results (check_name, ok) values
  ('move: pending to verified needs checks', pg_temp.code('select public.admin_review_worker(pg_temp.wid(''Pend''), ''verified'', ''{references_called}'')') = 'DW013'),
  ('move: pending to verified', pg_temp.code('select public.admin_review_worker(pg_temp.wid(''Pend''), ''verified'', ''{id_seen,phone_confirmed,references_called}'')') = 'ok'),
  ('move: verified twice refused', pg_temp.code('select public.admin_review_worker(pg_temp.wid(''Pend''), ''verified'', ''{id_seen,phone_confirmed}'')') = 'DW009'),
  ('move: verified to rejected needs a note', pg_temp.code('select public.admin_review_worker(pg_temp.wid(''Pend''), ''rejected'')') = 'DW012'),
  ('move: verified to rejected', pg_temp.code('select public.admin_review_worker(pg_temp.wid(''Pend''), ''rejected'', ''{}'', ''Secret reason'')') = 'ok'),
  ('move: rejected to pending', pg_temp.code('select public.admin_review_worker(pg_temp.wid(''Pend''), ''pending'')') = 'ok'),
  ('move: suspended is not a review decision', pg_temp.code('select public.admin_review_worker(pg_temp.wid(''Pend''), ''suspended'', ''{}'', ''x'')') = '22023'),
  ('move: restore what is not suspended', (select not ok and code = 'DW009' from pg_temp.bulk('{Pend}', 'restore'))),
  ('move: suspend needs a note', pg_temp.code('select * from pg_temp.bulk(''{Pend}'', ''suspend'')') = 'DW012');
insert into t_results (check_name, ok) select 'suspend all four', count(*) = 4 and bool_and(ok) from pg_temp.bulk('{Draft,Pend,Good,Bad}', 'suspend', 'Complaint');
insert into t_results (check_name, ok) values
  ('suspended: remembers', (pg_temp.w('Good')).suspended_from = 'verified' and (pg_temp.w('Bad')).suspended_from = 'rejected' and (pg_temp.w('Pend')).suspended_from = 'pending'),
  ('suspended: twice refused', (select not ok and code = 'DW009' from pg_temp.bulk('{Good}', 'suspend', 'x'))),
  ('suspended: no review', pg_temp.code('select public.admin_review_worker(pg_temp.wid(''Good''), ''verified'', ''{id_seen,phone_confirmed}'')') = 'DW009'),
  ('suspended: editing keeps it', pg_temp.save('Good', pg_temp.wid('Good')) is not null and (pg_temp.w('Good')).verification_status = 'suspended');
set local role anon;
select pg_temp.as_user(null);
insert into t_results (check_name, ok) values ('suspended: not public', (select count(*) = 0 from public.search_public_workers('T15')));
set local role authenticated;
select pg_temp.as_user('user_t15D');
insert into t_results (check_name, ok) values
  ('suspended: leaves saved list', (select count(*) = 0 from public.list_my_saved_workers())),
  ('suspended: cannot be bought', (select status = 'not_available' from public.get_checkout(pg_temp.wid('Good'))));
select pg_temp.as_user('user_t15A');
insert into t_results (check_name, ok) select 'restore all four', count(*) = 4 and bool_and(ok) from pg_temp.bulk('{Draft,Pend,Good,Bad}', 'restore');
insert into t_results (check_name, ok) values
  ('restored: to the earlier status', (pg_temp.w('Good')).verification_status = 'verified' and (pg_temp.w('Bad')).verification_status = 'rejected'
     and (pg_temp.w('Pend')).verification_status = 'pending' and (pg_temp.w('Good')).suspended_from is null),
  ('history: one row per change', (select array_agg(new_status order by id) = '{verified,rejected,pending,suspended,pending}' from pg_temp.history('Pend'))),
  ('audit: one event per change', pg_temp.events('worker_verified', 'Pend') = 1 and pg_temp.events('worker_rejected', 'Pend') = 1
     and pg_temp.events('worker_status_changed', 'Pend') = 1 and pg_temp.events('worker_suspended', 'Pend') = 1 and pg_temp.events('worker_restored', 'Pend') = 1);

-- Publishing, price and bulk --------------------------------------------------------------------
insert into t_results (check_name, ok) select 'bulk: good and bad together', bool_and(case n when 'Draft' then not ok and code = 'DW010' and detail = 'phone,bio,skills,languages,consent' else ok end) and count(*) = 2
  from pg_temp.bulk('{Draft,Bad}', 'publish');
insert into t_results (check_name, ok) values
  ('bulk: the good one went through', (pg_temp.w('Bad')).is_listed and not (pg_temp.w('Draft')).is_listed),
  ('bulk: price', (select bool_and(ok) and count(*) = 2 from pg_temp.bulk('{Bad,Pend}', 'set_price', null, 7500))),
  ('bulk: repeated ids count once', (select count(*) = 1 from public.admin_update_workers(array[pg_temp.wid('Bad'), pg_temp.wid('Bad')], 'unpublish'))),
  ('bulk: unknown worker', (select not ok and code = 'P0002' from public.admin_update_workers(array[gen_random_uuid()], 'publish'))),
  ('bulk: none refused', pg_temp.code('select * from public.admin_update_workers(''{}'', ''publish'')') = '22023'),
  ('bulk: 101 refused', pg_temp.code('select * from public.admin_update_workers(array(select gen_random_uuid() from generate_series(1, 101)), ''publish'')') = '22023'),
  ('bulk: unknown action refused', pg_temp.code('select * from public.admin_update_workers(array[gen_random_uuid()], ''delete'')') = '22023'),
  ('bulk: verify is not a bulk action', pg_temp.code('select * from public.admin_update_workers(array[gen_random_uuid()], ''verify'')') = '22023'),
  ('bulk: price out of range', pg_temp.code('select * from public.admin_update_workers(array[gen_random_uuid()], ''set_price'', null, 99)') = '22023'
     and pg_temp.code('select * from public.admin_update_workers(array[gen_random_uuid()], ''set_price'')') = '22023');
insert into t_results (check_name, ok) values
  ('price: stored, audited once', (pg_temp.w('Bad')).unlock_price_santim = 7500 and pg_temp.events('worker_price_changed', 'Bad') = 1),
  ('unpublish: audited', not (pg_temp.w('Bad')).is_listed and pg_temp.events('worker_hidden', 'Bad') = 1),
  ('edit: published worker cannot lose its phone', pg_temp.code('select pg_temp.save(''Pend'', pg_temp.wid(''Pend''), p_phone => null)') = 'DW010');

-- Photos --------------------------------------------------------------------------------------------
insert into t_results (check_name, ok) values
  ('photo: needs consent', pg_temp.code('select public.admin_add_worker_photo(pg_temp.wid(''Draft''), pg_temp.key(''Draft'', ''aa''))') = 'DW007'),
  ('photo: another worker''s key refused', pg_temp.code('select public.admin_add_worker_photo(pg_temp.wid(''Pend''), pg_temp.key(''Good'', ''aa''))') = 'DW006');
select public.admin_add_worker_photo(pg_temp.wid('Pend'), pg_temp.key('Pend', h)) from unnest('{a1,a2,a3,a4,a5}'::text[]) h;
insert into t_results (check_name, ok) values
  ('photo: first is main', (select count(*) = 5 and count(*) filter (where is_main) = 1 and bool_or(is_main and photo_key like '%a1.webp') from pg_temp.photos('Pend'))),
  ('photo: sixth refused', pg_temp.code('select public.admin_add_worker_photo(pg_temp.wid(''Pend''), pg_temp.key(''Pend'', ''a6''))') = 'DW011'),
  ('photo: pending worker has no public copy', (select bool_and(public_key is null) from pg_temp.photos('Pend')) and (pg_temp.w('Pend')).photo_key is null),
  ('photo: detail lists ids, not keys', (select jsonb_array_length(photos) = 5 and photos::text not like '%webp%' from public.admin_get_worker(pg_temp.wid('Pend')))),
  ('photo: keys for signing', (select count(*) = 5 from public.admin_photo_keys(array(select id from pg_temp.photos('Pend'))))),
  ('photo: other worker''s photo id refused', pg_temp.code('select public.admin_set_main_photo(pg_temp.wid(''Good''), (select id from pg_temp.photos(''Pend'') limit 1))') = 'P0002'
     and pg_temp.code('select public.admin_remove_worker_photo(pg_temp.wid(''Good''), (select id from pg_temp.photos(''Pend'') limit 1))') = 'P0002');

-- Going public asks for one copy; the copy counts only once it exists.
select public.admin_review_worker(pg_temp.wid('Pend'), 'verified', '{id_seen,phone_confirmed}');
create temp table t_k (n text primary key, k text) on commit drop;
grant all on t_k to authenticated, service_role;
insert into t_k select 'first', public_key from pg_temp.photos('Pend') where is_main;
insert into t_results (check_name, ok) values
  ('publish photo: one job, main only', (select k is not null and pg_temp.jobs('r2_publish_photo', k) = 1 from t_k where n = 'first')
     and (select count(*) = 1 from pg_temp.photos('Pend') where public_key is not null)),
  ('publish photo: public key is not the private one', (select count(*) = 0 from pg_temp.photos('Pend') where public_key = photo_key)),
  ('publish photo: not shown before the copy', (pg_temp.w('Pend')).photo_key is null);
select pg_temp.save('Pend', pg_temp.wid('Pend'));
insert into t_results (check_name, ok) values
  ('publish photo: saving again asks for nothing', (select count(*) = 1 from pg_temp.photos('Pend') p, t_k where p.public_key = t_k.k));
set local role service_role;
insert into t_results (check_name, ok) values ('publish photo: finished copy is used', (select public.finish_photo_publish(k) from t_k where n = 'first'));
set local role authenticated;
insert into t_results (check_name, ok) values
  ('publish photo: now public', (select k from t_k where n = 'first') = (pg_temp.w('Pend')).photo_key),
  ('publish photo: the log does not blame the system', pg_temp.events('worker_updated', 'Pend') = 0);

-- A new main photo: the old copy goes, a new one is asked for.
select public.admin_set_main_photo(pg_temp.wid('Pend'), (select id from pg_temp.photos('Pend') where photo_key like '%a3.webp'));
insert into t_k select 'second', public_key from pg_temp.photos('Pend') where is_main;
insert into t_results (check_name, ok) values
  ('main photo: changed', (select photo_key like '%a3.webp' from pg_temp.photos('Pend') where is_main)),
  ('main photo: old copy deleted, not shown', (select pg_temp.jobs('r2_delete_public', k) = 1 from t_k where n = 'first') and (pg_temp.w('Pend')).photo_key is null),
  ('main photo: new copy asked for', (select pg_temp.jobs('r2_publish_photo', k) = 1 from t_k where n = 'second')),
  ('main photo: audited', pg_temp.events('worker_main_photo_changed', 'Pend') = 1 and pg_temp.events('worker_photo_added', 'Pend') = 5);

-- Suspended while the copy is being made: the late copy is deleted again.
select 1 from pg_temp.bulk('{Pend}', 'suspend', 'x');
reset role;
update private.outbox_jobs set status = 'done' where kind = 'r2_delete_public' and payload ->> 'key' = (select k from t_k where n = 'second');
set local role service_role;
insert into t_results (check_name, ok) values ('late copy: refused', (select not public.finish_photo_publish(k) from t_k where n = 'second'));
reset role;
insert into t_results (check_name, ok) values
  ('late copy: deleted again', (select status = 'pending' and attempts = 0 from private.outbox_jobs where kind = 'r2_delete_public' and payload ->> 'key' = (select k from t_k where n = 'second'))),
  ('late copy: never shown', (pg_temp.w('Pend')).photo_key is null),
  ('suspended: originals are kept', (select count(*) = 5 and bool_and(public_key is null) from pg_temp.photos('Pend')));
set local role authenticated;
select 1 from pg_temp.bulk('{Pend}', 'restore');
insert into t_k select 'third', public_key from pg_temp.photos('Pend') where is_main;
set local role service_role;
insert into t_results (check_name, ok) values ('restore: photo comes back', (select public.finish_photo_publish(k) from t_k where n = 'third'));
set local role authenticated;
insert into t_results (check_name, ok) values ('restore: same main photo, new copy', (select k from t_k where n = 'third') = (pg_temp.w('Pend')).photo_key
  and (select count(distinct k) = 3 from t_k));

-- Removing the main photo promotes the oldest left.
select public.admin_remove_worker_photo(pg_temp.wid('Pend'), (select id from pg_temp.photos('Pend') where is_main));
insert into t_results (check_name, ok) values
  ('remove main: original and copy deleted', pg_temp.jobs('r2_delete_private', pg_temp.key('Pend', 'a3')) = 1 and (select pg_temp.jobs('r2_delete_public', k) = 1 from t_k where n = 'third')),
  ('remove main: oldest takes over', (select count(*) = 4 and count(*) filter (where is_main) = 1 and bool_or(is_main and public_key is not null) from pg_temp.photos('Pend'))),
  ('remove main: old photo not shown', (pg_temp.w('Pend')).photo_key is null);
-- Consent withdrawn: hidden, and every photo goes.
select pg_temp.save('Pend', pg_temp.wid('Pend'), p_listed => false, p_consent => false);
insert into t_results (check_name, ok) values
  ('consent withdrawn: no photos left', (select count(*) = 0 from pg_temp.photos('Pend')) and pg_temp.jobs('r2_delete_private') = 5);

-- Purchased contacts are permanent ---------------------------------------------------------------------
reset role;
with pay as (
  insert into public.payments (customer_id, worker_id, amount_santim, provider, provider_reference, status, succeeded_at)
  values ('user_t15C', pg_temp.wid('Good'), 5000, 'zz', 'ref-0015-1', 'succeeded', now()) returning id, worker_id
)
insert into public.contact_purchases (customer_id, worker_id, payment_id, price_santim) select 'user_t15C', worker_id, id, 5000 from pay;
insert into public.payments (customer_id, worker_id, amount_santim, provider, provider_reference, mode)
values ('user_t15D', pg_temp.wid('Good'), 5000, 'zz', 'ref-0015-2', 'live');

-- Whatever the admin does, the buyer still has the number and nobody else does.
create function pg_temp.buyer_keeps(p_when text) returns void language plpgsql as $$
begin
  perform pg_temp.as_user('user_t15C');
  insert into t_results (check_name, ok) values
    ('buyer keeps the number: ' || p_when, (select status = 'unlocked' and phone_e164 = '+251900000150' from public.get_worker_contact(pg_temp.wid('Good')))
      and (select count(*) = 1 and bool_and(phone_e164 = '+251900000150') from public.list_my_contacts())
      and (select status = 'already_unlocked' from public.get_checkout(pg_temp.wid('Good')))
      and (select count(*) = 1 from public.worker_contacts));
  perform pg_temp.as_user('user_t15D');
  insert into t_results (check_name, ok) values
    ('others do not: ' || p_when, (select status = 'locked' and phone_e164 is null from public.get_worker_contact(pg_temp.wid('Good')))
      and (select count(*) = 0 from public.worker_contacts) and (select count(*) = 0 from public.list_my_contacts()));
  perform pg_temp.as_user('user_t15A');
end $$;
set local role authenticated;
select pg_temp.as_user('user_t15A');
select pg_temp.buyer_keeps('public');
select 1 from pg_temp.bulk('{Good}', 'set_price', null, 9900);
select pg_temp.buyer_keeps('new price');
select 1 from pg_temp.bulk('{Good}', 'suspend', 'Complaint');
select pg_temp.buyer_keeps('suspended');
select 1 from pg_temp.bulk('{Good}', 'restore');
select 1 from pg_temp.bulk('{Good}', 'unpublish');
select pg_temp.buyer_keeps('unpublished');
select public.admin_review_worker(pg_temp.wid('Good'), 'rejected', '{}', 'x');
select pg_temp.buyer_keeps('rejected');
update public.categories set is_active = false where slug = 't15-cooks';
select pg_temp.buyer_keeps('inactive category');
insert into t_results (check_name, ok) values
  ('bought: cannot be deleted', pg_temp.code('select public.admin_delete_worker(pg_temp.wid(''Good''))') = 'DW001'),
  ('bought: phone cannot be cleared', pg_temp.code('select pg_temp.save(''Good'', pg_temp.wid(''Good''), p_listed => false, p_phone => null)') = 'DW008');
reset role;
insert into t_results (check_name, ok) values
  ('bought: owner cannot delete the worker', pg_temp.code('delete from public.workers where id = pg_temp.wid(''Good'')') in ('23503', '23001', 'DW008')),
  ('bought: owner cannot delete the phone', pg_temp.code('delete from public.worker_contacts where worker_id = pg_temp.wid(''Good'')') = 'DW008'),
  ('past purchase and open payment keep their price', (select price_santim = 5000 from public.contact_purchases where customer_id = 'user_t15C')
     and (select amount_santim = 5000 and status = 'pending' from public.payments where provider_reference = 'ref-0015-2'));
set local role authenticated;
select pg_temp.buyer_keeps('after refused deletes');
select pg_temp.save('Good', pg_temp.wid('Good'), p_listed => false, p_phone => '+251900000151');
select pg_temp.as_user('user_t15C');
insert into t_results (check_name, ok) values ('bought: buyer sees a changed number', (select phone_e164 = '+251900000151' from public.get_worker_contact(pg_temp.wid('Good'))));
-- A payment already open when the worker left the site still gives access.
set local role service_role;
insert into t_results (check_name, ok) values ('open payment still counts', public.record_verified_payment('zz', 'ref-0015-2', 'tx-0015', 5000, 'ETB', 'live') = 'recorded');
set local role authenticated;
select pg_temp.as_user('user_t15D');
insert into t_results (check_name, ok) values ('open payment gave access', (select status = 'unlocked' from public.get_worker_contact(pg_temp.wid('Good'))));

-- Delete, private details and the log ----------------------------------------------------------------------
select pg_temp.as_user('user_t15A');
select public.admin_save_worker(pg_temp.wid('Draft'), 'T15 Draft', 'Cook', 't15-cooks', 'Adama', 'adama', 3, '', '{}', '{}', 'flexible', 5000, false, false, null, 'Another Name', 'p15@example.test', 'Bole');
insert into t_results (check_name, ok) values ('audit: private change names the field only', pg_temp.events('worker_private_details_changed', 'Draft') = 1);
reset role;
insert into t_results (check_name, ok) values
  ('log: no names, emails, phones or notes', (select count(*) = 0 from private.audit_events
     where details::text ~* 'another name|private |@example|\+2519|secret reason|complaint|passport' and occurred_at = now())),
  ('log: the admin, not the system', (select bool_and(actor_id = 'user_t15A') from private.audit_events
     where worker_id in (select id from public.workers where display_name like 'T15 %') and area = 'worker'));
set local role authenticated;
select public.admin_delete_worker(pg_temp.wid('Draft'));
insert into t_results (check_name, ok) values ('delete: a worker nobody bought', pg_temp.wid('Draft') is null);
reset role;

select check_name, ok from t_results order by ok nulls first, n;

rollback;
