-- Photo keys and the outbox after spec 0004, run as one transaction that
-- rolls back. Every result row must have ok = true.

begin;

create temp table t_results (check_name text, ok boolean);
grant insert, select on t_results to anon, authenticated;

insert into public.profiles (id, full_name, role) values
  ('user_testAdmin', 'Admin', 'super_admin'),
  ('user_testA', 'Customer A', 'customer');

create temp table t_w as
  select id from public.workers where is_listed order by created_at limit 3;
create temp table t_ids as select
  (select id from t_w order by id limit 1) as w1,
  (select id from t_w order by id offset 1 limit 1) as w2,
  (select id from t_w order by id offset 2 limit 1) as w3;
grant select on t_ids to authenticated;

-- Customer cannot set photos -----------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"user_testA","role":"authenticated"}';
do $$ begin
  perform public.admin_set_worker_photo((select w1 from t_ids),
    'workers/' || (select w1 from t_ids) || '/0123456789abcdef0123456789abcdef.webp');
  insert into t_results values ('customer: set photo refused', false);
exception when insufficient_privilege then
  insert into t_results values ('customer: set photo refused', true);
end $$;
do $$ begin
  perform public.claim_outbox_jobs(5);
  insert into t_results values ('customer: claim_outbox_jobs refused', false);
exception when insufficient_privilege then
  insert into t_results values ('customer: claim_outbox_jobs refused', true);
end $$;

-- Admin ---------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"user_testAdmin","role":"authenticated"}';
select public.admin_set_worker_photo((select w1 from t_ids),
  'workers/' || (select w1 from t_ids) || '/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp');
do $$ begin
  perform public.admin_set_worker_photo((select w1 from t_ids),
    'workers/' || (select w2 from t_ids) || '/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.webp');
  insert into t_results values ('admin: other worker''s key refused (DW006)', false);
exception when sqlstate 'DW006' then
  insert into t_results values ('admin: other worker''s key refused (DW006)', true);
end $$;
-- Replace: the old key gets one job.
select public.admin_set_worker_photo((select w1 from t_ids),
  'workers/' || (select w1 from t_ids) || '/cccccccccccccccccccccccccccccccc.webp');
-- Remove: the replacement gets a job.
select public.admin_set_worker_photo((select w1 from t_ids), null);

-- Hide with a photo, while replacing it in the same update: both keys get jobs.
select public.admin_set_worker_photo((select w2 from t_ids),
  'workers/' || (select w2 from t_ids) || '/dddddddddddddddddddddddddddddddd.webp');
update public.workers set is_listed = false,
  photo_key = 'workers/' || (select w2 from t_ids) || '/eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee.webp'
  where id = (select w2 from t_ids);
do $$ begin
  perform public.admin_set_worker_photo((select w2 from t_ids),
    'workers/' || (select w2 from t_ids) || '/ffffffffffffffffffffffffffffffff.webp');
  insert into t_results values ('admin: photo on hidden worker refused (DW007)', false);
exception when sqlstate 'DW007' then
  insert into t_results values ('admin: photo on hidden worker refused (DW007)', true);
end $$;

-- Delete a worker with a photo (no purchases): one job.
select public.admin_set_worker_photo((select w3 from t_ids),
  'workers/' || (select w3 from t_ids) || '/abababababababababababababababab.webp');
select public.admin_delete_worker((select w3 from t_ids));

reset role;
insert into t_results values
  ('hidden worker has no photo',
     (select photo_key is null from public.workers where id = (select w2 from t_ids))),
  ('jobs: replace, remove, hide x2, delete = 5',
     (select count(*) from private.outbox_jobs where idempotency_key like 'r2_delete_public:workers/%') = 5),
  ('jobs: the replaced key',
     exists (select 1 from private.outbox_jobs where payload ->> 'key' like '%/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp')),
  ('jobs: the hidden worker''s new key too',
     exists (select 1 from private.outbox_jobs where payload ->> 'key' like '%/eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee.webp')),
  ('jobs: deleted worker''s key',
     exists (select 1 from private.outbox_jobs where payload ->> 'key' like '%/abababababababababababababababab.webp'));

-- Enqueue is idempotent.
select private.enqueue_r2_delete('workers/' || (select w1 from t_ids) || '/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp');
insert into t_results values
  ('enqueue twice keeps one job',
     (select count(*) from private.outbox_jobs where payload ->> 'key' like '%/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp') = 1);

-- Retry rules (as owner, standing in for the service role).
create temp table t_claim as select * from public.claim_outbox_jobs(50);
insert into t_results values
  ('claim takes all 5, attempts = 1',
     (select count(*) = 5 and bool_and(attempts = 1) from t_claim));
select public.finish_outbox_job((select min(id) from t_claim), true);
select public.finish_outbox_job((select max(id) from t_claim), false, 'R2 said no');
insert into t_results values
  ('finish ok -> done',
     (select status = 'done' from private.outbox_jobs where id = (select min(id) from t_claim))),
  ('finish error -> pending, retry in 2 min',
     (select status = 'pending' and next_attempt_at > now() + interval '1 minute'
        and last_error = 'R2 said no'
      from private.outbox_jobs where id = (select max(id) from t_claim))),
  ('not due yet -> not claimed again',
     not exists (select 1 from public.claim_outbox_jobs(50)));
update private.outbox_jobs set attempts = 8, status = 'running'
  where id = (select max(id) from t_claim);
select public.finish_outbox_job((select max(id) from t_claim), false, 'still failing');
insert into t_results values
  ('8th failure -> failed',
     (select status = 'failed' from private.outbox_jobs where id = (select max(id) from t_claim)));

set local role authenticated;
set local request.jwt.claims = '{"sub":"user_testAdmin","role":"authenticated"}';
insert into t_results values
  ('admin sees the failed job',
     (select count(*) from public.admin_list_failed_jobs()) = 1);
reset role;

select check_name, ok from t_results order by ok, check_name;

rollback;
