-- 0018: admin transactions and payment management (spec 0014).
--
--   * payments, contact_purchases and refunds are written only by functions.
--     Triggers refuse a changed amount, a delete and an unknown status move.
--   * private.payment_events logs what a provider told us, without its
--     payload, and makes a repeated webhook harmless.
--   * An admin can settle a payment issue with a note. That never gives access.
--   * Pending payments are checked again through the outbox.
--   * Figures, filters, history and export for /admin/payments.
--
-- record_verified_payment and close_unpaid_payment (0013) do not change: they
-- stay the only way to turn money into access or to close a payment.
-- No provider is chosen, so payment_providers is still empty.
--
-- Error codes the app maps to messages:
--   DW017  too many rows to export     DW018  a financial record cannot change so
--   DW019  no open issue to settle     DW020  this payment cannot be checked

-- 1. Tables ---------------------------------------------------------------------

alter table public.payments add column issue_resolved_at timestamptz;

comment on column public.payments.issue_resolved_at is
  'When an admin settled the issue. The note is in private.payment_issue_resolutions: customers can read this row.';

create table private.payment_events (
  id            bigint generated always as identity primary key,
  provider      text not null references public.payment_providers (code),
  event_id      text not null check (char_length(event_id) between 1 and 200),
  source        text not null check (source in ('webhook', 'check')),
  event_type    text not null default '' check (char_length(event_type) <= 80),
  payment_id    uuid references public.payments (id),
  reference     text check (char_length(reference) <= 200),
  -- Null until handled. 'error' is not final: the event may be tried again.
  outcome       text check (outcome in (
                  'recorded', 'already_recorded', 'needs_review', 'closed',
                  'still_pending', 'unknown_reference', 'ignored', 'error')),
  error_code    text check (char_length(error_code) <= 80),
  deliveries    integer not null default 1,
  received_at   timestamptz not null default now(),
  processed_at  timestamptz,
  constraint payment_events_provider_event_key unique (provider, event_id)
);

comment on table private.payment_events is
  'One row per provider event. Never store the payload: it holds names and phone numbers.';

create index payment_events_payment_idx on private.payment_events (payment_id, received_at);

create table private.payment_issue_resolutions (
  id           bigint generated always as identity primary key,
  payment_id   uuid not null references public.payments (id),
  issue        text not null,
  note         text not null check (char_length(note) between 1 and 500),
  resolved_by  text references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now()
);

create index payment_issue_resolutions_payment_idx
  on private.payment_issue_resolutions (payment_id, id desc);

alter table private.payment_events enable row level security;
alter table private.payment_issue_resolutions enable row level security;
revoke all on private.payment_events, private.payment_issue_resolutions
  from public, anon, authenticated, service_role;

create index payments_provider_created_idx on public.payments (provider, created_at desc);
create index payments_worker_idx on public.payments (worker_id);
create index payments_reference_trgm_idx on public.payments
  using gin (provider_reference extensions.gin_trgm_ops);
create index payments_transaction_trgm_idx on public.payments
  using gin (provider_transaction_id extensions.gin_trgm_ops);
create index payments_open_issue_idx on public.payments (created_at)
  where issue is not null and issue_resolved_at is null;
create index audit_events_payment_idx on private.audit_events (payment_id, occurred_at)
  where payment_id is not null;

-- 2. Financial records cannot be rewritten ----------------------------------------

revoke insert, update, delete, truncate on public.payments, public.contact_purchases, public.refunds
  from service_role;

create function private.guard_payments()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'A payment cannot be deleted.' using errcode = 'DW018';
  end if;

  if (new.id, new.amount_santim, new.currency, new.provider, new.provider_reference, new.mode, new.created_at)
     is distinct from
     (old.id, old.amount_santim, old.currency, old.provider, old.provider_reference, old.mode, old.created_at)
     -- Only cleared, when the account or the worker is deleted.
     or (new.customer_id is distinct from old.customer_id and new.customer_id is not null)
     or (new.worker_id is distinct from old.worker_id and new.worker_id is not null) then
    raise exception 'This part of a payment cannot change.' using errcode = 'DW018';
  end if;

  if new.status is distinct from old.status and not (
    (old.status = 'pending' and new.status in ('succeeded', 'failed', 'cancelled'))
    -- The provider confirmed the money after all.
    or (old.status in ('failed', 'cancelled') and new.status in ('succeeded', 'failed'))
    or (old.status = 'succeeded' and new.status = 'refunded')
  ) then
    raise exception 'A payment cannot go from % to %.', old.status, new.status using errcode = 'DW018';
  end if;

  -- A new problem is open again, even if an earlier one was settled.
  if new.issue is distinct from old.issue then
    new.issue_resolved_at := null;
  end if;
  return new;
end;
$$;

