-- Audit logs and activity monitoring (spec 0017). Extends private.audit_events
-- from 0014; there is still one log.
--
--   * The log is append-only for every role, the owner included.
--   * Every event has a result. Failures have their own kinds, so nothing that
--     selects by kind or record can show something that did not happen.
--   * An admin's IP address and browser live in private.audit_requests for 90
--     days. The event itself never changes.
--   * Admin sign-ins arrive through the clerk-webhook Edge Function.
--
-- After applying: add the Vault secret 'audit_signing_secret' (same value as
-- AUDIT_SIGNING_SECRET on the website). Without it everything works, and no IP
-- address is stored for requests that come through the website.

-- 1. The log ---------------------------------------------------------------------------

alter table private.audit_events
  add column result text not null default 'success' check (result in ('success', 'failed', 'denied')),
  -- The webhook message that caused it, so a repeated delivery is recorded once.
  add column source_id text check (char_length(source_id) between 1 and 200);

alter table private.audit_events drop constraint audit_events_area_check;
alter table private.audit_events add constraint audit_events_area_check
  check (area in ('worker', 'category', 'customer', 'purchase', 'finance', 'role', 'settings', 'system', 'security'));

create unique index audit_events_source_idx on private.audit_events (source_id) where source_id is not null;
create index audit_events_actor_idx on private.audit_events (actor_id, occurred_at desc, id desc) where actor_id is not null;
create index audit_events_kind_idx on private.audit_events (kind, occurred_at desc, id desc);
create index audit_events_worker_idx on private.audit_events (worker_id, occurred_at desc, id desc) where worker_id is not null;
create index audit_events_failed_idx on private.audit_events (occurred_at desc, id desc) where result <> 'success';

create function private.refuse_audit_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'The audit log cannot be changed.' using errcode = 'DW018';
end;
$$;

-- Per statement, so it also refuses a change that matches no row.
create trigger audit_events_append_only
  before update or delete or truncate on private.audit_events
  for each statement execute function private.refuse_audit_change();

-- 2. Where an admin's request came from ---------------------------------------------------

create table private.audit_requests (
  -- No foreign key: this row goes after 90 days and the event stays.
  event_id     bigint primary key,
  occurred_at  timestamptz not null default now(),
  ip           inet,
  -- True only when our server or Clerk vouched for the address.
  ip_verified  boolean not null default false,
  user_agent   text check (char_length(user_agent) <= 300)
);

comment on table private.audit_requests is
  'IP address and browser of admin events. Personal data: deleted after 90 days. Never holds a customer''s.';

create index audit_requests_occurred_idx on private.audit_requests (occurred_at);

alter table private.audit_requests enable row level security;
revoke all on private.audit_requests from public, anon, authenticated, service_role;

create trigger audit_requests_no_change
  before update or truncate on private.audit_requests
  for each statement execute function private.refuse_audit_change();

create function private.guard_audit_request_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.occurred_at > now() - interval '90 days' then
    raise exception 'The audit log cannot be changed.' using errcode = 'DW018';
  end if;
  return old;
end;
$$;
create trigger audit_requests_keep_90_days
  before delete on private.audit_requests
  for each row execute function private.guard_audit_request_delete();

create function private.delete_old_audit_requests()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.audit_requests r where r.occurred_at < now() - interval '90 days';
$$;

select cron.schedule(
  'audit-requests-retention',
  '17 23 * * *',
  $cron$ select private.delete_old_audit_requests(); $cron$
);

