-- Admin Notifications Center (spec 0018). Upgrades the bell from 0020.
--
--   * private.audit_events stays the only source. One trigger on it creates a
--     notification, and a receipt for each admin who should see it.
--   * A notification holds no names or text, only its event. Names are read
--     from the live records, so a deleted person disappears here too.
--   * The caller's role is checked again on every read.
--   * Supabase Realtime carries an empty signal; the data is always read
--     through the functions below.
--
-- The alert functions of 0020 stay until the new website is live. Migration
-- 0023 removes them.

-- 1. Tables ----------------------------------------------------------------------------

create table private.notifications (
  id           bigint generated always as identity primary key,
  -- The audit event. No foreign key, as in the log itself: its rows are never deleted.
  event_id     bigint not null unique,
  category     text not null check (category in ('system', 'payments', 'workers', 'customers', 'security')),
  kind         text not null,
  priority     text not null check (priority in ('critical', 'high', 'normal', 'info')),
  occurred_at  timestamptz not null,
  -- The same thing happening again gives the same key, so it is told once.
  dedupe_key   text not null unique
);

comment on table private.notifications is
  'One per audit event worth telling admins about. Written only by private.create_notification. Never store names or text here.';

create index notifications_occurred_idx on private.notifications (occurred_at);

create table private.notification_receipts (
  notification_id  bigint not null references private.notifications (id) on delete cascade,
  admin_id         text not null references public.profiles (id) on delete cascade,
  -- Copied from the notification, so one index serves an admin's list.
  occurred_at      timestamptz not null,
  read_at          timestamptz,
  archived_at      timestamptz,
  primary key (notification_id, admin_id)
);

comment on table private.notification_receipts is
  'Who received a notification in the app, and whether they read or archived it.';

create index notification_receipts_admin_idx
  on private.notification_receipts (admin_id, occurred_at desc, notification_id desc);
create index notification_receipts_unread_idx
  on private.notification_receipts (admin_id, occurred_at desc, notification_id desc)
  where read_at is null and archived_at is null;

create table private.notification_deliveries (
  id               bigint generated always as identity primary key,
  notification_id  bigint not null,
  admin_id         text not null,
  channel          text not null check (channel in ('email')),
  status           text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  attempts         integer not null default 0,
  last_error       text check (char_length(last_error) <= 500),
  created_at       timestamptz not null default now(),
  sent_at          timestamptz,
  unique (notification_id, admin_id, channel),
  foreign key (notification_id, admin_id)
    references private.notification_receipts (notification_id, admin_id) on delete cascade
);

comment on table private.notification_deliveries is
  'Attempts to send a notification outside the app. Empty until an email service is chosen.';

create table private.notification_preferences (
  admin_id   text primary key references public.profiles (id) on delete cascade,
  system     boolean not null default true,
  payments   boolean not null default true,
  workers    boolean not null default true,
  customers  boolean not null default true
);

comment on table private.notification_preferences is
  'The categories an admin wants in the app. Security has no column on purpose: nobody can turn it off.';

alter table private.notifications enable row level security;
alter table private.notification_receipts enable row level security;
alter table private.notification_deliveries enable row level security;
alter table private.notification_preferences enable row level security;
revoke all on private.notifications, private.notification_receipts,
  private.notification_deliveries, private.notification_preferences
  from public, anon, authenticated, service_role;

insert into private.notification_preferences (admin_id, system, payments, workers, customers)
select a.admin_id, a.system, a.payments, a.verification, a.purchases
from private.admin_alert_settings a;

-- 2. Rules -----------------------------------------------------------------------------