create function private.guard_contact_purchases()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.id, new.customer_id, new.worker_id, new.payment_id, new.price_santim, new.created_at)
     is distinct from
     (old.id, old.customer_id, old.worker_id, old.payment_id, old.price_santim, old.created_at)
     or (old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at) then
    raise exception 'This part of a purchase cannot change.' using errcode = 'DW018';
  end if;
  return new;
end;
$$;

create function private.guard_refunds()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE'
     or (to_jsonb(new) - 'recorded_by') is distinct from (to_jsonb(old) - 'recorded_by')
     or (new.recorded_by is distinct from old.recorded_by and new.recorded_by is not null) then
    raise exception 'A refund cannot be changed.' using errcode = 'DW018';
  end if;
  return new;
end;
$$;

create trigger payments_guard before update or delete on public.payments
  for each row execute function private.guard_payments();
create trigger contact_purchases_guard before update on public.contact_purchases
  for each row execute function private.guard_contact_purchases();
create trigger refunds_guard before update or delete on public.refunds
  for each row execute function private.guard_refunds();

-- 3. Audit ------------------------------------------------------------------------

-- The 0014 version, plus failed and cancelled, and the status on every event.
-- A new pending payment writes nothing: its start is payments.created_at.
create or replace function private.audit_payments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_status text := case when tg_op = 'UPDATE' then old.status end;
  v_old_issue text := case when tg_op = 'UPDATE' then old.issue end;
  v_kind text;
  v_details jsonb := jsonb_build_object('mode', new.mode, 'old_status', v_old_status, 'status', new.status);
begin
  if new.issue is not null and new.issue is distinct from v_old_issue then
    v_kind := 'payment_needs_review';
    v_details := v_details || jsonb_build_object('issue', new.issue);
  elsif new.status is distinct from v_old_status then
    -- 'refunded' is written by the refunds trigger.
    v_kind := case new.status
      when 'succeeded' then 'payment_confirmed'
      when 'failed' then 'payment_failed'
      when 'cancelled' then 'payment_cancelled'
    end;
  end if;

  if v_kind is not null then
    perform private.log_event('finance', v_kind, new.worker_id, new.customer_id, new.id,
      p_amount_santim => new.amount_santim, p_details => v_details);
  end if;
  return null;
end;
$$;

create function private.audit_payment_providers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.log_event('finance', 'payment_provider_changed',
      p_details => jsonb_build_object('provider', old.code, 'removed', true));
  elsif tg_op = 'INSERT' or (new.is_enabled, new.mode) is distinct from (old.is_enabled, old.mode) then
    perform private.log_event('finance', 'payment_provider_changed',
      p_details => jsonb_build_object('provider', new.code, 'enabled', new.is_enabled, 'mode', new.mode));
  end if;
  return null;
end;
$$;

create trigger payment_providers_audit
  after insert or update or delete on public.payment_providers
  for each row execute function private.audit_payment_providers();

-- 4. Provider events (service role) --------------------------------------------------