-- The address our website signed for this user, or null. The header is
-- base64(json) + '.' + hex(hmac-sha256): { t: unix seconds, u: user id, ip, ua }.
create function private.signed_client(p_header text, p_user text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_secret text;
  v_body text := split_part(p_header, '.', 1);
  v_client jsonb;
begin
  if p_header is null or p_user is null or char_length(p_header) > 2000 then
    return null;
  end if;
  select s.decrypted_secret into v_secret from vault.decrypted_secrets s where s.name = 'audit_signing_secret';
  if coalesce(char_length(v_secret), 0) < 32 then
    return null;
  end if;
  if encode(extensions.hmac(v_body, v_secret, 'sha256'), 'hex') is distinct from split_part(p_header, '.', 2) then
    return null;
  end if;
  v_client := convert_from(decode(v_body, 'base64'), 'UTF8')::jsonb;
  if v_client ->> 'u' is distinct from p_user
     or abs(extract(epoch from now()) - (v_client ->> 't')::numeric) > 300 then
    return null;
  end if;
  return v_client;
end;
$$;

-- Never blocks the change it describes: any problem here is ignored.
create function private.save_audit_request(p_event_id bigint, p_user text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_headers jsonb;
  v_client jsonb;
  v_verified boolean;
begin
  v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
  if v_headers is null then
    return;
  end if;
  begin
    v_client := private.signed_client(v_headers ->> 'x-dw-client', p_user);
  exception when others then
    v_client := null;
  end;
  v_verified := v_client is not null;
  if not v_verified and v_headers ? 'x-dw-client' then
    -- Sent through a server, so the address below would be the server's own.
    return;
  end if;
  insert into private.audit_requests (event_id, ip, ip_verified, user_agent)
  values (
    p_event_id,
    nullif(btrim(case when v_verified then v_client ->> 'ip' else split_part(v_headers ->> 'x-forwarded-for', ',', 1) end), '')::inet,
    v_verified,
    nullif(left(regexp_replace(case when v_verified then v_client ->> 'ua' else v_headers ->> 'user-agent' end, '[[:cntrl:]]', '', 'g'), 300), '')
  );
exception when others then
  null;
end;
$$;

-- 3. Writing events --------------------------------------------------------------------------

-- The 0014 version, plus the result and the admin's address.
drop function private.log_event(text, text, uuid, text, uuid, uuid, integer, jsonb);
create function private.log_event(
  p_area text,
  p_kind text,
  p_worker_id uuid default null,
  p_profile_id text default null,
  p_payment_id uuid default null,
  p_category_id uuid default null,
  p_amount_santim integer default null,
  p_details jsonb default '{}'::jsonb,
  p_result text default 'success'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor text := (select public.current_user_id());
  v_role text;
  v_id bigint;
begin
  select p.role into v_role from public.profiles p where p.id = v_actor;
  insert into private.audit_events
    (area, kind, actor_id, actor_role, worker_id, profile_id, payment_id, category_id, amount_santim, details, result)
  values (
    p_area, p_kind, v_actor, v_role,
    p_worker_id, p_profile_id, p_payment_id, p_category_id, p_amount_santim, p_details, p_result
  )
  returning id into v_id;
  if v_role in ('super_admin', 'admin', 'finance_admin') then
    perform private.save_audit_request(v_id, v_actor);
  end if;
end;
$$;

-- { field: { from, to } } for one field, or {} when it did not change. Only for
-- values that say nothing about a person.
create function private.audit_change(p_field text, p_from anyelement, p_to anyelement)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when p_from is distinct from p_to
    then jsonb_build_object(p_field, jsonb_build_object('from', to_jsonb(p_from), 'to', to_jsonb(p_to)))
    else '{}'::jsonb end;
$$;

-- 4. Functions that change ----------------------------------------------------------------------

-- The 0020 version, plus old and new values that say nothing about the person.
-- Status and price keep their own keys, which the price history reads.
create or replace function private.audit_workers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_changed text[];
  v_details jsonb;
  v_changes jsonb;
  v_kind text;
begin
  if tg_op = 'INSERT' then
    perform private.log_event('worker', 'worker_created', p_worker_id => new.id,
      p_details => jsonb_build_object('status', new.verification_status));
    return null;
  elsif tg_op = 'DELETE' then
    perform private.log_event('worker', 'worker_deleted', p_worker_id => old.id);
    return null;
  end if;

  v_changed := array_remove(array[
    case when new.display_name is distinct from old.display_name then 'name' end,
    case when new.profession is distinct from old.profession then 'profession' end,
    case when new.specialization is distinct from old.specialization then 'specialization' end,
    case when new.category_id is distinct from old.category_id then 'category' end,
    case when new.subcategory_id is distinct from old.subcategory_id then 'subcategory' end,
    case when new.location is distinct from old.location
           or new.location_slug is distinct from old.location_slug then 'location' end,
    case when new.area is distinct from old.area then 'area' end,
    case when new.neighborhood is distinct from old.neighborhood then 'neighborhood' end,
    case when new.years_experience is distinct from old.years_experience then 'experience' end,
    case when new.bio is distinct from old.bio then 'about' end,
    case when new.skills is distinct from old.skills then 'skills' end,
    case when new.languages is distinct from old.languages then 'languages' end,
    case when new.availability is distinct from old.availability then 'availability' end,
    case when new.verification_status is distinct from old.verification_status then 'status' end,
    case when new.unlock_price_santim is distinct from old.unlock_price_santim then 'price' end,
    case when new.consent_recorded_at is distinct from old.consent_recorded_at then 'consent' end,
    case when new.is_listed is distinct from old.is_listed then 'listing' end
  ], null);
  if cardinality(v_changed) = 0 then
    return null;
  end if;

  v_kind := case
    when old.verification_status = 'suspended' and new.verification_status <> 'suspended' then 'worker_restored'
    when new.verification_status is distinct from old.verification_status then
      case new.verification_status
        when 'verified' then 'worker_verified'
        when 'rejected' then 'worker_rejected'
        when 'suspended' then 'worker_suspended'
        else 'worker_status_changed'
      end
    when new.is_listed and not old.is_listed then 'worker_listed'
    when old.is_listed and not new.is_listed then 'worker_hidden'
    when new.unlock_price_santim is distinct from old.unlock_price_santim then 'worker_price_changed'
    else 'worker_updated'
  end;

  v_details := jsonb_build_object('changed', to_jsonb(v_changed));
  if 'status' = any (v_changed) then
    v_details := v_details || jsonb_build_object('old_status', old.verification_status, 'status', new.verification_status);
  end if;
  if 'price' = any (v_changed) then
    v_details := v_details || jsonb_build_object('old_price_santim', old.unlock_price_santim, 'price_santim', new.unlock_price_santim);
  end if;

  v_changes := private.audit_change('location', old.location, new.location)
    || private.audit_change('experience', old.years_experience, new.years_experience)
    || private.audit_change('availability', old.availability, new.availability)
    || private.audit_change('listing', old.is_listed, new.is_listed)
    || private.audit_change('consent', old.consent_recorded_at is not null, new.consent_recorded_at is not null);
  if 'category' = any (v_changed) then
    v_changes := v_changes || private.audit_change('category',
      (select c.name from public.categories c where c.id = old.category_id),
      (select c.name from public.categories c where c.id = new.category_id));
  end if;
  if 'subcategory' = any (v_changed) then
    v_changes := v_changes || private.audit_change('subcategory',
      (select s.name from public.subcategories s where s.id = old.subcategory_id),
      (select s.name from public.subcategories s where s.id = new.subcategory_id));
  end if;
  if v_changes <> '{}'::jsonb then
    v_details := v_details || jsonb_build_object('changes', v_changes);
  end if;

  perform private.log_event('worker', v_kind, p_worker_id => new.id, p_details => v_details);
  return null;
end;
$$;

-- The 0020 version, plus old and new values.
create or replace function private.audit_categories()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_changed text[];
begin
  if tg_op = 'INSERT' then
    perform private.log_event('category', 'category_created', p_category_id => new.id,
      p_details => jsonb_build_object('category', new.name));
    return null;
  elsif tg_op = 'DELETE' then
    perform private.log_event('category', 'category_deleted', p_category_id => old.id,
      p_details => jsonb_build_object('category', old.name));
    return null;
  end if;

  v_changed := array_remove(array[
    case when new.name is distinct from old.name then 'name' end,
    case when new.slug is distinct from old.slug then 'link name' end,
    case when new.sort_order is distinct from old.sort_order then 'order' end,
    case when new.is_active is distinct from old.is_active then 'active' end,
    case when new.icon_key is distinct from old.icon_key then 'icon' end
  ], null);
  if cardinality(v_changed) > 0 then
    perform private.log_event('category', 'category_updated', p_category_id => new.id,
      p_details => jsonb_build_object('category', new.name, 'changed', to_jsonb(v_changed),
        'changes', private.audit_change('name', old.name, new.name)
          || private.audit_change('link name', old.slug, new.slug)
          || private.audit_change('order', old.sort_order, new.sort_order)
          || private.audit_change('active', old.is_active, new.is_active)));
  end if;
  return null;
end;
$$;

-- The 0020 version, plus old and new values.
create or replace function private.audit_subcategories()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.subcategories%rowtype;
  v_category text;
  v_changed text[] := '{}';
  v_changes jsonb := '{}';
begin
  if tg_op = 'DELETE' then
    v_row := old;
  else
    v_row := new;
  end if;
  select c.name into v_category from public.categories c where c.id = v_row.category_id;
  if tg_op = 'UPDATE' then
    v_changed := array_remove(array[
      case when new.name is distinct from old.name then 'name' end,
      case when new.sort_order is distinct from old.sort_order then 'order' end,
      case when new.is_active is distinct from old.is_active then 'active' end
    ], null);
    if cardinality(v_changed) = 0 then
      return null;
    end if;
    v_changes := private.audit_change('name', old.name, new.name)
      || private.audit_change('order', old.sort_order, new.sort_order)
      || private.audit_change('active', old.is_active, new.is_active);
  elsif tg_op = 'DELETE' and v_category is null then
    -- Deleted with its category, which has its own event.
    return null;
  end if;
  perform private.log_event('category',
    case tg_op when 'INSERT' then 'subcategory_created' when 'DELETE' then 'subcategory_deleted' else 'subcategory_updated' end,
    p_category_id => v_row.category_id,
    p_details => jsonb_build_object('category', v_category, 'subcategory', v_row.name, 'changed', to_jsonb(v_changed),
      'changes', v_changes));
  return null;
end;
$$;

-- The 0018 version, plus old and new values.
create or replace function private.audit_payment_providers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.log_event('finance', 'payment_provider_changed',
      p_details => jsonb_build_object('provider', old.code, 'removed', true));
  elsif tg_op = 'INSERT' then
    perform private.log_event('finance', 'payment_provider_changed',
      p_details => jsonb_build_object('provider', new.code, 'enabled', new.is_enabled, 'mode', new.mode));
  elsif (new.is_enabled, new.mode) is distinct from (old.is_enabled, old.mode) then
    perform private.log_event('finance', 'payment_provider_changed',
      p_details => jsonb_build_object('provider', new.code, 'enabled', new.is_enabled, 'mode', new.mode,
        'changes', private.audit_change('enabled', old.is_enabled, new.is_enabled)
          || private.audit_change('mode', old.mode, new.mode)));
  end if;
  return null;
end;
$$;

-- The 0020 version, plus the platform's old and new name.
create or replace function private.platform_settings_after_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_changed text[];
  v_key text;
begin
  -- Files no slot uses any more.
  for v_key in
    select k from unnest(array[old.logo_key, old.logo_dark_key, old.favicon_key]) k
    where k is not null
      and k not in (select n from unnest(array[new.logo_key, new.logo_dark_key, new.favicon_key]) n where n is not null)
  loop
    perform private.enqueue_r2_delete(v_key);
  end loop;

  -- Field names only: contact details never go in the log.
  v_changed := array_remove(array[
    case when new.name is distinct from old.name then 'name' end,
    case when new.description is distinct from old.description then 'description' end,
    case when new.support_email is distinct from old.support_email then 'support email' end,
    case when new.support_phone is distinct from old.support_phone then 'support phone' end,
    case when new.logo_key is distinct from old.logo_key then 'logo' end,
    case when new.logo_dark_key is distinct from old.logo_dark_key then 'dark logo' end,
    case when new.favicon_key is distinct from old.favicon_key then 'favicon' end,
    case when new.maintenance_message is distinct from old.maintenance_message then 'maintenance message' end
  ], null);
  if cardinality(v_changed) > 0 then
    perform private.log_event('settings', 'settings_changed',
      p_details => jsonb_build_object('changed', to_jsonb(v_changed),
        'changes', private.audit_change('name', old.name, new.name)));
  end if;

  if new.maintenance_on is distinct from old.maintenance_on then
    perform private.log_event('settings', case when new.maintenance_on then 'maintenance_on' else 'maintenance_off' end);
  end if;

  if new.require_admin_2fa is distinct from old.require_admin_2fa then
    perform private.log_event('settings',
      case when new.require_admin_2fa then 'two_factor_required' else 'two_factor_optional' end);
  end if;

  if (new.default_price_santim, new.min_price_santim, new.max_price_santim)
     is distinct from (old.default_price_santim, old.min_price_santim, old.max_price_santim) then
    perform private.log_event('settings', 'price_rules_changed', p_details => jsonb_build_object(
      'old_default', old.default_price_santim, 'default', new.default_price_santim,
      'old_min', old.min_price_santim, 'min', new.min_price_santim,
      'old_max', old.max_price_santim, 'max', new.max_price_santim));
  end if;
  return null;
end;
$$;

-- The 0015 version, plus one failed event for each worker that could not be changed.
create or replace function public.admin_update_workers(
  p_ids uuid[], p_action text, p_note text default null, p_price_santim integer default null
)
returns table (id uuid, ok boolean, code text, detail text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_detail text;
begin
  if not public.has_admin_permission('workers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_ids), 0) not between 1 and 100 or array_position(p_ids, null) is not null then
    raise exception 'Choose 1 to 100 workers.' using errcode = '22023';
  end if;
  if p_action is null or p_action not in ('publish', 'unpublish', 'suspend', 'restore', 'set_price') then
    raise exception 'Unknown action.' using errcode = '22023';
  end if;
  if p_action = 'set_price' and (p_price_santim is null or p_price_santim not between 100 and 100000000) then
    raise exception 'The price is out of range.' using errcode = '22023';
  end if;
  if p_action = 'suspend' and nullif(btrim(p_note), '') is null then
    raise exception 'A note is required.' using errcode = 'DW012';
  end if;
  if char_length(btrim(p_note)) > 500 then
    raise exception 'The note is too long.' using errcode = '22023';
  end if;

  -- One order for everyone, so two bulk actions cannot deadlock.
  for v_id in select distinct x from unnest(p_ids) x order by x loop
    begin
      perform 1 from public.workers w where w.id = v_id for update;
      if not found then
        raise exception 'Worker not found.' using errcode = 'P0002';
      end if;
      case p_action
        when 'publish' then
          perform private.require_publishable(v_id);
          update public.workers w set is_listed = true where w.id = v_id and not w.is_listed;
        when 'unpublish' then
          update public.workers w set is_listed = false where w.id = v_id and w.is_listed;
        when 'suspend' then
          perform private.change_worker_status(v_id, 'suspended', '{}', p_note);
        when 'restore' then
          perform private.change_worker_status(v_id, null, '{}', p_note, true);
        when 'set_price' then
          update public.workers w set unlock_price_santim = p_price_santim
          where w.id = v_id and w.unlock_price_santim <> p_price_santim;
      end case;
      id := v_id; ok := true; code := null; detail := null;
    exception when sqlstate 'P0002' or sqlstate 'DW009' or sqlstate 'DW010' then
      get stacked diagnostics v_detail = pg_exception_detail;
      id := v_id; ok := false; code := sqlstate; detail := nullif(v_detail, '');
      -- The others in this call still go through, so the caller sees no error to report.
      perform private.log_event('worker', 'action_failed', p_worker_id => v_id, p_result => 'failed',
        p_details => jsonb_build_object('action', 'admin_update_workers', 'code', sqlstate));
    end;
    return next;
  end loop;
end;
$$;

-- The 0020 version, for the dashboard: only what really happened.
create or replace function public.admin_list_activity(
  p_area text default null,
  p_from date default null,
  p_to date default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id bigint, occurred_at timestamptz, area text, kind text,
  actor_id text, actor_name text, actor_role text,
  worker_id uuid, worker_name text, worker_profession text, worker_photo_key text,
  profile_id text, profile_name text, payment_id uuid,
  amount_santim integer, details jsonb, total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_finance boolean := public.has_admin_permission('finance');
  v_areas text[] := array_remove(array[
    case when public.has_admin_permission('workers') then 'worker' end,
    case when public.has_admin_permission('workers') then 'category' end,
    case when public.has_admin_permission('customers') then 'customer' end,
    case when v_finance or public.has_admin_permission('customers') then 'purchase' end,
    case when v_finance then 'finance' end,
    case when public.has_admin_permission('roles') then 'role' end,
    case when public.has_admin_permission('settings') then 'settings' end,
    case when public.has_admin_permission('settings') then 'system' end
  ], null);
  v_from timestamptz := p_from::timestamp at time zone 'Africa/Addis_Ababa';
  v_to timestamptz := (p_to + 1)::timestamp at time zone 'Africa/Addis_Ababa';
  v_total bigint;
begin
  if cardinality(v_areas) = 0 then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if nullif(p_area, '') is not null then
    v_areas := array(select a from unnest(v_areas) a where a = p_area);
  end if;

  select count(*) into v_total from (
    select 1 from private.audit_events e
    where e.area = any (v_areas) and e.result = 'success'
      and (v_from is null or e.occurred_at >= v_from)
      and (v_to is null or e.occurred_at < v_to)
    limit 10000
  ) capped;

  return query
  with page as (
    select e.* from private.audit_events e
    where e.area = any (v_areas) and e.result = 'success'
      and (v_from is null or e.occurred_at >= v_from)
      and (v_to is null or e.occurred_at < v_to)
    order by e.occurred_at desc, e.id desc
    limit least(greatest(coalesce(p_limit, 20), 1), 100)
    offset least(greatest(coalesce(p_offset, 0), 0), 10000)
  )
  select
    e.id, e.occurred_at, e.area, e.kind,
    e.actor_id, a.full_name, e.actor_role,
    w.id, w.display_name, w.profession, w.photo_key,
    e.profile_id, s.full_name,
    case when v_finance then e.payment_id end,
    case when v_finance then e.amount_santim end,
    e.details, v_total
  from page e
  left join public.profiles a on a.id = e.actor_id
  left join public.workers w on w.id = e.worker_id
  left join public.profiles s on s.id = e.profile_id
  order by e.occurred_at desc, e.id desc;
end;
$$;

-- The 0017 version: only what really happened.
create or replace function public.admin_list_customer_activity(p_id text, p_limit integer default 20, p_offset integer default 0)
returns table (
  event_key text, occurred_at timestamptz, kind text,
  actor_id text, actor_name text, actor_role text,
  worker_id uuid, worker_name text, amount_santim integer, details jsonb, total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_finance boolean := public.has_admin_permission('finance');
  v_areas text[] := case when v_finance then array['customer', 'purchase', 'finance'] else array['customer', 'purchase'] end;
begin
  if not public.has_admin_permission('customers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_id and p.role = 'customer') then
    return;
  end if;

  return query
  with everything as (
    select 'e' || e.id as key, e.occurred_at as at, e.kind as what, e.actor_id as actor, e.actor_role as a_role,
           e.worker_id as worker, e.amount_santim as amount, e.details as info, e.id as seq
    from private.audit_events e
    where e.profile_id = p_id and e.area = any (v_areas) and e.result = 'success'
    union all
    select 'f' || s.worker_id, s.created_at, 'favorite_added', s.customer_id, 'customer',
           s.worker_id, null, '{}'::jsonb, 0
    from public.saved_workers s
    where s.customer_id = p_id
  )
  select
    x.key, x.at, x.what, x.actor, a.full_name, x.a_role, w.id, w.display_name,
    case when v_finance then x.amount end, x.info, count(*) over ()
  from everything x
  left join public.profiles a on a.id = x.actor
  left join public.workers w on w.id = x.worker
  order by x.at desc, x.seq desc, x.key
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 10000);
end;
$$;

-- The 0018 version: only what really happened.
create or replace function public.admin_payment_history(p_id uuid)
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
        where e.payment_id = p_id and e.area in ('finance', 'purchase') and e.result = 'success'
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

-- 5. Failures ------------------------------------------------------------------------------------

-- Every admin action that can be recorded as failed, and its area. Mirrored in
-- lib/audit-actions.ts (a test compares the two).
create function private.audit_action_area(p_action text)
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
      'admin_set_require_2fa') then 'settings'
    when p_action = 'admin_retry_job' then 'system'
    when p_action in ('open_page', 'admin_export_audit_events') then 'security'
  end;
$$;

-- A refused change rolls back its own log row, so the caller reports it in a
-- second request. The caller can only add a failure about themselves: who, when
-- and in which area are decided here. p_code is an error code, never a message.
create function public.admin_record_failure(
  p_action text, p_code text,
  p_worker_id uuid default null, p_profile_id text default null, p_payment_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me text := (select public.current_user_id());
  v_area text := private.audit_action_area(p_action);
  v_denied boolean := p_action = 'open_page' or p_code = '42501';
begin
  -- my_admin_state also returns an admin who is turned off or lacks two-factor.
  if not exists (select 1 from private.my_admin_state()) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if v_area is null or p_code is null or p_code !~ '^[A-Za-z0-9_]{1,20}$'
     or p_profile_id !~ '^user_[A-Za-z0-9]{1,60}$' then
    raise exception 'Unknown failure.' using errcode = '22023';
  end if;

  -- One page can report the same refusal several times at once.
  perform pg_advisory_xact_lock(hashtextextended('audit_failure:' || v_me, 0));
  if exists (
    select 1 from private.audit_events e
    where e.actor_id = v_me and e.occurred_at > now() - interval '10 minutes' and e.result <> 'success'
      and e.details ->> 'action' = p_action and e.details ->> 'code' = p_code
      and e.worker_id is not distinct from p_worker_id
      and e.profile_id is not distinct from p_profile_id
      and e.payment_id is not distinct from p_payment_id
  ) then
    return;
  end if;
  if not private.consume_rate_limit('audit_failure', 60, interval '1 hour') then
    return;
  end if;

  perform private.log_event(
    case when v_denied then 'security' else v_area end,
    case when v_denied then 'access_denied' else 'action_failed' end,
    p_worker_id, p_profile_id, p_payment_id,
    p_details => jsonb_build_object('action', p_action, 'code', p_code),
    p_result => case when v_denied then 'denied' else 'failed' end);
end;
$$;

-- 6. Sign-ins, from Clerk's session webhooks (service role) ------------------------------------------

-- Only for someone who is an admin now. A revoked or expired session was not
-- ended by its owner, so it has no actor and no address.
create function public.record_admin_session(
  p_source_id text, p_event text, p_user_id text, p_at timestamptz default null,
  p_ip text default null, p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_own boolean := p_event in ('created', 'removed');
  v_ip inet;
  v_id bigint;
begin
  if p_event is null or p_event not in ('created', 'removed', 'ended', 'revoked')
     or nullif(p_source_id, '') is null then
    raise exception 'Unknown event.' using errcode = '22023';
  end if;
  select p.role into v_role from public.profiles p
  where p.id = p_user_id and p.deleted_at is null and p.role in ('super_admin', 'admin', 'finance_admin');
  if not found then
    return;
  end if;

  insert into private.audit_events (area, kind, actor_id, actor_role, profile_id, source_id, details)
  values (
    'security',
    case p_event
      when 'created' then 'admin_session_started'
      when 'removed' then 'admin_session_left'
      when 'ended' then 'admin_session_ended'
      else 'admin_session_revoked'
    end,
    case when v_own then p_user_id end, case when v_own then v_role end, p_user_id, p_source_id,
    case when p_at is null then '{}'::jsonb else jsonb_build_object('reported_at', p_at) end)
  on conflict (source_id) where source_id is not null do nothing
  returning id into v_id;

  if v_id is not null and v_own then
    begin
      v_ip := nullif(btrim(p_ip), '')::inet;
    exception when others then
      v_ip := null;
    end;
    insert into private.audit_requests (event_id, ip, ip_verified, user_agent)
    values (v_id, v_ip, v_ip is not null, nullif(left(regexp_replace(p_user_agent, '[[:cntrl:]]', '', 'g'), 300), ''));
  end if;
end;
$$;

-- 7. Reading the log -------------------------------------------------------------------------------------

-- The areas the caller may read. Empty for anyone who is not an admin.
create function private.my_audit_areas()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select array_remove(array[
    case when public.has_admin_permission('workers') then 'worker' end,
    case when public.has_admin_permission('workers') then 'category' end,
    case when public.has_admin_permission('customers') then 'customer' end,
    case when public.has_admin_permission('finance') or public.has_admin_permission('customers') then 'purchase' end,
    case when public.has_admin_permission('finance') then 'finance' end,
    case when public.has_admin_permission('roles') then 'role' end,
    case when public.has_admin_permission('roles') then 'security' end,
    case when public.has_admin_permission('settings') then 'settings' end,
    case when public.has_admin_permission('settings') then 'system' end
  ], null);
$$;

-- Matching events of the caller's areas, newest first. The one place that
-- filters, for the list, its count and the export.
--   p_admin    part of an admin's name; also of their email with 'roles'
--   p_kinds, p_actions   an event matches with either; both null means all
create function private.find_audit_events(
  p_admin text, p_kinds text[], p_actions text[], p_area text, p_result text, p_from date, p_to date,
  p_limit integer, p_offset integer
)
returns setof private.audit_events
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_areas text[] := private.my_audit_areas();
  v_from timestamptz := p_from::timestamp at time zone 'Africa/Addis_Ababa';
  v_to timestamptz := (p_to + 1)::timestamp at time zone 'Africa/Addis_Ababa';
  v_search text := nullif(btrim(p_admin), '');
  v_people text[];
begin
  if cardinality(v_areas) = 0 then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if char_length(v_search) > 100 or cardinality(p_kinds) > 200 or cardinality(p_actions) > 200
     or nullif(p_result, '') not in ('success', 'failed', 'denied') then
    raise exception 'Unknown filter.' using errcode = '22023';
  end if;
  if nullif(p_area, '') is not null then
    v_areas := array(select a from unnest(v_areas) a where a = p_area);
  end if;
  if v_search is not null then
    v_search := '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
    select coalesce(array_agg(p.id), '{}') into v_people
    from public.profiles p
    where (p.full_name ilike v_search or (p.email ilike v_search and public.has_admin_permission('roles')))
      and (p.role <> 'customer' or exists (
        select 1 from private.audit_events x
        where x.actor_id = p.id and x.actor_role in ('super_admin', 'admin', 'finance_admin')));
  end if;

  return query
  select e.* from private.audit_events e
  where e.area = any (v_areas)
    and (v_from is null or e.occurred_at >= v_from)
    and (v_to is null or e.occurred_at < v_to)
    and (nullif(p_result, '') is null or e.result = p_result)
    and ((p_kinds is null and p_actions is null)
      or e.kind = any (p_kinds) or e.details ->> 'action' = any (p_actions))
    and (v_people is null
      or (e.actor_id = any (v_people) and e.actor_role in ('super_admin', 'admin', 'finance_admin'))
      -- A session that expired or was revoked has no actor, only its owner.
      or (e.area = 'security' and e.profile_id = any (v_people)))
  order by e.occurred_at desc, e.id desc
  limit p_limit offset p_offset;
end;
$$;

-- Events with the names their ids still point to. Hides what the caller's
-- permissions do not cover; callers pass only events of their own areas.
create function private.audit_event_rows(p_ids bigint[])
returns table (
  id bigint, occurred_at timestamptz, area text, kind text, result text,
  actor_id text, actor_name text, actor_role text,
  worker_id uuid, worker_name text, worker_profession text, worker_photo_key text,
  profile_id text, profile_name text, payment_id uuid, amount_santim integer, details jsonb,
  ip text, ip_verified boolean, user_agent text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    e.id, e.occurred_at, e.area, e.kind, e.result,
    e.actor_id, a.full_name, e.actor_role,
    w.id, w.display_name, w.profession, w.photo_key,
    e.profile_id, s.full_name,
    case when public.has_admin_permission('finance') then e.payment_id end,
    case when public.has_admin_permission('finance') then e.amount_santim end,
    e.details,
    host(r.ip), r.ip_verified, r.user_agent
  from private.audit_events e
  left join public.profiles a on a.id = e.actor_id
  left join public.workers w on w.id = e.worker_id
  left join public.profiles s on s.id = e.profile_id
  left join private.audit_requests r on r.event_id = e.id
    and (select public.has_admin_permission('roles'))
  where e.id = any (p_ids);
$$;

-- total_count stops at 10,000 so it stays quick; older events are reached with dates.
create function public.admin_list_audit_events(
  p_admin text default null, p_kinds text[] default null, p_actions text[] default null,
  p_area text default null, p_result text default null, p_from date default null, p_to date default null,
  p_limit integer default 20, p_offset integer default 0
)
returns table (
  id bigint, occurred_at timestamptz, area text, kind text, result text,
  actor_id text, actor_name text, actor_role text,
  worker_id uuid, worker_name text, worker_profession text, worker_photo_key text,
  profile_id text, profile_name text, payment_id uuid, amount_santim integer, details jsonb,
  ip text, ip_verified boolean, user_agent text, total_count bigint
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
  from private.find_audit_events(p_admin, p_kinds, p_actions, p_area, p_result, p_from, p_to, 10000, 0);
  select array_agg(f.id) into v_ids
  from private.find_audit_events(p_admin, p_kinds, p_actions, p_area, p_result, p_from, p_to,
    least(greatest(coalesce(p_limit, 20), 1), 100), least(greatest(coalesce(p_offset, 0), 0), 10000)) f;
  return query
  select r.*, v_total from private.audit_event_rows(v_ids) r order by r.occurred_at desc, r.id desc;
end;
$$;

-- security_alerts is null without the 'roles' permission.
create function public.admin_audit_overview(p_from date, p_to date)
returns table (total bigint, active_admins bigint, succeeded bigint, not_succeeded bigint, security_alerts bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_areas text[] := private.my_audit_areas();
begin
  if cardinality(v_areas) = 0 then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or not isfinite(p_from) or not isfinite(p_to) or p_from > p_to then
    raise exception 'Invalid date range.' using errcode = '22023';
  end if;
  return query
  select count(*),
    count(distinct e.actor_id) filter (where e.actor_role in ('super_admin', 'admin', 'finance_admin')),
    count(*) filter (where e.actor_role in ('super_admin', 'admin', 'finance_admin') and e.result = 'success'),
    count(*) filter (where e.result <> 'success'),
    case when public.has_admin_permission('roles') then count(*) filter (where e.kind in (
      'access_denied', 'role_changed', 'admin_turned_on', 'admin_session_revoked', 'two_factor_optional')) end
  from private.audit_events e
  where e.area = any (v_areas)
    and e.occurred_at >= p_from::timestamp at time zone 'Africa/Addis_Ababa'
    and e.occurred_at < (p_to + 1)::timestamp at time zone 'Africa/Addis_Ababa';
end;
$$;

-- One event and up to 10 related ones: about the same payment, worker, person or
-- category, else by the same admin within an hour. An event outside the
-- caller's areas is "not found", as if it did not exist.
create function public.admin_get_audit_event(p_id bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_areas text[] := private.my_audit_areas();
  v_finance boolean := public.has_admin_permission('finance');
  v_event private.audit_events%rowtype;
  v_ids bigint[];
begin
  if cardinality(v_areas) = 0 then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  select * into v_event from private.audit_events e where e.id = p_id and e.area = any (v_areas);
  if not found then
    raise exception 'Event not found.' using errcode = 'P0002';
  end if;

  select array_agg(x.id) into v_ids from (
    select e.id from private.audit_events e
    where e.area = any (v_areas) and e.id <> p_id
      and case
        when v_event.payment_id is not null and v_finance then e.payment_id = v_event.payment_id
        when v_event.worker_id is not null then e.worker_id = v_event.worker_id
        when v_event.profile_id is not null then e.profile_id = v_event.profile_id
        when v_event.category_id is not null then e.category_id = v_event.category_id
        else e.actor_id = v_event.actor_id
          and e.occurred_at between v_event.occurred_at - interval '1 hour' and v_event.occurred_at + interval '1 hour'
      end
    order by abs(extract(epoch from e.occurred_at - v_event.occurred_at)), e.id desc
    limit 10
  ) x;

  return jsonb_build_object(
    'event', (select to_jsonb(r) from private.audit_event_rows(array[p_id]) r),
    'related', (select coalesce(jsonb_agg(to_jsonb(r) - 'ip' - 'ip_verified' - 'user_agent'
        order by r.occurred_at desc, r.id desc), '[]'::jsonb)
      from private.audit_event_rows(v_ids) r));
end;
$$;

-- All matches as one JSON value, because the API cuts row results at its own
-- limit. No IP addresses: a file would outlive their 90 days. The search text
-- is not logged, because it can be a person's name or email.
create function public.admin_export_audit_events(
  p_admin text default null, p_kinds text[] default null, p_actions text[] default null,
  p_area text default null, p_result text default null, p_from date default null, p_to date default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids bigint[];
  v_count integer;
  v_rows jsonb;
begin
  perform private.require_permission('roles');
  if nullif(p_area, '') is not null and p_area <> all (private.my_audit_areas()) then
    raise exception 'Unknown filter.' using errcode = '22023';
  end if;
  if not private.consume_rate_limit('export_audit', 10, interval '1 hour') then
    raise exception 'Too many exports. Try again later.' using errcode = 'PT429';
  end if;
  select coalesce(array_agg(f.id), '{}') into v_ids
  from private.find_audit_events(p_admin, p_kinds, p_actions, p_area, p_result, p_from, p_to, 5001, 0) f;
  v_count := cardinality(v_ids);
  if v_count > 5000 then
    raise exception 'More than 5,000 events match. Narrow the filters.' using errcode = 'DW017';
  end if;
  select coalesce(jsonb_agg(to_jsonb(r) - 'ip' - 'ip_verified' - 'user_agent' - 'worker_photo_key'
      order by r.occurred_at desc, r.id desc), '[]'::jsonb)
    into v_rows
  from private.audit_event_rows(v_ids) r;

  perform private.log_event('security', 'audit_exported', p_details => jsonb_strip_nulls(jsonb_build_object(
    'rows', v_count, 'filter_area', nullif(p_area, ''), 'filter_result', nullif(p_result, ''),
    'from', p_from, 'to', p_to,
    'searched_admin', case when nullif(btrim(p_admin), '') is not null then true end,
    'searched_action', case when p_kinds is not null or p_actions is not null then true end)));
  return v_rows;
end;
$$;

-- 8. Who may call what ---------------------------------------------------------------------------------------

do $$
declare
  v_fn regprocedure;
begin
  for v_fn in
    select p.oid::regprocedure from pg_catalog.pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'admin_record_failure', 'admin_list_audit_events', 'admin_audit_overview',
      'admin_get_audit_event', 'admin_export_audit_events')
  loop
    execute format('revoke execute on function %s from public, anon', v_fn);
    execute format('grant execute on function %s to authenticated', v_fn);
  end loop;

  for v_fn in
    select p.oid::regprocedure from pg_catalog.pg_proc p
    where p.pronamespace = 'private'::regnamespace and p.proname in (
      'refuse_audit_change', 'guard_audit_request_delete', 'delete_old_audit_requests', 'signed_client',
      'save_audit_request', 'log_event', 'audit_change', 'audit_action_area', 'my_audit_areas',
      'find_audit_events', 'audit_event_rows')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated, service_role', v_fn);
  end loop;
end;
$$;

revoke execute on function public.record_admin_session(text, text, text, timestamptz, text, text)
  from public, anon, authenticated;
grant execute on function public.record_admin_session(text, text, text, timestamptz, text, text) to service_role;