-- The category and priority of an event, or no row when it is not worth a
-- notification. Mirrored in lib/admin-notifications.ts (a test compares them).
create function private.notification_rule(p_kind text, p_details jsonb)
returns table (category text, priority text)
language sql
immutable
set search_path = ''
as $$
  select r.category, r.priority
  from (values
    ('worker_created', 'workers', 'high'),
    ('worker_status_changed', 'workers', 'high'),
    ('worker_rejected', 'workers', 'normal'),
    ('worker_suspended', 'workers', 'normal'),
    ('worker_verified', 'workers', 'info'),
    ('worker_restored', 'workers', 'info'),
    ('payment_failed', 'payments', 'high'),
    ('payment_needs_review', 'payments', 'high'),
    ('payment_provider_changed', 'payments', 'high'),
    ('refund_recorded', 'payments', 'normal'),
    ('payment_confirmed', 'payments', 'info'),
    ('contact_purchased', 'customers', 'info'),
    ('customer_registered', 'customers', 'info'),
    ('job_failed', 'system', 'high'),
    ('maintenance_on', 'system', 'high'),
    ('settings_changed', 'system', 'normal'),
    ('price_rules_changed', 'system', 'normal'),
    ('two_factor_required', 'system', 'normal'),
    ('maintenance_off', 'system', 'info'),
    ('access_denied', 'security', 'critical'),
    ('role_changed', 'security', 'critical'),
    ('admin_turned_on', 'security', 'critical'),
    ('admin_session_revoked', 'security', 'critical'),
    ('two_factor_optional', 'security', 'critical'),
    ('admin_turned_off', 'security', 'high')
  ) as r (kind, category, priority)
  where r.kind = p_kind
    -- These two only when the worker is now waiting for verification.
    and (p_kind not in ('worker_created', 'worker_status_changed') or p_details ->> 'status' = 'pending');
$$;