-- Returns 'new', 'retry' (seen, but never finished) or 'duplicate' (finished:
-- do nothing). Handling an event twice is safe anyway, because
-- record_verified_payment is.
create function public.begin_payment_event(
  p_provider text, p_event_id text, p_source text,
  p_event_type text default '', p_reference text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deliveries integer;
  v_processed timestamptz;
begin
  if not exists (select 1 from public.payment_providers pp where pp.code = p_provider) then
    raise exception 'Unknown payment provider.' using errcode = '22023';
  end if;

  insert into private.payment_events as e (provider, event_id, source, event_type, reference, payment_id)
  values (
    p_provider, p_event_id, p_source, left(coalesce(p_event_type, ''), 80), left(p_reference, 200),
    (select pay.id from public.payments pay
      where pay.provider = p_provider and pay.provider_reference = p_reference)
  )
  on conflict (provider, event_id) do update set deliveries = e.deliveries + 1
  returning e.deliveries, e.processed_at into v_deliveries, v_processed;

  return case
    when v_deliveries = 1 then 'new'
    when v_processed is null then 'retry'
    else 'duplicate'
  end;
end;
$$;

create function public.finish_payment_event(
  p_provider text, p_event_id text, p_outcome text, p_error_code text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_outcome is null then
    raise exception 'An outcome is needed.' using errcode = '22023';
  end if;
  update private.payment_events e set
    outcome      = p_outcome,
    error_code   = left(p_error_code, 80),
    processed_at = case when p_outcome <> 'error' then now() end
  where e.provider = p_provider and e.event_id = p_event_id and e.processed_at is null;
end;
$$;

create function public.get_payment_for_check(p_id uuid)
returns table (provider text, provider_reference text, mode text, status text)
language sql
stable
security definer
set search_path = ''
as $$
  select pay.provider, pay.provider_reference, pay.mode, pay.status
  from public.payments pay where pay.id = p_id;
$$;

-- 5. Reconciliation -------------------------------------------------------------------

alter table private.outbox_jobs drop constraint outbox_jobs_kind_check;
alter table private.outbox_jobs add constraint outbox_jobs_kind_check
  check (kind in ('r2_delete_public', 'r2_delete_private', 'r2_publish_photo', 'payment_check'));

create function private.payment_check_key(p_id uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select 'payment_check:' || p_id || ':' || to_char(now() at time zone 'UTC', 'YYYYMMDDHH24');
$$;

-- Open payments are checked from 10 minutes old, once per clock hour, until
-- they are 7 days old. After that they stay visible to admins as stuck.
create function private.enqueue_payment_checks()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  insert into private.outbox_jobs (kind, payload, idempotency_key)
  select 'payment_check', jsonb_build_object('payment_id', pay.id), private.payment_check_key(pay.id)
  from public.payments pay
  join public.payment_providers pp on pp.code = pay.provider
  where pay.status = 'pending'
    and pay.created_at <= now() - interval '10 minutes'
    and pay.created_at > now() - interval '7 days'
    and not exists (
      select 1 from private.outbox_jobs j where j.idempotency_key = private.payment_check_key(pay.id)
    )
  order by pay.created_at
  limit 50
  on conflict (idempotency_key) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- The outbox worker is only called while a job is waiting (0010), so the
-- queue is filled here and not by the worker.
select cron.schedule(
  'payment-checks-every-5-minutes',
  '*/5 * * * *',
  $cron$ select private.enqueue_payment_checks(); $cron$
);

-- Media jobs for the workers permission, payment checks for finance.
create or replace function public.admin_list_failed_jobs()
returns table (
  id bigint, kind text, subject text, attempts integer, last_error text,
  created_at timestamptz, updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_workers boolean := public.has_admin_permission('workers');
  v_finance boolean := public.has_admin_permission('finance');
begin
  if not (v_workers or v_finance) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return query
  select j.id, j.kind, coalesce(j.payload ->> 'key', j.payload ->> 'payment_id'),
         j.attempts, j.last_error, j.created_at, j.updated_at
  from private.outbox_jobs j
  where j.status = 'failed'
    and case when j.kind = 'payment_check' then v_finance else v_workers end
  order by j.updated_at desc, j.id desc
  limit 50;
end;
$$;

-- 6. Open issues: one rule everywhere ---------------------------------------------------
-- An issue is open until it is settled or the payment is refunded.

-- The 0013 version with that rule.
create or replace function public.get_my_purchase(p_payment_id uuid)
returns table (
  payment_id uuid, created_at timestamptz, amount_santim integer, currency text,
  status text, provider_reference text, worker_id uuid, display_name text,
  profession text, is_listed boolean, photo_key text, verification_status text,
  has_contact boolean, needs_review boolean, location text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
begin
  if v_user is null then
    raise exception 'Sign in to view your purchases.' using errcode = '42501';
  end if;

  return query
  select
    p.id, p.created_at, p.amount_santim, p.currency, p.status, p.provider_reference,
    w.id, w.display_name, w.profession, w.is_listed, w.photo_key, w.verification_status,
    exists (
      select 1 from public.contact_purchases cp
      where cp.payment_id = p.id and cp.customer_id = v_user and cp.revoked_at is null
    ),
    p.issue is not null and p.issue_resolved_at is null and p.status <> 'refunded',
    w.location
  from public.payments p
  left join public.workers w on w.id = p.worker_id
  where p.id = p_payment_id
    and p.customer_id = v_user;
end;
$$;

-- The 0014 version with that rule.
create or replace function public.admin_dashboard(p_from date, p_to date, p_bucket text default 'day')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_zone constant text := 'Africa/Addis_Ababa';
  v_workers boolean := public.has_admin_permission('workers');
  v_customers boolean := public.has_admin_permission('customers');
  v_finance boolean := public.has_admin_permission('finance');
  v_days integer;
  v_start timestamptz;
  v_end timestamptz;
  v_prev timestamptz;
  v_buckets bigint;
  v_out jsonb := '{}'::jsonb;
  v_series jsonb;
begin
  if not (v_workers or v_customers or v_finance) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to)
     or p_from > p_to or p_from < date '2000-01-01' or p_to > date '2100-01-01'
     or p_bucket is null or p_bucket not in ('day', 'week', 'month', 'year') then
    raise exception 'Invalid date range.' using errcode = '22023';
  end if;

  select count(*) into v_buckets
  from generate_series(date_trunc(p_bucket, p_from::timestamp), p_to::timestamp, ('1 ' || p_bucket)::interval);
  if v_buckets > 400 then
    raise exception 'Too many points. Choose a longer step or a shorter range.' using errcode = '22023';
  end if;

  v_days := p_to - p_from + 1;
  v_start := p_from::timestamp at time zone c_zone;
  v_end := (p_to + 1)::timestamp at time zone c_zone;
  v_prev := (p_from - v_days)::timestamp at time zone c_zone;

  if v_workers then
    v_out := v_out || jsonb_build_object('workers', (
      select jsonb_build_object(
        'total', count(*),
        'verified', count(*) filter (where w.verification_status = 'verified'),
        'pending', count(*) filter (where w.verification_status = 'pending'),
        'suspended', count(*) filter (where w.verification_status = 'suspended'),
        'current', count(*) filter (where w.created_at >= v_start and w.created_at < v_end),
        'previous', count(*) filter (where w.created_at >= v_prev and w.created_at < v_start)
      ) from public.workers w
    ), 'recent_workers', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc, r.id), '[]'::jsonb) from (
        select w.id, w.display_name, w.profession, w.photo_key, w.is_listed, w.verification_status, w.created_at
        from public.workers w order by w.created_at desc, w.id limit 3
      ) r
    ));
  end if;

  if v_customers then
    v_out := v_out || jsonb_build_object('customers', (
      select jsonb_build_object(
        'total', count(*),
        'current', count(*) filter (where p.created_at >= v_start and p.created_at < v_end),
        'previous', count(*) filter (where p.created_at >= v_prev and p.created_at < v_start)
      ) from public.profiles p where p.role = 'customer' and p.deleted_at is null
    ));
  end if;

  if v_customers or v_finance then
    v_out := v_out || jsonb_build_object('purchases', (
      select jsonb_build_object(
        'total', count(*),
        'current', count(*) filter (where pp.created_at >= v_start and pp.created_at < v_end),
        'previous', count(*) filter (where pp.created_at >= v_prev and pp.created_at < v_start)
      ) from private.paid_purchases pp
    ));
  end if;

  if v_finance then
    v_out := v_out || jsonb_build_object(
      'revenue', (
        select jsonb_build_object(
          'total', coalesce(sum(r.amount_santim), 0),
          'current', coalesce(sum(r.amount_santim) filter (where r.succeeded_at >= v_start and r.succeeded_at < v_end), 0),
          'previous', coalesce(sum(r.amount_santim) filter (where r.succeeded_at >= v_prev and r.succeeded_at < v_start), 0)
        ) from private.revenue_payments r
      ),
      'sales', (
        select coalesce(jsonb_agg(jsonb_build_object('category', s.name, 'amount', s.amount) order by s.amount desc, s.name), '[]'::jsonb)
        from (
          -- A deleted worker has no category any more: name is null.
          select c.name, sum(r.amount_santim) as amount
          from private.revenue_payments r
          left join public.workers w on w.id = r.worker_id
          left join public.categories c on c.id = w.category_id
          where r.succeeded_at >= v_start and r.succeeded_at < v_end
          group by c.id, c.name
        ) s
      ),
      'transactions', (
        select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc, t.id), '[]'::jsonb) from (
          select pay.id, pay.amount_santim, pay.status,
                 case when pay.issue_resolved_at is null then pay.issue end as issue, pay.created_at,
                 w.display_name as worker_name, c.full_name as customer_name
          from public.payments pay
          left join public.workers w on w.id = pay.worker_id
          left join public.profiles c on c.id = pay.customer_id
          order by pay.created_at desc, pay.id limit 5
        ) t
      ),
      'needs_review', (
        select count(*) from public.payments pay
        where pay.issue is not null and pay.issue_resolved_at is null and pay.status <> 'refunded'
      )
    );
  end if;

  with buckets as (
    select g as bucket
    from generate_series(date_trunc(p_bucket, p_from::timestamp), p_to::timestamp, ('1 ' || p_bucket)::interval) g
  ),
  w as (
    select date_trunc(p_bucket, x.created_at at time zone c_zone) as bucket, count(*) as n
    from public.workers x
    where v_workers and x.created_at >= v_start and x.created_at < v_end group by 1
  ),
  c as (
    select date_trunc(p_bucket, x.created_at at time zone c_zone) as bucket, count(*) as n
    from public.profiles x
    where v_customers and x.role = 'customer' and x.deleted_at is null
      and x.created_at >= v_start and x.created_at < v_end group by 1
  ),
  p as (
    select date_trunc(p_bucket, x.created_at at time zone c_zone) as bucket, count(*) as n
    from private.paid_purchases x
    where (v_customers or v_finance) and x.created_at >= v_start and x.created_at < v_end group by 1
  ),
  r as (
    select date_trunc(p_bucket, x.succeeded_at at time zone c_zone) as bucket, sum(x.amount_santim) as n
    from private.revenue_payments x
    where v_finance and x.succeeded_at >= v_start and x.succeeded_at < v_end group by 1
  )
  select jsonb_agg(
    -- The first bucket can start before the range; label it with the range.
    jsonb_build_object('date', greatest(b.bucket::date, p_from))
      || case when v_workers then jsonb_build_object('workers', coalesce(w.n, 0)) else '{}'::jsonb end
      || case when v_customers then jsonb_build_object('customers', coalesce(c.n, 0)) else '{}'::jsonb end
      || case when v_customers or v_finance then jsonb_build_object('purchases', coalesce(p.n, 0)) else '{}'::jsonb end
      || case when v_finance then jsonb_build_object('revenue', coalesce(r.n, 0)) else '{}'::jsonb end
    order by b.bucket
  ) into v_series
  from buckets b
  left join w on w.bucket = b.bucket
  left join c on c.bucket = b.bucket
  left join p on p.bucket = b.bucket
  left join r on r.bucket = b.bucket;

  return v_out || jsonb_build_object('series', v_series);
