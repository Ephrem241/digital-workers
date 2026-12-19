-- Access rules for searching, sorting, comparing and clearing saved workers
-- (spec 0008), run as one transaction that rolls back. Paste into the SQL
-- editor (or execute_sql): every row must have ok = true.

begin;

create temp table t_results (check_name text, ok boolean) on commit drop;
grant insert, select on t_results to anon, authenticated;

-- Fixtures (as the table owner) ---------------------------------------------
insert into public.profiles (id, full_name, role, email) values
  ('user_t12A', 'Customer A', 'customer', 'a12@example.test'),
  ('user_t12B', 'Customer B', 'customer', 'b12@example.test');

insert into public.categories (slug, name, is_active) values
  ('t12-active', 'Zebracat', true), ('t12-inactive', 'Closedcat', false);

insert into public.workers (display_name, profession, category_id, location, location_slug, years_experience,
                            skills, languages, unlock_price_santim, is_listed, consent_recorded_at, verification_status)
select v.n, v.p, (select id from public.categories where slug = v.c), 'Addis Ababa', 'addis-ababa', v.y,
       '{Cleaning}', '{Amharic}', v.price, true, now(), v.s
from (values
  ('T12 Cara', 'Tester',  't12-active',   3, 9000, 'verified'),
  ('T12 Abel', 'Painter', 't12-active',   9, 5000, 'verified'),
  ('T12 Beza', 'Tester',  't12-active',   1, 7000, 'verified'),
  ('T12 Dawit', 'Tester', 't12-active',   5, 8000, 'verified'),
  ('T12 Susp', 'Tester',  't12-active',   5, 8000, 'suspended'),
  ('T12 Closed', 'Tester','t12-inactive', 5, 8000, 'verified')
) as v(n, p, c, y, price, s);

create temp table t_ids as select display_name as n, id from public.workers where display_name like 'T12 %';
grant select on t_ids to anon, authenticated;
create function pg_temp.wid(p text) returns uuid language sql as $$ select id from t_ids where n = 'T12 ' || p $$;

-- A saved all six (two became non-public later); B saved only Dawit.
insert into public.saved_workers (customer_id, worker_id, created_at)
select 'user_t12A', id, now() - case n
  when 'T12 Cara' then interval '1 min' when 'T12 Abel' then interval '2 min'
  when 'T12 Beza' then interval '3 min' else interval '9 min' end
from t_ids where n <> 'T12 Dawit';
insert into public.saved_workers (customer_id, worker_id) select 'user_t12B', id from t_ids where n = 'T12 Dawit';

-- A bought Cara; A's access to Beza was revoked; B bought Abel.
with pay as (
  insert into public.payments (customer_id, worker_id, amount_santim, provider, provider_reference, status, succeeded_at)
  values ('user_t12A', pg_temp.wid('Cara'), 9000, 'test', 'ref-0012-1', 'succeeded', now()),
         ('user_t12A', pg_temp.wid('Beza'), 7000, 'test', 'ref-0012-2', 'succeeded', now()),
         ('user_t12B', pg_temp.wid('Abel'), 5000, 'test', 'ref-0012-3', 'succeeded', now())
  returning id, customer_id, worker_id, amount_santim
)
insert into public.contact_purchases (customer_id, worker_id, payment_id, price_santim, revoked_at)
select customer_id, worker_id, id, amount_santim,
       case when worker_id = pg_temp.wid('Beza') then now() end
from pay;

-- Signed out ------------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ begin
  perform 1 from public.list_my_saved_workers();
  insert into t_results values ('anon: list denied', false);
exception when insufficient_privilege then
  insert into t_results values ('anon: list denied', true);
end $$;
do $$ begin
  perform public.clear_my_saved_workers();
  insert into t_results values ('anon: clear denied', false);
exception when insufficient_privilege then
  insert into t_results values ('anon: clear denied', true);
end $$;

-- Signed-in role but no user id in the token
set local role authenticated;
set local request.jwt.claims = '{"role":"authenticated"}';
do $$ begin
  perform 1 from public.list_my_saved_workers();
  insert into t_results values ('no user id: list denied', false);
exception when insufficient_privilege then
  insert into t_results values ('no user id: list denied', true);
end $$;

-- Customer A --------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"user_t12A","role":"authenticated"}';