-- The permission a category needs. What each role holds stays in
-- private.role_has_permission.
create function private.notification_permission(p_category text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_category
    when 'workers' then 'workers'
    when 'customers' then 'customers'
    when 'payments' then 'finance'
    when 'system' then 'settings'
    when 'security' then 'roles'
  end;
$$;

-- 3. Creating --------------------------------------------------------------------------

-- Tells an admin's open pages to read again. Carries nothing, and never fails.
create function private.signal_admin(p_admin_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send('{}'::jsonb, 'changed', 'admin-notifications:' || p_admin_id, true);
exception when others then
  raise warning 'Notification signal not sent: %', sqlstate;
end;
$$;

create function private.create_notification(p_event private.audit_events, p_signal boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rule record;
  v_id bigint;
  v_admin text;
  v_hour text := to_char(p_event.occurred_at at time zone 'UTC', 'YYYYMMDDHH24');
begin
  if p_event.details ->> 'backfilled' = 'true' then
    return;
  end if;
  select * into v_rule from private.notification_rule(p_event.kind, p_event.details);
  if not found then
    return;
  end if;

  insert into private.notifications (event_id, category, kind, priority, occurred_at, dedupe_key)
  values (p_event.id, v_rule.category, p_event.kind, v_rule.priority, p_event.occurred_at,
    case
      when p_event.kind = 'job_failed' then concat_ws(':', p_event.kind, p_event.details ->> 'job', v_hour)
      when p_event.kind = 'access_denied' then concat_ws(':', p_event.kind, p_event.actor_id, v_hour)
      when p_event.payment_id is not null then concat_ws(':', p_event.kind, p_event.payment_id)
      else 'event:' || p_event.id
    end)
  on conflict do nothing
  returning id into v_id;
  if v_id is null then
    return;
  end if;

  for v_admin in
    insert into private.notification_receipts (notification_id, admin_id, occurred_at)
    select v_id, p.id, p_event.occurred_at
    from public.profiles p
    left join private.notification_preferences f on f.admin_id = p.id
    where p.role in ('super_admin', 'admin', 'finance_admin')
      and p.disabled_at is null and p.deleted_at is null
      and private.role_has_permission(p.role, private.notification_permission(v_rule.category))
      -- One payment, one notification: finance already gets "Payment received".
      and not (p_event.kind = 'contact_purchased' and p_event.payment_id is not null
        and private.role_has_permission(p.role, 'finance'))
      -- Nobody is told about their own action, except a worker to verify.
      and (p.id is distinct from p_event.actor_id
        or p_event.kind in ('worker_created', 'worker_status_changed'))
      and case v_rule.category
        when 'system' then coalesce(f.system, true)
        when 'payments' then coalesce(f.payments, true)
        when 'workers' then coalesce(f.workers, true)
        when 'customers' then coalesce(f.customers, true)
        else true
      end
    returning admin_id
  loop
    if p_signal then
      perform private.signal_admin(v_admin);
    end if;
  end loop;
end;
$$;

-- A notification must never undo or block the change it is about.
create function private.notify_from_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.create_notification(new);
  return null;
exception when others then
  raise warning 'Notification for event % not created: %', new.id, sqlstate;
  return null;
end;
$$;

-- The last 30 days, by the same rules. What an admin had already seen in the
-- bell starts as read; a worker who has been reviewed since is left out.
do $$
declare
  v_event private.audit_events%rowtype;
begin
  for v_event in
    select e.* from private.audit_events e
    where e.occurred_at > now() - interval '30 days'
      and (e.kind not in ('worker_created', 'worker_status_changed') or exists (
        select 1 from public.workers w where w.id = e.worker_id and w.verification_status = 'pending'))
    order by e.occurred_at, e.id
  loop
    perform private.create_notification(v_event, false);
  end loop;
  update private.notification_receipts r set read_at = a.last_seen_at
  from private.admin_alert_settings a
  where a.admin_id = r.admin_id and r.occurred_at <= a.last_seen_at;
end;
$$;

create trigger audit_events_notify
  after insert on private.audit_events
  for each row execute function private.notify_from_event();

-- 4. Reading ---------------------------------------------------------------------------

create function private.my_notification_categories()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(c), '{}')
  from unnest(array['system', 'payments', 'workers', 'customers', 'security']) c
  where public.has_admin_permission(private.notification_permission(c));
$$;

create function private.require_admin()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  return public.current_user_id();
end;
$$;

-- The caller's own notifications that fit the filters. The one place that
-- decides ownership and filters, for the list and its count.
--   p_state   inbox (default), unread, read or archived
--   p_kinds   kinds whose words on the page match p_search
create function private.find_notifications(
  p_category text, p_priority text, p_state text, p_search text, p_kinds text[], p_from date, p_to date,
  p_sort text, p_limit integer, p_offset integer
)
returns table (id bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me text := private.require_admin();
  v_categories text[] := private.my_notification_categories();
  v_state text := coalesce(nullif(p_state, ''), 'inbox');
  v_sort text := coalesce(nullif(p_sort, ''), 'newest');
  v_from timestamptz := p_from::timestamp at time zone 'Africa/Addis_Ababa';
  v_to timestamptz := (p_to + 1)::timestamp at time zone 'Africa/Addis_Ababa';
  v_search text := nullif(btrim(p_search), '');
  v_finance boolean := public.has_admin_permission('finance');
  v_customers boolean := public.has_admin_permission('customers');
  v_roles boolean := public.has_admin_permission('roles');
begin
  if v_state not in ('inbox', 'unread', 'read', 'archived') or v_sort not in ('newest', 'oldest', 'priority')
     or nullif(p_priority, '') not in ('critical', 'high', 'normal', 'info')
     or nullif(p_category, '') not in ('system', 'payments', 'workers', 'customers', 'security')
     or char_length(v_search) > 100 or cardinality(p_kinds) > 100 then
    raise exception 'Unknown filter.' using errcode = '22023';
  end if;
  if nullif(p_category, '') is not null then
    v_categories := array(select c from unnest(v_categories) c where c = p_category);
  end if;
  if v_search is not null then
    v_search := '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  return query
  select n.id
  from private.notification_receipts r
  join private.notifications n on n.id = r.notification_id
  join private.audit_events e on e.id = n.event_id
  left join public.workers w on w.id = e.worker_id
  left join public.profiles s on s.id = e.profile_id
    and case when n.category = 'security' then v_roles else v_customers end
  left join public.payments y on y.id = e.payment_id and v_finance
  where r.admin_id = v_me
    and n.category = any (v_categories)
    and case v_state
      when 'archived' then r.archived_at is not null
      when 'unread' then r.archived_at is null and r.read_at is null
      when 'read' then r.archived_at is null and r.read_at is not null
      else r.archived_at is null
    end
    and (nullif(p_priority, '') is null or n.priority = p_priority)
    and (v_from is null or r.occurred_at >= v_from)
    and (v_to is null or r.occurred_at < v_to)
    and (v_search is null
      or n.kind = any (coalesce(p_kinds, '{}'))
      or w.display_name ilike v_search
      or s.full_name ilike v_search
      or y.provider_reference ilike v_search)
  order by
    case when v_sort = 'priority' then array_position(array['critical', 'high', 'normal', 'info'], n.priority) end,
    case when v_sort = 'oldest' then r.occurred_at end,
    case when v_sort = 'oldest' then n.id end,
    r.occurred_at desc, n.id desc
  limit p_limit offset p_offset;
end;
$$;

-- Notifications with the names their ids still point to. Names, amounts and
-- payment ids follow the caller's permissions; callers pass only ids of the caller's own.
create function private.notification_rows(p_ids bigint[])
returns table (
  notification_id bigint, category text, priority text, read_at timestamptz, archived_at timestamptz,
  id bigint, occurred_at timestamptz, area text, kind text, result text,
  actor_id text, actor_name text, actor_role text,
  worker_id uuid, worker_name text, worker_profession text, worker_photo_key text,
  profile_id text, profile_name text, payment_id uuid, payment_reference text, amount_santim integer, details jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.category, n.priority, r.read_at, r.archived_at,
    e.id, n.occurred_at, e.area, e.kind, e.result,
    a.id, a.full_name, case when a.id is not null then e.actor_role end,
    w.id, w.display_name, w.profession, w.photo_key,
    s.id, s.full_name,
    y.id, y.provider_reference, case when p.finance then e.amount_santim end, e.details
  from (select public.has_admin_permission('finance') as finance,
               public.has_admin_permission('customers') as customers,
               public.has_admin_permission('roles') as roles) p
  cross join private.notifications n
  join private.notification_receipts r
    on r.notification_id = n.id and r.admin_id = (select public.current_user_id())
  join private.audit_events e on e.id = n.event_id
  -- Only an admin is named as the one who did it, never a customer.
  left join public.profiles a on a.id = e.actor_id and e.actor_role in ('super_admin', 'admin', 'finance_admin')
  left join public.workers w on w.id = e.worker_id
  left join public.profiles s on s.id = e.profile_id
    and case when n.category = 'security' then p.roles else p.customers end
  left join public.payments y on y.id = e.payment_id and p.finance
  where n.id = any (p_ids);
$$;

-- total_count stops at 10,000 so it stays quick.
create function public.admin_list_notifications(
  p_category text default null, p_priority text default null, p_state text default null,
  p_search text default null, p_kinds text[] default null, p_from date default null, p_to date default null,
  p_sort text default null, p_limit integer default 7, p_offset integer default 0
)
returns table (
  notification_id bigint, category text, priority text, read_at timestamptz, archived_at timestamptz,
  id bigint, occurred_at timestamptz, area text, kind text, result text,
  actor_id text, actor_name text, actor_role text,
  worker_id uuid, worker_name text, worker_profession text, worker_photo_key text,
  profile_id text, profile_name text, payment_id uuid, payment_reference text, amount_santim integer, details jsonb,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_total bigint;
  v_ids bigint[];
begin
  select count(*) into v_total
  from private.find_notifications(p_category, p_priority, p_state, p_search, p_kinds, p_from, p_to, null, 10000, 0);
  select array_agg(f.id order by f.place) into v_ids
  from private.find_notifications(p_category, p_priority, p_state, p_search, p_kinds, p_from, p_to, p_sort,
    least(greatest(coalesce(p_limit, 7), 1), 100), least(greatest(coalesce(p_offset, 0), 0), 10000))
    with ordinality f (id, place);
  return query
  select x.*, v_total from private.notification_rows(v_ids) x
  order by array_position(v_ids, x.notification_id);
end;
$$;

-- One of the caller's own, and the record it is about as it is now. Anyone
-- else's is "not found", as if it did not exist.
create function public.admin_get_notification(p_id bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me text := private.require_admin();
  v_row jsonb;
begin
  select to_jsonb(x) into v_row from private.notification_rows(array[p_id]) x
  where x.category = any (private.my_notification_categories());
  if v_row is null then
    raise exception 'Notification not found.' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'notification', v_row,
    'worker', (
      select jsonb_build_object('status', w.verification_status, 'location', w.location,
        'area', case when public.has_admin_permission('workers') then w.area end,
        'created_at', w.created_at,
        'photo_id', case when public.has_admin_permission('workers') then
          (select p.id from public.worker_photos p where p.worker_id = w.id and p.is_main) end)
      from public.workers w where w.id = (v_row ->> 'worker_id')::uuid),
    'payment', (
      select jsonb_build_object('status', y.status, 'mode', y.mode, 'amount_santim', y.amount_santim)
      from public.payments y where y.id = (v_row ->> 'payment_id')::uuid),
    'person', (
      select jsonb_build_object('role', s.role, 'created_at', s.created_at)
      from public.profiles s where s.id = v_row ->> 'profile_id'));
end;
$$;

-- What works right now. ok is null when a check could not be made.
create function private.system_checks()
returns table (name text, ok boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return query values ('database', true);
  return query select 'failed_jobs', not exists (select 1 from private.outbox_jobs o where o.status = 'failed');
  return query select 'waiting_jobs', not exists (
    select 1 from private.outbox_jobs o where o.status = 'pending' and o.next_attempt_at < now() - interval '10 minutes');
  begin
    return query
    select 'schedules', coalesce(bool_and(j.active and coalesce(d.status, 'succeeded') <> 'failed'), false)
    from cron.job j
    left join lateral (
      select r.status from cron.job_run_details r where r.jobid = j.jobid order by r.runid desc limit 1
    ) d on true;
  exception when undefined_table or invalid_schema_name or insufficient_privilege then
    return query values ('schedules', null::boolean);
  end;
end;
$$;

create function public.admin_notification_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me text := private.require_admin();
  v_categories text[] := private.my_notification_categories();
  v_today timestamptz := date_trunc('day', now() at time zone 'Africa/Addis_Ababa') at time zone 'Africa/Addis_Ababa';
begin
  return (
    with mine as (
      select n.id, n.category, r.read_at, r.occurred_at
      from private.notification_receipts r
      join private.notifications n on n.id = r.notification_id
      where r.admin_id = v_me and r.archived_at is null and n.category = any (v_categories)
      order by r.occurred_at desc
      limit 10000
    )
    select jsonb_build_object(
      'total', count(*),
      'unread', count(*) filter (where m.read_at is null),
      'today', count(*) filter (where m.occurred_at >= v_today),
      'newest_id', max(m.id),
      'categories', (
        select coalesce(jsonb_object_agg(c, (select count(*) from mine x where x.category = c)), '{}'::jsonb)
        from unnest(v_categories) c))
    from mine m
  ) || jsonb_build_object('health', (
    select jsonb_build_object(
      'passed', count(*) filter (where k.ok),
      'run', count(k.ok),
      'skipped', count(*) - count(k.ok),
      -- Which part failed is for those who can open the System tab.
      'failed', case when public.has_admin_permission('settings')
        then coalesce(jsonb_agg(k.name) filter (where not k.ok), '[]'::jsonb) end)
    from private.system_checks() k));
end;
$$;

-- 5. Read, archived and preferences ----------------------------------------------------

create function public.admin_mark_notifications_read(p_ids bigint[], p_read boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me text := private.require_admin();
  v_mine integer;
begin
  if coalesce(cardinality(p_ids), 0) not between 1 and 100 or array_position(p_ids, null) is not null or p_read is null then
    raise exception 'Choose 1 to 100 notifications.' using errcode = '22023';
  end if;
  select count(*) into v_mine
  from private.notification_receipts r
  join private.notifications n on n.id = r.notification_id
  where r.admin_id = v_me and n.id = any (p_ids) and n.category = any (private.my_notification_categories());
  if v_mine <> (select count(distinct x) from unnest(p_ids) x) then
    raise exception 'Notification not found.' using errcode = 'P0002';
  end if;
  update private.notification_receipts r
  set read_at = case when p_read then now() end
  where r.admin_id = v_me and r.notification_id = any (p_ids) and (r.read_at is null) = p_read;
end;
$$;

-- p_upto is the newest notification the admin was shown, so one that arrived
-- since stays unread.
create function public.admin_mark_all_notifications_read(p_upto bigint, p_category text default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me text := private.require_admin();
  v_categories text[] := private.my_notification_categories();
  v_count integer;
begin
  if p_upto is null then
    raise exception 'Unknown notification.' using errcode = '22023';
  end if;
  update private.notification_receipts r set read_at = now()
  from private.notifications n
  where n.id = r.notification_id and r.admin_id = v_me and r.read_at is null and r.archived_at is null
    and n.id <= p_upto and n.category = any (v_categories)
    and (nullif(p_category, '') is null or n.category = p_category);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create function public.admin_archive_notification(p_id bigint, p_archived boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me text := private.require_admin();
  v_categories text[] := private.my_notification_categories();
begin
  if p_archived is null then
    raise exception 'Unknown choice.' using errcode = '22023';
  end if;
  update private.notification_receipts r
  set archived_at = case when p_archived then coalesce(r.archived_at, now()) end,
      read_at = case when p_archived then coalesce(r.read_at, now()) else r.read_at end
  from private.notifications n
  where n.id = r.notification_id and r.admin_id = v_me and n.id = p_id and n.category = any (v_categories);
  if not found then
    raise exception 'Notification not found.' using errcode = 'P0002';
  end if;
end;
$$;

create function public.admin_get_notification_preferences()
returns table (system boolean, payments boolean, workers boolean, customers boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me text := private.require_admin();
begin
  return query
  select coalesce(f.system, true), coalesce(f.payments, true), coalesce(f.workers, true), coalesce(f.customers, true)
  from (select 1) one
  left join private.notification_preferences f on f.admin_id = v_me;
end;
$$;

-- There is no argument for security: it cannot be turned off.
create function public.admin_save_notification_preferences(
  p_system boolean, p_payments boolean, p_workers boolean, p_customers boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me text := private.require_admin();
  v_old record;
  v_changes jsonb;
begin
  if p_system is null or p_payments is null or p_workers is null or p_customers is null then
    raise exception 'Choose on or off.' using errcode = '22023';
  end if;
  insert into private.notification_preferences (admin_id) values (v_me) on conflict do nothing;
  select * into v_old from private.notification_preferences f where f.admin_id = v_me for update;
  v_changes := private.audit_change('system', v_old.system, p_system)
    || private.audit_change('payments', v_old.payments, p_payments)
    || private.audit_change('workers', v_old.workers, p_workers)
    || private.audit_change('customers', v_old.customers, p_customers);
  if v_changes = '{}'::jsonb then
    return;
  end if;
  update private.notification_preferences f
  set system = p_system, payments = p_payments, workers = p_workers, customers = p_customers
  where f.admin_id = v_me;
  perform private.log_event('settings', 'notification_preferences_changed', p_details => jsonb_build_object(
    'changed', (select jsonb_agg(k) from jsonb_object_keys(v_changes) k), 'changes', v_changes));
end;
$$;

-- As in 0020, and someone who is no longer an admin keeps no notifications.
create or replace function public.admin_remove_admin(p_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.lock_admin(p_id);
  update public.profiles p set role = 'customer' where p.id = p_id;
  delete from private.admin_alert_settings a where a.admin_id = p_id;
  delete from private.notification_preferences f where f.admin_id = p_id;
  delete from private.notification_receipts r where r.admin_id = p_id;
end;
$$;

-- The 0021 version, plus the notification preferences.
create or replace function private.audit_action_area(p_action text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_action in ('admin_save_worker', 'admin_review_worker', 'admin_update_workers', 'admin_delete_worker',
      'admin_add_worker_photo', 'admin_set_main_photo', 'admin_remove_worker_photo') then 'worker'
    when p_action in ('admin_reorder_categories', 'admin_reorder_subcategories', 'categories', 'subcategories') then 'category'
    when p_action in ('admin_set_customer_disabled', 'admin_update_customer', 'admin_add_customer_note',
      'admin_delete_customer_note', 'admin_send_customer_message', 'admin_export_customers') then 'customer'
    when p_action in ('admin_record_refund', 'admin_resolve_payment_issue', 'admin_request_payment_check',
      'admin_export_payments', 'admin_export_report', 'admin_set_payment_provider') then 'finance'
    when p_action in ('admin_grant_role', 'admin_update_admin', 'admin_remove_admin', 'admin_set_admin_active',
      'admin_record_sign_out') then 'role'
    when p_action in ('admin_save_general', 'admin_set_maintenance', 'admin_set_brand_image', 'admin_save_price_rules',
      'admin_set_require_2fa', 'admin_save_notification_preferences') then 'settings'
    when p_action = 'admin_retry_job' then 'system'
    when p_action in ('open_page', 'admin_export_audit_events') then 'security'
  end;
$$;

-- 6. Live signal -------------------------------------------------------------------------

-- An admin may listen on their own channel. There is no insert policy, so a
-- browser cannot send.
create policy "admins receive their own notification signal"
  on realtime.messages for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) = 'admin-notifications:' || (select public.current_user_id())
    and (select public.is_admin())
  );

-- 7. Clean-up ----------------------------------------------------------------------------

-- 90 days, read or not. The audit events stay.
create function private.delete_old_notifications()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.notifications n where n.occurred_at < now() - interval '90 days';
$$;

select cron.schedule(
  'notifications-retention',
  '37 23 * * *',
  $cron$ select private.delete_old_notifications(); $cron$
);

-- 8. Who may call what ---------------------------------------------------------------------

do $$
declare
  v_fn regprocedure;
begin
  for v_fn in
    select p.oid::regprocedure from pg_catalog.pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'admin_list_notifications', 'admin_get_notification', 'admin_notification_overview',
      'admin_mark_notifications_read', 'admin_mark_all_notifications_read', 'admin_archive_notification',
      'admin_get_notification_preferences', 'admin_save_notification_preferences')
  loop
    execute format('revoke execute on function %s from public, anon', v_fn);
    execute format('grant execute on function %s to authenticated', v_fn);
  end loop;

  for v_fn in
    select p.oid::regprocedure from pg_catalog.pg_proc p
    where p.pronamespace = 'private'::regnamespace and p.proname in (
      'notification_rule', 'notification_permission', 'signal_admin', 'create_notification', 'notify_from_event',
      'my_notification_categories', 'require_admin', 'find_notifications', 'notification_rows', 'system_checks',
      'delete_old_notifications', 'audit_action_area')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated, service_role', v_fn);
  end loop;
end;
$$;