end;
$$;

-- 7. Admin: list ---------------------------------------------------------------------------

-- Every payment that matches, unsorted. Days are Ethiopian days. p_check:
--   needs_review  an open issue
--   stuck         pending for more than an hour
--   no_access     paid with live money, no purchase and no issue: always empty
--                 unless something is wrong
create function private.find_payments(
  p_search text, p_status text, p_provider text, p_from date, p_to date, p_check text
)
returns setof public.payments
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_pattern text := case
    when nullif(btrim(p_search), '') is null then null
    else '%' || replace(replace(replace(left(btrim(p_search), 80), '\', '\\'), '%', '\%'), '_', '\_') || '%'
  end;
begin
  return query
  select pay.*
  from public.payments pay
  where (nullif(p_status, '') is null or pay.status = p_status)
    and (nullif(p_provider, '') is null or pay.provider = p_provider)
    and (p_from is null or pay.created_at >= p_from::timestamp at time zone 'Africa/Addis_Ababa')
    and (p_to is null or pay.created_at < (p_to + 1)::timestamp at time zone 'Africa/Addis_Ababa')
    and case coalesce(p_check, '')
      when 'needs_review' then
        pay.issue is not null and pay.issue_resolved_at is null and pay.status <> 'refunded'
      when 'stuck' then
        pay.status = 'pending' and pay.created_at < now() - interval '1 hour'
      when 'no_access' then
        pay.status = 'succeeded' and pay.mode = 'live' and pay.issue is null
        and not exists (select 1 from public.contact_purchases cp where cp.payment_id = pay.id)
      else true
    end
    -- Each branch can use its own index.
    and (v_pattern is null or pay.id in (
      select a.id from public.payments a where a.provider_reference ilike v_pattern
      union all
      select b.id from public.payments b where b.provider_transaction_id ilike v_pattern
      union all
      select c.id from public.payments c where c.customer_id in (
        select p.id from public.profiles p where p.full_name ilike v_pattern or p.email ilike v_pattern)
      union all
      select d.id from public.payments d where d.worker_id in (
        select w.id from public.workers w where w.display_name ilike v_pattern)
    ));
end;
$$;

-- New arguments come last with defaults, so the site that is live today keeps
-- working until it is deployed.
drop function public.admin_list_payments(text, text, integer, integer);
create function public.admin_list_payments(
  p_search text default null,
  p_status text default null,
  p_limit integer default 20,
  p_offset integer default 0,
  p_provider text default null,
  p_from date default null,
  p_to date default null,
  p_check text default null,
  p_sort text default null
)
returns table (
  payment_id uuid, created_at timestamptz, amount_santim integer, currency text, status text,
  mode text, provider text, provider_name text, provider_reference text, provider_transaction_id text,
  customer_id text, customer_name text, customer_email text,
  worker_id uuid, worker_name text, worker_photo_key text,
  access text, issue text, total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('finance') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return query
  with page as (
    select f.*, count(*) over () as n
    from private.find_payments(p_search, p_status, p_provider, p_from, p_to, p_check) f
    order by
      case when p_sort = 'oldest' then f.created_at end,
      case when p_sort = 'amount_high' then f.amount_santim end desc,
      case when p_sort = 'amount_low' then f.amount_santim end,
      f.created_at desc, f.id
    limit least(greatest(coalesce(p_limit, 20), 1), 100)
    offset least(greatest(coalesce(p_offset, 0), 0), 100000)
  )
  select
    pay.id, pay.created_at, pay.amount_santim, pay.currency, pay.status,
    pay.mode, pay.provider, coalesce(pp.name, pay.provider), pay.provider_reference, pay.provider_transaction_id,
    c.id, c.full_name, c.email, w.id, w.display_name, w.photo_key,
    case
      when cp.id is null then 'none'
      when cp.revoked_at is null then 'unlocked'
      else 'revoked'
    end,
    case when pay.issue_resolved_at is null and pay.status <> 'refunded' then pay.issue end,
    pay.n
  from page pay
  left join public.payment_providers pp on pp.code = pay.provider
  left join public.profiles c on c.id = pay.customer_id
  left join public.workers w on w.id = pay.worker_id
  left join public.contact_purchases cp on cp.payment_id = pay.id
  order by
    case when p_sort = 'oldest' then pay.created_at end,
    case when p_sort = 'amount_high' then pay.amount_santim end desc,
    case when p_sort = 'amount_low' then pay.amount_santim end,
    pay.created_at desc, pay.id;
end;
$$;

create function public.admin_list_payment_providers()
returns table (code text, name text, mode text, is_enabled boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('finance') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  return query
  select pp.code, pp.name, pp.mode, pp.is_enabled
  from public.payment_providers pp order by pp.sort_order, pp.name;
end;
$$;

-- All matches as one JSON value: the API cuts row results at its own limit,
-- which would silently shorten the file. No emails or phone numbers.
create function public.admin_export_payments(
  p_search text default null,
  p_status text default null,
  p_provider text default null,
  p_from date default null,
  p_to date default null,
  p_check text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows jsonb;
  v_count bigint;
begin
  if not public.has_admin_permission('finance') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if not private.consume_rate_limit('export_payments', 10, interval '1 hour') then
    raise exception 'Too many exports. Try again later.' using errcode = 'PT429';
  end if;

  select count(*), coalesce(jsonb_agg(to_jsonb(r) - 'id' order by r.created_at desc, r.id), '[]'::jsonb)
    into v_count, v_rows
  from (
    select pay.id, pay.created_at, pay.provider_reference, pay.provider_transaction_id,
      c.full_name as customer_name, w.display_name as worker_name,
      pay.amount_santim, pay.received_santim, pay.currency,
      coalesce(pp.name, pay.provider) as provider, pay.mode, pay.status,
      pay.succeeded_at, pay.refunded_at
    from private.find_payments(p_search, p_status, p_provider, p_from, p_to, p_check) pay
    left join public.payment_providers pp on pp.code = pay.provider
    left join public.profiles c on c.id = pay.customer_id
    left join public.workers w on w.id = pay.worker_id
    limit 5001
  ) r;
  if v_count > 5000 then
    raise exception 'More than 5,000 payments match. Narrow the filters.' using errcode = 'DW017';
  end if;

  perform private.log_event('finance', 'payments_exported', p_details => jsonb_build_object('rows', v_count));
  return v_rows;
end;
$$;

-- 8. Admin: one payment ----------------------------------------------------------------------

drop function public.admin_get_payment(uuid);
create function public.admin_get_payment(p_id uuid)
returns table (
  payment_id uuid, created_at timestamptz, updated_at timestamptz,
  succeeded_at timestamptz, refunded_at timestamptz, amount_santim integer,
  received_santim integer, currency text, status text, mode text,
  provider text, provider_name text, provider_enabled boolean,
  provider_reference text, provider_transaction_id text,
  customer_id text, customer_name text, customer_email text,
  worker_id uuid, worker_name text, worker_profession text, worker_photo_key text,
  purchase_id uuid, purchase_created_at timestamptz, purchase_revoked_at timestamptz,
  issue text, issue_resolved_at timestamptz, issue_note text, issue_resolved_by_name text,
  refund_amount_santim integer, refund_reason text, refund_reference text,
  refund_revoked_access boolean, refund_recorded_by_name text, refund_created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('finance') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return query
  select
    pay.id, pay.created_at, pay.updated_at, pay.succeeded_at, pay.refunded_at,
    pay.amount_santim, pay.received_santim, pay.currency, pay.status, pay.mode,
    pay.provider, coalesce(pp.name, pay.provider), coalesce(pp.is_enabled, false),
    pay.provider_reference, pay.provider_transaction_id,
    c.id, c.full_name, c.email,
    w.id, w.display_name, w.profession, w.photo_key,
    cp.id, cp.created_at, cp.revoked_at,
    pay.issue, pay.issue_resolved_at,
    case when pay.issue_resolved_at is not null then s.note end,
    case when pay.issue_resolved_at is not null then sb.full_name end,
    r.amount_santim, r.reason, r.external_reference, r.revoked_access,
    a.full_name, r.created_at
  from public.payments pay
  left join public.payment_providers pp on pp.code = pay.provider
  left join public.profiles c on c.id = pay.customer_id
  left join public.workers w on w.id = pay.worker_id
  left join public.contact_purchases cp on cp.payment_id = pay.id
  left join public.refunds r on r.payment_id = pay.id
  left join public.profiles a on a.id = r.recorded_by
  left join lateral (
    select x.note, x.resolved_by from private.payment_issue_resolutions x
    where x.payment_id = pay.id order by x.id desc limit 1
  ) s on true
  left join public.profiles sb on sb.id = s.resolved_by
  where pay.id = p_id;
end;
$$;

-- Status changes and provider events, oldest first, the newest 100 of each.
create function public.admin_payment_history(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('finance') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'changes', (
      select coalesce(jsonb_agg(to_jsonb(x) order by x.occurred_at, x.id), '[]'::jsonb) from (
        select e.id, e.occurred_at, e.kind, e.details, a.full_name as actor_name, e.actor_role
        from private.audit_events e
        left join public.profiles a on a.id = e.actor_id
        where e.payment_id = p_id and e.area in ('finance', 'purchase')
        order by e.occurred_at desc, e.id desc limit 100
      ) x
    ),
    'events', (
      select coalesce(jsonb_agg(to_jsonb(x) order by x.received_at, x.id), '[]'::jsonb) from (
        select e.id, e.event_id, e.source, e.event_type, e.outcome, e.error_code,
               e.deliveries, e.received_at, e.processed_at
        from private.payment_events e
        where e.payment_id = p_id
        order by e.received_at desc, e.id desc limit 100
      ) x
    )
  );
end;
$$;

-- Closes the question, not the payment: status, money and access stay as they are.
create function public.admin_resolve_payment_issue(p_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments%rowtype;
begin
  if not public.has_admin_permission('finance') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  select * into v_pay from public.payments pay where pay.id = p_id for update;
  if not found then
    raise exception 'Payment not found.' using errcode = 'P0002';
  end if;
  if v_pay.issue is null or v_pay.issue_resolved_at is not null or v_pay.status = 'refunded' then
    raise exception 'This payment has no open issue.' using errcode = 'DW019';
  end if;

  -- The check constraint rejects an empty or too long note (23514).
  insert into private.payment_issue_resolutions (payment_id, issue, note, resolved_by)
  values (p_id, v_pay.issue, btrim(coalesce(p_note, '')), (select public.current_user_id()));
  update public.payments pay set issue_resolved_at = now() where pay.id = p_id;

  perform private.log_event('finance', 'payment_issue_resolved', v_pay.worker_id, v_pay.customer_id, p_id,
    p_amount_santim => v_pay.amount_santim, p_details => jsonb_build_object('issue', v_pay.issue));
end;
$$;

-- Asks the outbox worker to check one open payment with its provider now.
create function public.admin_request_payment_check(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pay public.payments%rowtype;
begin
  if not public.has_admin_permission('finance') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if not private.consume_rate_limit('payment_check', 30, interval '1 hour') then
    raise exception 'Too many checks. Try again later.' using errcode = 'PT429';
  end if;

  select * into v_pay from public.payments pay where pay.id = p_id;
  if not found then
    raise exception 'Payment not found.' using errcode = 'P0002';
  end if;
  if v_pay.status <> 'pending'
     or not exists (select 1 from public.payment_providers pp where pp.code = v_pay.provider) then
    raise exception 'This payment cannot be checked.' using errcode = 'DW020';
  end if;

  insert into private.outbox_jobs as j (kind, payload, idempotency_key)
  values ('payment_check', jsonb_build_object('payment_id', p_id), private.payment_check_key(p_id))
  on conflict (idempotency_key) do update
    set status = 'pending', attempts = 0, next_attempt_at = now(), last_error = null
    where j.status <> 'running';

  perform private.log_event('finance', 'payment_check_requested', v_pay.worker_id, v_pay.customer_id, p_id);
end;
$$;

-- 9. Admin: figures ------------------------------------------------------------------------------

-- The 0014 view with the provider added at the end.
create or replace view private.revenue_payments as
  select pay.id, pay.worker_id, pay.amount_santim, pay.succeeded_at, pay.provider
  from public.payments pay
  where pay.status = 'succeeded' and pay.mode = 'live';

-- Live payments only. Revenue belongs to the day it was paid, every count to
-- the day the payment started. 'successful' includes payments refunded later.
create function public.admin_payment_analytics(p_from date, p_to date, p_bucket text default 'day')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_zone constant text := 'Africa/Addis_Ababa';
  v_days integer;
  v_start timestamptz;
  v_end timestamptz;
  v_prev timestamptz;
  v_out jsonb;
begin
  if not public.has_admin_permission('finance') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to)
     or p_from > p_to or p_from < date '2000-01-01' or p_to > date '2100-01-01'
     or p_bucket is null or p_bucket not in ('day', 'week', 'month', 'year') then
    raise exception 'Invalid date range.' using errcode = '22023';
  end if;
  if (select count(*) from generate_series(
        date_trunc(p_bucket, p_from::timestamp), p_to::timestamp, ('1 ' || p_bucket)::interval)) > 400 then
    raise exception 'Too many points. Choose a longer step or a shorter range.' using errcode = '22023';
  end if;

  v_days := p_to - p_from + 1;
  v_start := p_from::timestamp at time zone c_zone;
  v_end := (p_to + 1)::timestamp at time zone c_zone;
  v_prev := (p_from - v_days)::timestamp at time zone c_zone;

  select jsonb_build_object(
    'revenue', jsonb_build_object(
      'total', coalesce(sum(r.amount_santim), 0),
      'current', coalesce(sum(r.amount_santim) filter (where r.succeeded_at >= v_start and r.succeeded_at < v_end), 0),
      'previous', coalesce(sum(r.amount_santim) filter (where r.succeeded_at >= v_prev and r.succeeded_at < v_start), 0)
    )) into v_out
  from private.revenue_payments r;

  select v_out || jsonb_build_object('counts', jsonb_build_object(
      'transactions', count(*) filter (where x.now),
      'previous_transactions', count(*) filter (where not x.now),
      'successful', count(*) filter (where x.now and x.status in ('succeeded', 'refunded')),
      'refunded', count(*) filter (where x.now and x.status = 'refunded'),
      'failed', count(*) filter (where x.now and x.status = 'failed'),
      'cancelled', count(*) filter (where x.now and x.status = 'cancelled'),
      'pending', count(*) filter (where x.now and x.status = 'pending')
    )) into v_out
  from (
    select pay.status, pay.created_at >= v_start as now
    from public.payments pay
    where pay.mode = 'live' and pay.created_at >= v_prev and pay.created_at < v_end
  ) x;

  v_out := v_out || jsonb_build_object(
    'attention', jsonb_build_object(
      'needs_review', (select count(*) from private.find_payments(null, null, null, null, null, 'needs_review')),
      'stuck', (select count(*) from private.find_payments(null, null, null, null, null, 'stuck')),
      'no_access', (select count(*) from private.find_payments(null, null, null, null, null, 'no_access'))
    ),
    'providers', (
      select coalesce(jsonb_agg(jsonb_build_object(
          'code', q.code, 'name', q.name, 'enabled', q.enabled, 'mode', q.mode,
          'successful', q.successful, 'revenue', q.revenue
        ) order by q.successful desc, q.name), '[]'::jsonb)
      from (
        select k.code, coalesce(pp.name, k.code) as name, coalesce(pp.is_enabled, false) as enabled,
               coalesce(pp.mode, 'live') as mode, coalesce(s.n, 0) as successful, coalesce(m.n, 0) as revenue
        from (
          select pp.code from public.payment_providers pp where pp.is_enabled
          union
          select pay.provider from public.payments pay
          where pay.mode = 'live' and pay.created_at >= v_start and pay.created_at < v_end
          union
          select r.provider from private.revenue_payments r
          where r.succeeded_at >= v_start and r.succeeded_at < v_end
        ) k
        left join public.payment_providers pp on pp.code = k.code
        left join (
          select pay.provider, count(*) as n from public.payments pay
          where pay.mode = 'live' and pay.status in ('succeeded', 'refunded')
            and pay.created_at >= v_start and pay.created_at < v_end
          group by 1
        ) s on s.provider = k.code
        left join (
          select r.provider, sum(r.amount_santim) as n from private.revenue_payments r
          where r.succeeded_at >= v_start and r.succeeded_at < v_end
          group by 1
        ) m on m.provider = k.code
      ) q
    ),
    'series', (
      select jsonb_agg(jsonb_build_object(
          -- The first bucket can start before the range; label it with the range.
          'date', greatest(b.bucket::date, p_from),
          'revenue', coalesce(r.n, 0),
          'transactions', coalesce(c.n, 0),
          'successful', coalesce(c.successful, 0),
          'failed', coalesce(c.failed, 0),
          'cancelled', coalesce(c.cancelled, 0)
        ) order by b.bucket)
      from generate_series(
        date_trunc(p_bucket, p_from::timestamp), p_to::timestamp, ('1 ' || p_bucket)::interval) as b(bucket)
      left join (
        select date_trunc(p_bucket, x.succeeded_at at time zone c_zone) as bucket, sum(x.amount_santim) as n
        from private.revenue_payments x
        where x.succeeded_at >= v_start and x.succeeded_at < v_end group by 1
      ) r on r.bucket = b.bucket
      left join (
        select date_trunc(p_bucket, x.created_at at time zone c_zone) as bucket, count(*) as n,
          count(*) filter (where x.status in ('succeeded', 'refunded')) as successful,
          count(*) filter (where x.status = 'failed') as failed,
          count(*) filter (where x.status = 'cancelled') as cancelled
        from public.payments x
        where x.mode = 'live' and x.created_at >= v_start and x.created_at < v_end group by 1
      ) c on c.bucket = b.bucket
    )
  );
  return v_out;
end;
$$;

-- 10. Grants ---------------------------------------------------------------------------------------

do $$
declare
  v_fn regprocedure;
begin
  for v_fn in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'admin_list_payments', 'admin_list_payment_providers', 'admin_export_payments', 'admin_get_payment',
      'admin_payment_history', 'admin_resolve_payment_issue', 'admin_request_payment_check',
      'admin_payment_analytics')
  loop
    execute format('revoke execute on function %s from public, anon', v_fn);
    execute format('grant execute on function %s to authenticated', v_fn);
  end loop;

  for v_fn in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'begin_payment_event', 'finish_payment_event', 'get_payment_for_check')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', v_fn);
    execute format('grant execute on function %s to service_role', v_fn);
  end loop;

  for v_fn in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'private'::regnamespace and p.proname in (
      'guard_payments', 'guard_contact_purchases', 'guard_refunds', 'audit_payment_providers',
      'payment_check_key', 'enqueue_payment_checks', 'find_payments')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated, service_role', v_fn);
  end loop;
end;
$$;