insert into t_results
select 'A: ' || label, got is not distinct from want
from (values
  ('recent order, public workers only',
    (select array_agg(display_name) from public.list_my_saved_workers(20, 0)),
    array['T12 Cara', 'T12 Abel', 'T12 Beza']),
  ('sort by name', (select array_agg(display_name) from public.list_my_saved_workers(p_sort => 'name')),
    array['T12 Abel', 'T12 Beza', 'T12 Cara']),
  ('sort by experience', (select array_agg(display_name) from public.list_my_saved_workers(p_sort => 'experience')),
    array['T12 Abel', 'T12 Cara', 'T12 Beza']),
  ('sort price low', (select array_agg(display_name) from public.list_my_saved_workers(p_sort => 'price-low')),
    array['T12 Abel', 'T12 Beza', 'T12 Cara']),
  ('sort price high', (select array_agg(display_name) from public.list_my_saved_workers(p_sort => 'price-high')),
    array['T12 Cara', 'T12 Beza', 'T12 Abel']),
  ('unknown sort is recent', (select array_agg(display_name) from public.list_my_saved_workers(p_sort => 'x; drop')),
    array['T12 Cara', 'T12 Abel', 'T12 Beza']),
  ('search by name', (select array_agg(display_name) from public.list_my_saved_workers(p_query => 'ABEL')),
    array['T12 Abel']),
  ('search by profession', (select array_agg(display_name) from public.list_my_saved_workers(p_query => 'paint')),
    array['T12 Abel']),
  ('search by category', (select array_agg(display_name) from public.list_my_saved_workers(p_query => 'zebracat beza')),
    array['T12 Beza']),
  ('a typed % matches literally', (select array_agg(display_name) from public.list_my_saved_workers(p_query => '%')), null),
  ('second page', (select array_agg(display_name) from public.list_my_saved_workers(2, 2)), array['T12 Beza']),
  ('compare returns the chosen ones',
    (select array_agg(display_name) from public.list_my_saved_workers(p_worker_ids => array[pg_temp.wid('Beza'), pg_temp.wid('Abel')])),
    array['T12 Abel', 'T12 Beza']),
  ('compare hides B''s saved worker and suspended ones',
    (select array_agg(display_name) from public.list_my_saved_workers(p_worker_ids => array[pg_temp.wid('Dawit'), pg_temp.wid('Susp')])), null)
) as v(label, got, want);

insert into t_results values
  ('A: total count', (select bool_and(total_count = 3) from public.list_my_saved_workers(1, 0))),
  ('A: summary counts the same 3', (select saved_count = 3 from public.get_my_dashboard_summary())),
  ('A: has_contact only for own, non-revoked purchase',
    (select bool_and(has_contact = (display_name = 'T12 Cara')) from public.list_my_saved_workers())),
  ('A: no phone column', (select not exists (
    select 1 from public.list_my_saved_workers() r, jsonb_object_keys(to_jsonb(r)) k where k ~* 'phone'))),
  ('A: comparison fields present', (select bool_and(skills = '{Cleaning}' and languages = '{Amharic}' and availability = 'flexible')
    from public.list_my_saved_workers()));

do $$ begin
  perform 1 from public.list_my_saved_workers(p_worker_ids => array(select id from t_ids limit 4));
  insert into t_results values ('A: comparing 4 refused', false);
exception when sqlstate '22023' then
  insert into t_results values ('A: comparing 4 refused', true);
end $$;
do $$ begin
  perform public.save_worker(pg_temp.wid('Susp'));
  insert into t_results values ('A: saving a suspended worker fails', false);
exception when sqlstate 'P0002' then
  insert into t_results values ('A: saving a suspended worker fails', true);
end $$;

insert into t_results values ('A: save Cara again', public.save_worker(pg_temp.wid('Cara')));
insert into t_results values ('A: no duplicate',
  (select count(*) = 1 from public.saved_workers where worker_id = pg_temp.wid('Cara')));
insert into t_results values ('A: unsave a purchased worker', public.unsave_worker(pg_temp.wid('Cara')));
insert into t_results values ('A: purchase kept after unsave', (select contacts_count = 1 from public.get_my_dashboard_summary()));
insert into t_results values ('A: clear removes the remaining 4 rows', public.clear_my_saved_workers() = 4);
insert into t_results values
  ('A: list empty after clear', (select count(*) = 0 from public.list_my_saved_workers())),
  ('A: purchase kept after clear', (select count(*) = 1 from public.list_my_contacts(20, 0) where display_name = 'T12 Cara'));

-- Customer B --------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"user_t12B","role":"authenticated"}';
insert into t_results values
  ('B: list untouched by A''s clear',
    (select array_agg(display_name) = array['T12 Dawit'] from public.list_my_saved_workers()));

reset role;
select check_name, ok from t_results order by ok nulls first, check_name;

rollback;
