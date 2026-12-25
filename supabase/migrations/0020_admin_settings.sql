-- 0020: admin settings (spec 0016).
--
--   * One row of platform settings: name, contacts, brand images, maintenance
--     mode, price rules and the two-factor rule for admins.
--   * A new permission, 'settings', held by super_admin only.
--   * A Super Admin manages admins in Settings. Before this, roles were only
--     given with SQL.
--   * Maintenance mode stops NEW payments only. record_verified_payment,
--     get_worker_contact and has_contact_access are not touched, so a started
--     payment finishes and a bought contact always opens.
--   * Subcategories, category icons, price limits, the admins' alerts, and
--     what the System page reads.
--   * No credential is stored here, and no function returns one.
--
-- Defaults change nothing visible: today's name, no limits, everything off.
--
-- Before applying, this should return no rows. A listed admin was suspended as
-- a customer, and would lose admin access:
--   select id, role from public.profiles
--   where role <> 'customer' and disabled_at is not null;
--
-- Error codes added here:
--   DW021 someone else saved these settings first
--   DW022 the price is outside the limits (detail: minimum,maximum in santim)
--   DW023 this person is already an admin
--   DW024 admins cannot change their own role or access
--   DW025 this session did not use two-factor
--   DW026 this provider change is not allowed
--   DW027 this account is suspended
--   DW028 the subcategory does not belong to the category

-- 1. Settings ------------------------------------------------------------------------

create table private.platform_settings (
  id                    boolean primary key default true check (id),
  name                  text not null check (name = btrim(name) and char_length(name) between 1 and 60),
  description           text not null check (description = btrim(description) and char_length(description) between 1 and 200),
  support_email         text check (char_length(support_email) <= 320 and support_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  support_phone         text check (support_phone ~ '^\+[1-9][0-9]{7,14}$'),
  logo_key              text check (logo_key ~ '^brand/[0-9a-f]{32}\.(webp|jpg|png)$'),
  logo_dark_key         text check (logo_dark_key ~ '^brand/[0-9a-f]{32}\.(webp|jpg|png)$'),
  favicon_key           text check (favicon_key ~ '^brand/[0-9a-f]{32}\.(webp|jpg|png)$'),
  maintenance_on        boolean not null default false,
  maintenance_message   text not null default '' check (char_length(maintenance_message) <= 200),
  default_price_santim  integer,
  min_price_santim      integer not null default 100,
  max_price_santim      integer not null default 100000000,
  require_admin_2fa     boolean not null default false,
  -- Raised by each save of its own form, so an old page cannot overwrite a newer save.
  general_version       integer not null default 1,
  price_version         integer not null default 1,
  updated_at            timestamptz not null default now(),
  updated_by            text references public.profiles (id) on delete set null,
  constraint platform_settings_price_range check (
    min_price_santim >= 100 and max_price_santim <= 100000000 and min_price_santim <= max_price_santim
    and (default_price_santim is null or default_price_santim between min_price_santim and max_price_santim)
  )
);

comment on table private.platform_settings is
  'Exactly one row. Read and written only through functions. Never store a credential here.';

insert into private.platform_settings (name, description) values
  ('Digital Workers', 'Discover skilled and reliable workers for your home, business, and everyday needs.');

alter table private.platform_settings enable row level security;
revoke all on private.platform_settings from public, anon, authenticated, service_role;

create trigger platform_settings_set_updated_at
  before update on private.platform_settings
  for each row execute function public.set_updated_at();

create table private.admin_alert_settings (
  admin_id      text primary key references public.profiles (id) on delete cascade,
  purchases     boolean not null default true,
  payments      boolean not null default true,
  verification  boolean not null default true,
  system        boolean not null default true,
  last_seen_at  timestamptz
);

comment on table private.admin_alert_settings is
  'Which alerts each admin wants, and what they have seen. The alerts themselves are audit events.';

alter table private.admin_alert_settings enable row level security;
revoke all on private.admin_alert_settings from public, anon, authenticated, service_role;

-- 2. Who is an admin right now ----------------------------------------------------------

create or replace function private.role_has_permission(p_role text, p_permission text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(case p_permission
    when 'workers'   then p_role in ('super_admin', 'admin')
    when 'customers' then p_role in ('super_admin', 'admin')
    when 'finance'   then p_role in ('super_admin', 'finance_admin')
    when 'roles'     then p_role = 'super_admin'
    when 'settings'  then p_role = 'super_admin'
  end, false);
$$;

-- Clerk's session token holds fva: [minutes since the first factor, minutes
-- since the second]. The second is -1 when no second factor was ever used.
-- Anything unexpected counts as "not used".
create function private.second_factor_used()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when jsonb_typeof((select auth.jwt()) -> 'fva' -> 1) = 'number'
      then ((select auth.jwt()) -> 'fva' ->> 1)::numeric >= 0
    else false
  end;
$$;

-- The caller's admin role and why it does not work right now, if so. The one
-- place that decides; no row for anyone who is not an admin.
create function private.my_admin_state()
returns table (role text, full_name text, blocked text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.role, p.full_name,
    case
      when p.disabled_at is not null then 'turned_off'
      when (select s.require_admin_2fa from private.platform_settings s)
           and not (select private.second_factor_used()) then 'needs_two_factor'
    end
  from public.profiles p
  where p.id = (select public.current_user_id())
    and p.deleted_at is null
    and p.role in ('super_admin', 'admin', 'finance_admin');
$$;

create or replace function public.has_admin_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.my_admin_state() a
    where a.blocked is null and private.role_has_permission(a.role, p_permission)
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.my_admin_state() a where a.blocked is null);
$$;

-- As in 0014, plus blocked: null, 'turned_off' or 'needs_two_factor'. A
-- blocked admin has no permissions.
drop function public.get_my_admin_access();
create function public.get_my_admin_access()
returns table (role text, full_name text, permissions text[], blocked text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.role, a.full_name,
    array(
      select v from unnest(array['workers', 'customers', 'finance', 'roles', 'settings']) v
      where a.blocked is null and private.role_has_permission(a.role, v)
    ),
    a.blocked
  from private.my_admin_state() a;
$$;

create function private.require_permission(p_permission text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission(p_permission) then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
end;
$$;

-- 3. Reading and saving settings -----------------------------------------------------------

-- What every visitor may see. Nothing else about the settings is public.
create function public.get_public_settings()
returns table (
  name text, description text, support_email text, support_phone text,
  logo_key text, logo_dark_key text, favicon_key text,
  maintenance_on boolean, maintenance_message text
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.name, s.description, s.support_email, s.support_phone,
    s.logo_key, s.logo_dark_key, s.favicon_key,
    s.maintenance_on, case when s.maintenance_on then s.maintenance_message else '' end
  from private.platform_settings s;
$$;

create function public.admin_get_settings()
returns table (
  name text, description text, support_email text, support_phone text,
  logo_key text, logo_dark_key text, favicon_key text,
  maintenance_on boolean, maintenance_message text, require_admin_2fa boolean,
  general_version integer, updated_at timestamptz, updated_by_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('settings');
  return query
  select s.name, s.description, s.support_email, s.support_phone,
    s.logo_key, s.logo_dark_key, s.favicon_key,
    s.maintenance_on, s.maintenance_message, s.require_admin_2fa,
    s.general_version, s.updated_at, p.full_name
  from private.platform_settings s
  left join public.profiles p on p.id = s.updated_by;
end;
$$;

-- Returns the new version.
create function public.admin_save_general(
  p_name text, p_description text, p_support_email text, p_support_phone text, p_version integer
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_version integer;
begin
  perform private.require_permission('settings');
  update private.platform_settings s set
    name            = btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')),
    description     = btrim(regexp_replace(coalesce(p_description, ''), '\s+', ' ', 'g')),
    support_email   = nullif(lower(btrim(p_support_email)), ''),
    support_phone   = nullif(btrim(p_support_phone), ''),
    general_version = s.general_version + 1,
    updated_by      = (select public.current_user_id())
  where s.general_version = p_version
  returning s.general_version into v_version;
  if not found then
    raise exception 'These settings changed since you opened them.' using errcode = 'DW021';
  end if;
  return v_version;
end;
$$;

create function public.admin_set_maintenance(p_on boolean, p_message text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('settings');
  if p_on is null then
    raise exception 'Choose on or off.' using errcode = '22023';
  end if;
  update private.platform_settings s set
    maintenance_on      = p_on,
    maintenance_message = btrim(regexp_replace(coalesce(p_message, ''), '\s+', ' ', 'g')),
    updated_by          = (select public.current_user_id())
  where s.id;
end;
$$;

-- p_key null brings the built-in image back. The trigger below deletes the old file.
create function public.admin_set_brand_image(p_slot text, p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('settings');
  if p_slot is null or p_slot not in ('logo', 'logo_dark', 'favicon') then
    raise exception 'Unknown image.' using errcode = '22023';
  end if;
  update private.platform_settings s set
    logo_key      = case when p_slot = 'logo' then p_key else s.logo_key end,
    logo_dark_key = case when p_slot = 'logo_dark' then p_key else s.logo_dark_key end,
    favicon_key   = case when p_slot = 'favicon' then p_key else s.favicon_key end,
    updated_by    = (select public.current_user_id())
  where s.id;
end;
$$;

create function private.platform_settings_after_update()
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
      p_details => jsonb_build_object('changed', to_jsonb(v_changed)));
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

create trigger platform_settings_after_update
  after update on private.platform_settings
  for each row execute function private.platform_settings_after_update();

-- 4. Prices ------------------------------------------------------------------------------------

create function public.admin_get_price_rules()
returns table (default_santim integer, min_santim integer, max_santim integer, version integer, outside_count bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('workers');
  return query
  select s.default_price_santim, s.min_price_santim, s.max_price_santim, s.price_version,
    (select count(*) from public.workers w
      where w.unlock_price_santim not between s.min_price_santim and s.max_price_santim)
  from private.platform_settings s;
end;
$$;

create function public.admin_save_price_rules(p_default integer, p_min integer, p_max integer, p_version integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_version integer;
begin
  perform private.require_permission('settings');
  update private.platform_settings s set
    default_price_santim = p_default,
    min_price_santim     = p_min,
    max_price_santim     = p_max,
    price_version        = s.price_version + 1,
    updated_by           = (select public.current_user_id())
  where s.price_version = p_version
  returning s.price_version into v_version;
  if not found then
    raise exception 'These settings changed since you opened them.' using errcode = 'DW021';
  end if;
  return v_version;
end;
$$;

-- Every way to price a worker passes here: the form, the bulk action and the
-- app. A price already outside the limits stays until someone changes it.
create function private.workers_check_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_min integer;
  v_max integer;
begin
  if tg_op = 'UPDATE' and new.unlock_price_santim is not distinct from old.unlock_price_santim then
    return new;
  end if;
  select s.min_price_santim, s.max_price_santim into v_min, v_max from private.platform_settings s;
  if new.unlock_price_santim not between v_min and v_max then
    raise exception 'The price is outside the limits.' using errcode = 'DW022', detail = v_min || ',' || v_max;
  end if;
  return new;
end;
$$;

create trigger workers_check_price
  before insert or update of unlock_price_santim on public.workers
  for each row execute function private.workers_check_price();

create index audit_events_price_idx on private.audit_events (occurred_at desc, id desc)
  where details ? 'price_santim' or kind = 'price_rules_changed';

-- Worker price changes and limit changes, newest first.
create function public.admin_list_price_history(p_limit integer default 20, p_offset integer default 0)
returns table (
  id bigint, occurred_at timestamptz, kind text, actor_id text, actor_name text,
  worker_id uuid, worker_name text, details jsonb, total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_total bigint;
begin
  perform private.require_permission('settings');
  select count(*) into v_total from (
    select 1 from private.audit_events e
    where e.details ? 'price_santim' or e.kind = 'price_rules_changed'
    limit 10000
  ) capped;
  return query
  select e.id, e.occurred_at,
    case when e.kind = 'price_rules_changed' then e.kind else 'worker_price_changed' end,
    e.actor_id, a.full_name, e.worker_id, w.display_name, e.details, v_total
  from (
    select * from private.audit_events x
    where x.details ? 'price_santim' or x.kind = 'price_rules_changed'
    order by x.occurred_at desc, x.id desc
    limit least(greatest(coalesce(p_limit, 20), 1), 100)
    offset least(greatest(coalesce(p_offset, 0), 0), 10000)
  ) e
  left join public.profiles a on a.id = e.actor_id
  left join public.workers w on w.id = e.worker_id
  order by e.occurred_at desc, e.id desc;
end;
$$;

-- 5. Admins ---------------------------------------------------------------------------------------

-- One role change at a time, and the caller is checked again after waiting: two
-- Super Admins removing each other at the same moment cannot both succeed.
-- With "never yourself" below, at least one active Super Admin always remains.
create function private.lock_admins()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('roles');
  perform pg_advisory_xact_lock(hashtextextended('admin_roles', 0));
  perform private.require_permission('roles');
end;
$$;

-- Locks an admin's row. Refuses yourself unless p_self is true.
create function private.lock_admin(p_id text, p_self boolean default false)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
begin
  perform private.lock_admins();
  select p.role into v_role from public.profiles p
  where p.id = p_id and p.role <> 'customer' and p.deleted_at is null
  for update;
  if not found then
    raise exception 'Admin not found.' using errcode = 'P0002';
  end if;
  if not p_self and p_id = (select public.current_user_id()) then
    raise exception 'You cannot change your own access.' using errcode = 'DW024';
  end if;
  return v_role;
end;
$$;

create function private.check_admin_role(p_role text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_role is null or p_role not in ('super_admin', 'admin', 'finance_admin') then
    raise exception 'Unknown role.' using errcode = '22023';
  end if;
end;
$$;

create function public.admin_list_admins()
returns table (
  id text, full_name text, email text, role text, is_active boolean,
  turned_off_at timestamptz, created_at timestamptz, is_me boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('roles');
  return query
  select p.id, p.full_name, p.email, p.role, p.disabled_at is null, p.disabled_at, p.created_at,
    p.id = (select public.current_user_id())
  from public.profiles p
  where p.role in ('super_admin', 'admin', 'finance_admin') and p.deleted_at is null
  order by array_position(array['super_admin', 'admin', 'finance_admin'], p.role), p.created_at, p.id
  limit 200;
end;
$$;

create function public.admin_role_permissions()
returns table (role text, permissions text[])
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('roles');
  return query
  select r, array(
    select v from unnest(array['workers', 'customers', 'finance', 'roles', 'settings']) v
    where private.role_has_permission(r, v))
  from unnest(array['super_admin', 'admin', 'finance_admin']) r;
end;
$$;

-- The person must have signed up. Returns their id.
create function public.admin_grant_role(p_email text, p_role text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids text[];
  v_person public.profiles%rowtype;
begin
  perform private.lock_admins();
  perform private.check_admin_role(p_role);
  select array_agg(p.id) into v_ids from public.profiles p
  where p.email = lower(btrim(p_email)) and p.deleted_at is null;
  -- Two accounts with one email should not exist. Never guess between them.
  if cardinality(v_ids) is distinct from 1 then
    raise exception 'No single account has this email.' using errcode = 'P0002';
  end if;
  select * into v_person from public.profiles p where p.id = v_ids[1] for update;
  if v_person.role <> 'customer' then
    raise exception 'This person is already an admin.' using errcode = 'DW023';
  end if;
  if v_person.disabled_at is not null then
    raise exception 'This account is suspended.' using errcode = 'DW027';
  end if;
  update public.profiles p set role = p_role where p.id = v_person.id;
  return v_person.id;
end;
$$;

-- You may correct your own name, never your own role.
create function public.admin_update_admin(p_id text, p_name text, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_old text;
begin
  v_old := private.lock_admin(p_id, true);
  perform private.check_admin_role(p_role);
  if p_role <> v_old and p_id = (select public.current_user_id()) then
    raise exception 'You cannot change your own access.' using errcode = 'DW024';
  end if;
  if char_length(v_name) not between 1 and 80 then
    raise exception 'The name must have 1 to 80 characters.' using errcode = '22023';
  end if;
  update public.profiles p set full_name = v_name, role = p_role where p.id = p_id;
end;
$$;

-- They become a customer again. Contacts they bought stay theirs. An admin who
-- was turned off stays suspended, as a customer.
create function public.admin_remove_admin(p_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.lock_admin(p_id);
  update public.profiles p set role = 'customer' where p.id = p_id;
  delete from private.admin_alert_settings a where a.admin_id = p_id;
end;
$$;

create function public.admin_set_admin_active(p_id text, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.lock_admin(p_id);
  if p_active is null then
    raise exception 'Choose on or off.' using errcode = '22023';
  end if;
  update public.profiles p set
    disabled_at     = case when not p_active then coalesce(p.disabled_at, now()) end,
    disabled_by     = case when not p_active then coalesce(p.disabled_by, (select public.current_user_id())) end,
    disabled_reason = null
  where p.id = p_id;
end;
$$;

-- Clerk ends the sessions; this checks who asks and records it.
create function public.admin_record_sign_out(p_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.lock_admin(p_id, true);
  perform private.log_event('role', 'admin_signed_out', p_profile_id => p_id);
end;
$$;

-- Only from a session that used two-factor, so nobody locks everyone out. The
-- project owner can always turn it off with SQL:
--   update private.platform_settings set require_admin_2fa = false where id;
create function public.admin_set_require_2fa(p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('roles');
  if p_on is null then
    raise exception 'Choose on or off.' using errcode = '22023';
  end if;
  if p_on and not private.second_factor_used() then
    raise exception 'Sign in with two-factor first.' using errcode = 'DW025';
  end if;
  update private.platform_settings s set
    require_admin_2fa = p_on, updated_by = (select public.current_user_id())
  where s.id;
end;
$$;

-- The 0017 version, plus: turning an admin off or on, and an admin's new name, are role
-- events. Those of a customer stay as they were.
create or replace function private.audit_profiles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_changed text[];
begin
  if tg_op = 'INSERT' then
    -- A row created already deleted is the webhook's tombstone, not a customer.
    if new.role <> 'customer' then
      perform private.log_event('role', 'role_changed', p_profile_id => new.id,
        p_details => jsonb_build_object('old_role', null, 'role', new.role));
    elsif new.deleted_at is null then
      perform private.log_event('customer', 'customer_registered', p_profile_id => new.id);
    end if;
    return null;
  end if;

  if new.role is distinct from old.role then
    perform private.log_event('role', 'role_changed', p_profile_id => new.id,
      p_details => jsonb_build_object('old_role', old.role, 'role', new.role));
  end if;
  if new.deleted_at is not null and old.deleted_at is null then
    perform private.log_event('customer', 'customer_deleted', p_profile_id => new.id);
  end if;
  if new.disabled_at is not null and old.disabled_at is null then
    perform private.log_event(case when new.role = 'customer' then 'customer' else 'role' end,
      case when new.role = 'customer' then 'customer_disabled' else 'admin_turned_off' end, p_profile_id => new.id);
  elsif new.disabled_at is null and old.disabled_at is not null then
    perform private.log_event(case when new.role = 'customer' then 'customer' else 'role' end,
      case when new.role = 'customer' then 'customer_enabled' else 'admin_turned_on' end, p_profile_id => new.id);
  end if;

  v_changed := array_remove(array[
    case when new.full_name is distinct from old.full_name then 'name' end,
    case when new.phone_e164 is distinct from old.phone_e164 then 'phone' end
  ], null);
  if cardinality(v_changed) > 0 and (select public.current_user_id()) is not null then
    perform private.log_event(case when new.role = 'customer' then 'customer' else 'role' end,
      case when new.role = 'customer' then 'customer_details_changed' else 'admin_details_changed' end, p_profile_id => new.id,
      p_details => jsonb_build_object('changed', to_jsonb(v_changed)));
  end if;
  return null;
end;
$$;

-- 6. Categories and subcategories ---------------------------------------------------------------------

-- The key holds the category's own id, so one category cannot use another's file.
alter table public.categories add column icon_key text
  constraint categories_icon_key_format check (
    icon_key ~ '^categories/[0-9a-f-]{36}/[0-9a-f]{32}\.(webp|jpg|png)$'
    and split_part(icon_key, '/', 2) = id::text
  );
comment on column public.categories.icon_key is 'R2 object key in the public bucket. Null: the built-in icon.';

create table public.subcategories (
  id           uuid primary key default gen_random_uuid(),
  category_id  uuid not null references public.categories (id) on delete cascade,
  name         text not null check (name = btrim(name) and char_length(name) between 1 and 60),
  sort_order   integer not null default 0,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- For the foreign key on workers.
  constraint subcategories_id_category_key unique (id, category_id)
);
comment on table public.subcategories is 'One level under a category. For admins only: the public site does not use it yet.';

create unique index subcategories_category_name_key on public.subcategories (category_id, lower(name));
create index subcategories_category_order_idx on public.subcategories (category_id, sort_order);

create trigger subcategories_set_updated_at
  before update on public.subcategories
  for each row execute function public.set_updated_at();

alter table public.subcategories enable row level security;
revoke all on public.subcategories from anon, authenticated;
grant select, delete on public.subcategories to authenticated;
grant insert (category_id, name, sort_order, is_active) on public.subcategories to authenticated;
grant update (name, sort_order, is_active) on public.subcategories to authenticated;

create policy "subcategories: worker admins read"
  on public.subcategories for select to authenticated
  using ((select public.has_admin_permission('workers')));
create policy "subcategories: worker admins insert"
  on public.subcategories for insert to authenticated
  with check ((select public.has_admin_permission('workers')));
create policy "subcategories: worker admins update"
  on public.subcategories for update to authenticated
  using ((select public.has_admin_permission('workers')))
  with check ((select public.has_admin_permission('workers')));
create policy "subcategories: worker admins delete"
  on public.subcategories for delete to authenticated
  using ((select public.has_admin_permission('workers')));

-- Both columns, so it always belongs to the worker's category. Deleting one
-- that workers use fails (23503).
alter table public.workers
  add column subcategory_id uuid,
  add constraint workers_subcategory_fkey
    foreign key (subcategory_id, category_id) references public.subcategories (id, category_id);
create index workers_subcategory_idx on public.workers (subcategory_id, category_id) where subcategory_id is not null;
comment on column public.workers.subcategory_id is 'Admin only, read through admin_get_worker.';

create function private.audit_subcategories()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.subcategories%rowtype;
  v_category text;
  v_changed text[] := '{}';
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
  elsif tg_op = 'DELETE' and v_category is null then
    -- Deleted with its category, which has its own event.
    return null;
  end if;
  perform private.log_event('category',
    case tg_op when 'INSERT' then 'subcategory_created' when 'DELETE' then 'subcategory_deleted' else 'subcategory_updated' end,
    p_category_id => v_row.category_id,
    p_details => jsonb_build_object('category', v_category, 'subcategory', v_row.name, 'changed', to_jsonb(v_changed)));
  return null;
end;
$$;
create trigger subcategories_audit
  after insert or update or delete on public.subcategories
  for each row execute function private.audit_subcategories();

create function private.categories_icon_after_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.icon_key is not null and (tg_op = 'DELETE' or new.icon_key is distinct from old.icon_key) then
    perform private.enqueue_r2_delete(old.icon_key);
  end if;
  return null;
end;
$$;
create trigger categories_icon_after_change
  after update or delete on public.categories
  for each row execute function private.categories_icon_after_change();

-- The 0014 version, plus the icon.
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
      p_details => jsonb_build_object('category', new.name, 'changed', to_jsonb(v_changed)));
  end if;
  return null;
end;
$$;

-- The whole order at once. The list must name every category exactly once, so a
-- page opened before a category was added cannot save a half order.
create function public.admin_reorder_categories(p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('workers');
  perform 1 from public.categories c order by c.id for update;
  if cardinality(p_ids) is distinct from (select count(*)::integer from public.categories)
     or (select count(distinct x) from unnest(p_ids) x join public.categories c on c.id = x) <> cardinality(p_ids) then
    raise exception 'The list of categories changed.' using errcode = 'DW021';
  end if;
  update public.categories c set sort_order = o.n * 10
  from unnest(p_ids) with ordinality o(id, n)
  where c.id = o.id and c.sort_order <> o.n * 10;
end;
$$;

create function public.admin_reorder_subcategories(p_category_id uuid, p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('workers');
  perform 1 from public.subcategories s where s.category_id = p_category_id order by s.id for update;
  if cardinality(p_ids) is distinct from (select count(*)::integer from public.subcategories s where s.category_id = p_category_id)
     or (select count(distinct x) from unnest(p_ids) x
           join public.subcategories s on s.id = x and s.category_id = p_category_id) <> cardinality(p_ids) then
    raise exception 'The list of subcategories changed.' using errcode = 'DW021';
  end if;
  update public.subcategories s set sort_order = o.n * 10
  from unnest(p_ids) with ordinality o(id, n)
  where s.id = o.id and s.sort_order <> o.n * 10;
end;
$$;

-- How many workers use each category and subcategory, for the Categories page.
create function public.admin_category_usage()
returns table (category_id uuid, subcategory_id uuid, workers bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('workers');
  return query
  select w.category_id, w.subcategory_id, count(*) from public.workers w
  group by w.category_id, w.subcategory_id;
end;
$$;

-- 7. The worker form ------------------------------------------------------------------------------------

-- The 0016 version, plus the subcategory. Not sending one clears it.
drop function public.admin_save_worker(uuid, text, text, text, text, text, integer, text, text[], text[],
  text, integer, boolean, boolean, text, text, text, text, text, text[], text, text, text);
create function public.admin_save_worker(
  p_id                  uuid,
  p_display_name        text,
  p_profession          text,
  p_category_slug       text,
  p_location            text,
  p_location_slug       text,
  p_years_experience    integer,
  p_bio                 text,
  p_skills              text[],
  p_languages           text[],
  p_availability        text,
  p_unlock_price_santim integer,
  p_consent             boolean,
  p_is_listed           boolean,
  p_phone_e164          text,
  p_full_name           text default null,
  p_email               text default null,
  p_area                text default null,
  p_decision            text default null,
  p_checks              text[] default '{}',
  p_note                text default null,
  p_specialization      text default null,
  p_neighborhood        text default null,
  p_subcategory_id      uuid default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_category_id uuid;
  v_phone text := nullif(btrim(p_phone_e164), '');
  v_full_name text := nullif(btrim(p_full_name), '');
  v_email text := nullif(btrim(p_email), '');
  v_area text := nullif(btrim(p_area), '');
  v_specialization text := nullif(btrim(p_specialization), '');
  v_neighborhood text := nullif(btrim(p_neighborhood), '');
  v_listed boolean := coalesce(p_is_listed, false);
  v_old_area text;
begin
  if not public.has_admin_permission('workers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  select c.id into v_category_id from public.categories c where c.slug = p_category_slug;
  if v_category_id is null then
    raise exception 'Category not found.' using errcode = 'P0002';
  end if;

  if p_subcategory_id is not null and not exists (
    select 1 from public.subcategories s where s.id = p_subcategory_id and s.category_id = v_category_id
  ) then
    raise exception 'The subcategory belongs to another category.' using errcode = 'DW028';
  end if;

  if v_listed and not coalesce(p_consent, false) then
    raise exception 'A worker can be listed only with recorded consent.' using errcode = 'DW002';
  end if;

  if v_phone is not null and v_phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Phone number must be in E.164 format.' using errcode = 'DW003';
  end if;

  if p_decision is not null and (p_id is not null or p_decision not in ('pending', 'verified', 'rejected')) then
    raise exception 'The status cannot be set here.' using errcode = '22023';
  end if;

  if char_length(v_specialization) > 60 then
    raise exception 'Specialization is at most 60 characters.' using errcode = '22001';
  end if;
  if char_length(v_neighborhood) > 80 then
    raise exception 'Neighborhood is at most 80 characters.' using errcode = '22001';
  end if;

  if p_location_slug = 'addis-ababa' and v_area is not null
     and not (v_area = any (private.addis_sub_cities())) then
    -- A value saved before the list stays while nobody changes it.
    if p_id is not null then
      select w.area into v_old_area from public.workers w where w.id = p_id;
    end if;
    if v_old_area is distinct from v_area then
      raise exception 'Pick one of the Addis Ababa sub-cities.' using errcode = 'DW014';
    end if;
  end if;

  if v_id is null then
    insert into public.workers (
      display_name, profession, specialization, category_id, subcategory_id, location, location_slug, area,
      neighborhood, years_experience, bio, skills, languages, availability,
      verification_status, unlock_price_santim, consent_recorded_at, is_listed
    )
    values (
      btrim(p_display_name), btrim(p_profession), v_specialization, v_category_id, p_subcategory_id,
      btrim(p_location), p_location_slug, v_area, v_neighborhood, p_years_experience,
      coalesce(btrim(p_bio), ''), coalesce(p_skills, '{}'), coalesce(p_languages, '{}'),
      p_availability, 'pending', p_unlock_price_santim,
      case when p_consent then now() end, v_listed
    )
    returning workers.id into v_id;
  else
    update public.workers w set
      display_name        = btrim(p_display_name),
      profession          = btrim(p_profession),
      specialization      = v_specialization,
      category_id         = v_category_id,
      subcategory_id      = p_subcategory_id,
      location            = btrim(p_location),
      location_slug       = p_location_slug,
      area                = v_area,
      neighborhood        = v_neighborhood,
      years_experience    = p_years_experience,
      bio                 = coalesce(btrim(p_bio), ''),
      skills              = coalesce(p_skills, '{}'),
      languages           = coalesce(p_languages, '{}'),
      availability        = p_availability,
      unlock_price_santim = p_unlock_price_santim,
      -- Keep the original consent time while consent stays on.
      consent_recorded_at = case when p_consent then coalesce(w.consent_recorded_at, now()) end,
      is_listed           = v_listed
    where w.id = v_id;

    if not found then
      raise exception 'Worker not found.' using errcode = 'P0002';
    end if;
  end if;

  if v_phone is null then
    delete from public.worker_contacts wc where wc.worker_id = v_id;
  else
    insert into public.worker_contacts (worker_id, phone_e164)
    values (v_id, v_phone)
    on conflict (worker_id) do update set phone_e164 = excluded.phone_e164;
  end if;

  if v_full_name is null and v_email is null then
    delete from public.worker_private_details d where d.worker_id = v_id;
  else
    insert into public.worker_private_details (worker_id, full_name, email)
    values (v_id, v_full_name, v_email)
    on conflict (worker_id) do update set full_name = excluded.full_name, email = excluded.email;
  end if;

  -- After the phone number is stored. Failing here undoes everything above.
  if v_listed then
    perform private.require_publishable(v_id);
  end if;

  if p_decision in ('verified', 'rejected') then
    perform private.change_worker_status(v_id, p_decision, p_checks, p_note);
  end if;

  return v_id;
end;
$$;

-- The 0016 version, plus the subcategory.
drop function public.admin_get_worker(uuid);
create function public.admin_get_worker(p_id uuid)
returns table (
  id uuid, worker_number bigint, display_name text, full_name text, email text,
  profession text, specialization text, category_slug text, category_name text, location text,
  location_slug text, area text, neighborhood text, years_experience integer, bio text,
  skills text[], languages text[], availability text, verification_status text,
  suspended_from text, unlock_price_santim integer, photo_key text, photos jsonb,
  is_listed boolean, first_published_at timestamptz, consent_recorded_at timestamptz,
  phone_e164 text, purchase_count bigint, created_at timestamptz, updated_at timestamptz,
  subcategory_id uuid, subcategory_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('workers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return query
  select
    w.id, w.worker_number, w.display_name, d.full_name, d.email,
    w.profession, w.specialization, c.slug, c.name, w.location,
    w.location_slug, w.area, w.neighborhood, w.years_experience, w.bio,
    w.skills, w.languages, w.availability, w.verification_status,
    w.suspended_from, w.unlock_price_santim, w.photo_key,
    (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'is_main', p.is_main)
              order by p.is_main desc, p.created_at, p.id), '[]'::jsonb)
       from public.worker_photos p where p.worker_id = w.id),
    w.is_listed, w.first_published_at, w.consent_recorded_at, wc.phone_e164,
    (select count(*) from public.contact_purchases cp where cp.worker_id = w.id),
    w.created_at, w.updated_at, w.subcategory_id, sc.name
  from public.workers w
  join public.categories c on c.id = w.category_id
  left join public.worker_contacts wc on wc.worker_id = w.id
  left join public.worker_private_details d on d.worker_id = w.id
  left join public.subcategories sc on sc.id = w.subcategory_id
  where w.id = p_id;
end;
$$;

-- The 0016 version, plus the subcategory.
create or replace function private.audit_workers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_changed text[];
  v_details jsonb;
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

  perform private.log_event('worker', v_kind, p_worker_id => new.id, p_details => v_details);
  return null;
end;
$$;

-- 8. Maintenance mode --------------------------------------------------------------------------------------
-- 'maintenance' comes after "already bought" and "payment in progress", so
-- neither is ever hidden by it.

create function private.maintenance_on()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select s.maintenance_on from private.platform_settings s;
$$;

-- The 0015 version, plus 'maintenance'.
create or replace function public.get_checkout(p_worker_id uuid)
returns table (
  status text, price_santim integer, open_payment_id uuid, worker_id uuid,
  display_name text, profession text, location text, years_experience integer,
  photo_key text, verification_status text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
  v_status text;
  v_open uuid;
  v_public boolean;
  v_worker public.workers%rowtype;
begin
  if v_user is null then
    raise exception 'Sign in to unlock a contact.' using errcode = '42501';
  end if;

  select w.* into v_worker from public.workers w where w.id = p_worker_id;

  v_public := coalesce(
    v_worker.is_listed
    and v_worker.verification_status = 'verified'
    and exists (select 1 from public.categories c where c.id = v_worker.category_id and c.is_active),
    false
  );

  select pay.id into v_open
  from public.payments pay
  where pay.customer_id = v_user and pay.worker_id = p_worker_id and pay.status = 'pending';

  if exists (
    select 1 from public.contact_purchases cp
    where cp.customer_id = v_user and cp.worker_id = p_worker_id and cp.revoked_at is null
  ) then
    v_status := 'already_unlocked';
    v_open := null;
  elsif v_open is not null then
    v_status := 'payment_in_progress';
  elsif not v_public then
    return query select 'not_available'::text, null::integer, null::uuid, null::uuid,
      null::text, null::text, null::text, null::integer, null::text, null::text;
    return;
  elsif exists (
    select 1 from public.profiles p where p.id = v_user and p.disabled_at is not null
  ) then
    v_status := 'account_disabled';
  elsif private.maintenance_on() then
    v_status := 'maintenance';
  elsif not exists (select 1 from public.payment_providers pp where pp.is_enabled) then
    v_status := 'payments_unavailable';
  else
    v_status := 'ready';
  end if;

  return query select
    v_status, v_worker.unlock_price_santim, v_open, v_worker.id,
    v_worker.display_name, v_worker.profession, v_worker.location,
    v_worker.years_experience, case when v_public then v_worker.photo_key end,
    v_worker.verification_status;
end;
$$;

-- The 0015 version, plus 'maintenance'.
create or replace function public.create_contact_payment(
  p_worker_id uuid,
  p_provider text,
  p_expected_santim integer
)
returns table (status text, payment_id uuid, price_santim integer)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
  v_price integer;
  v_mode text;
  v_id uuid;
begin
  if v_user is null then
    raise exception 'Sign in to unlock a contact.' using errcode = '42501';
  end if;

  perform public.ensure_profile();

  if exists (
    select 1 from public.profiles p where p.id = v_user and p.disabled_at is not null
  ) then
    return query select 'account_disabled'::text, null::uuid, null::integer;
    return;
  end if;

  -- Shared with start_contact_unlock: 20 attempts per account per hour.
  if not private.consume_rate_limit('contact_unlock', 20, interval '1 hour') then
    return query select 'rate_limited'::text, null::uuid, null::integer;
    return;
  end if;

  perform private.lock_contact_payment(v_user, p_worker_id);

  if exists (
    select 1 from public.contact_purchases cp
    where cp.customer_id = v_user and cp.worker_id = p_worker_id and cp.revoked_at is null
  ) then
    return query select 'already_unlocked'::text, null::uuid, null::integer;
    return;
  end if;

  select pay.id, pay.amount_santim into v_id, v_price
  from public.payments pay
  where pay.customer_id = v_user and pay.worker_id = p_worker_id and pay.status = 'pending';
  if found then
    return query select 'payment_in_progress'::text, v_id, v_price;
    return;
  end if;

  if private.maintenance_on() then
    return query select 'maintenance'::text, null::uuid, null::integer;
    return;
  end if;

  select pp.mode into v_mode
  from public.payment_providers pp
  where pp.code = p_provider and pp.is_enabled;
  if not found then
    return query select 'payments_unavailable'::text, null::uuid, null::integer;
    return;
  end if;

  select w.unlock_price_santim into v_price
  from public.workers w
  join public.categories c on c.id = w.category_id
  where w.id = p_worker_id
    and w.is_listed
    and w.verification_status = 'verified'
    and c.is_active;
  if not found then
    return query select 'not_available'::text, null::uuid, null::integer;
    return;
  end if;

  if p_expected_santim is distinct from v_price then
    return query select 'price_changed'::text, null::uuid, v_price;
    return;
  end if;

  insert into public.payments (customer_id, worker_id, amount_santim, provider, provider_reference, mode)
  values (
    v_user, p_worker_id, v_price, p_provider,
    'DW-' || upper(left(replace(gen_random_uuid()::text, '-', ''), 20)), v_mode
  )
  returning id into v_id;

  return query select 'created'::text, v_id, v_price;
end;
$$;

-- The 0015 version, plus 'maintenance'.
create or replace function public.start_contact_unlock(p_worker_id uuid)
returns table (status text, price_santim integer)
language plpgsql
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
  v_price integer;
  v_verification text;
begin
  if v_user is null then
    raise exception 'Sign in to unlock a contact.' using errcode = '42501';
  end if;

  perform public.ensure_profile();

  -- Reads the caller's own row through RLS.
  if exists (
    select 1 from public.profiles p
    where p.id = v_user and p.disabled_at is not null
  ) then
    return query select 'account_disabled'::text, null::integer;
    return;
  end if;

  -- 20 unlock attempts per account per hour.
  if not private.consume_rate_limit('contact_unlock', 20, interval '1 hour') then
    return query select 'rate_limited'::text, null::integer;
    return;
  end if;

  -- Reads through RLS: only public workers are visible to customers. The
  -- status is checked again below because worker admins see every worker.
  select w.unlock_price_santim, w.verification_status
    into v_price, v_verification
  from public.workers w
  where w.id = p_worker_id;

  -- Already bought: access is permanent, even if the profile was later
  -- hidden, unless an admin revoked it with a refund.
  if exists (
    select 1 from public.contact_purchases cp
    where cp.customer_id = v_user
      and cp.worker_id = p_worker_id
      and cp.revoked_at is null
  ) then
    return query select 'already_unlocked'::text, null::integer;
    return;
  end if;

  if v_price is null or v_verification <> 'verified' then
    return query select 'not_available'::text, null::integer;
    return;
  end if;

  if (select private.maintenance_on()) then
    return query select 'maintenance'::text, v_price;
    return;
  end if;

  return query select 'payments_unavailable'::text, v_price;
end;
$$;

-- 9. Payment providers ---------------------------------------------------------------------------------------

alter table public.payment_providers add column ready_at timestamptz;
comment on column public.payment_providers.ready_at is
  'When real test payments passed. Set only with SQL, by the spec that integrates the provider.';

create index payment_events_provider_received_idx on private.payment_events (provider, received_at desc);

create function public.admin_provider_status()
returns table (
  code text, name text, description text, mode text, is_enabled boolean, ready_at timestamptz,
  last_event_at timestamptz, errors_7d bigint, open_payments bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_permission('finance');
  return query
  select pp.code, pp.name, pp.description, pp.mode, pp.is_enabled, pp.ready_at,
    (select max(e.received_at) from private.payment_events e where e.provider = pp.code),
    (select count(*) from private.payment_events e
      where e.provider = pp.code and e.outcome = 'error' and e.received_at >= now() - interval '7 days'),
    (select count(*) from public.payments p where p.provider = pp.code and p.status = 'pending')
  from public.payment_providers pp
  order by pp.sort_order, pp.name;
end;
$$;

-- On: only a tested provider, only in live mode, so test money never buys a
-- real contact. Off: always, and open payments can still finish. The mode
-- changes only while it is off.
create function public.admin_set_payment_provider(p_code text, p_enabled boolean, p_mode text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.payment_providers%rowtype;
begin
  perform private.require_permission('settings');
  if p_enabled is null or p_mode is null or p_mode not in ('test', 'live') then
    raise exception 'Unknown provider setting.' using errcode = '22023';
  end if;
  select * into v_row from public.payment_providers pp where pp.code = p_code for update;
  if not found then
    raise exception 'Provider not found.' using errcode = 'P0002';
  end if;
  if p_mode <> v_row.mode and (v_row.is_enabled or p_enabled) then
    raise exception 'Turn the provider off before changing its mode.' using errcode = 'DW026', detail = 'mode';
  end if;
  if p_enabled and not v_row.is_enabled and v_row.ready_at is null then
    raise exception 'This provider has not passed its test payments.' using errcode = 'DW026', detail = 'not_ready';
  end if;
  if p_enabled and not v_row.is_enabled and p_mode <> 'live' then
    raise exception 'Only live mode can be offered to customers.' using errcode = 'DW026', detail = 'test_mode';
  end if;
  update public.payment_providers pp set is_enabled = p_enabled, mode = p_mode
  where pp.code = p_code and (pp.is_enabled, pp.mode) is distinct from (p_enabled, p_mode);
end;
$$;

-- 10. Audit areas, and alerts read from the audit log ---------------------------------------------------------------

alter table private.audit_events drop constraint audit_events_area_check;
alter table private.audit_events add constraint audit_events_area_check
  check (area in ('worker', 'category', 'customer', 'purchase', 'finance', 'role', 'settings', 'system'));

-- The 0014 version, plus the areas 'settings' and 'system'.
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
    where e.area = any (v_areas)
      and (v_from is null or e.occurred_at >= v_from)
      and (v_to is null or e.occurred_at < v_to)
    limit 10000
  ) capped;

  return query
  with page as (
    select e.* from private.audit_events e
    where e.area = any (v_areas)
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

-- Which alert an event is, or null for none.
create function private.alert_group(p_kind text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_kind = 'contact_purchased' then 'purchases'
    when p_kind in ('payment_needs_review', 'payment_failed', 'refund_recorded', 'payment_provider_changed') then 'payments'
    when p_kind in ('worker_verified', 'worker_rejected', 'worker_suspended', 'worker_restored') then 'verification'
    when p_kind in ('job_failed', 'maintenance_on', 'maintenance_off') then 'system'
  end;
$$;

create index audit_events_alerts_idx on private.audit_events (occurred_at desc, id desc)
  where private.alert_group(kind) is not null;

-- The groups the caller wants and may see.
create function private.my_alert_groups()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select array_remove(array[
    case when coalesce(a.purchases, true)
      and (public.has_admin_permission('customers') or public.has_admin_permission('finance')) then 'purchases' end,
    case when coalesce(a.payments, true) and public.has_admin_permission('finance') then 'payments' end,
    case when coalesce(a.verification, true) and public.has_admin_permission('workers') then 'verification' end,
    case when coalesce(a.system, true) and public.has_admin_permission('settings') then 'system' end
  ], null)
  from (select 1) one
  left join private.admin_alert_settings a on a.admin_id = (select public.current_user_id());
$$;

-- The caller's alerts of the last 30 days, without their own actions. unread
-- (at most 100) is the same on every row; no rows means none.
create function public.admin_list_alerts(p_limit integer default 10)
returns table (
  id bigint, occurred_at timestamptz, area text, kind text,
  actor_id text, actor_name text, actor_role text,
  worker_id uuid, worker_name text, worker_profession text, worker_photo_key text,
  profile_id text, profile_name text, payment_id uuid,
  amount_santim integer, details jsonb, total_count bigint, is_new boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me text := (select public.current_user_id());
  v_groups text[];
  v_finance boolean;
  v_seen timestamptz;
  v_unread bigint;
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  v_groups := private.my_alert_groups();
  v_finance := public.has_admin_permission('finance');
  v_seen := greatest(
    coalesce((select a.last_seen_at from private.admin_alert_settings a where a.admin_id = v_me), now() - interval '7 days'),
    now() - interval '30 days');

  select count(*) into v_unread from (
    select 1 from private.audit_events e
    where private.alert_group(e.kind) is not null and private.alert_group(e.kind) = any (v_groups)
      and e.occurred_at > v_seen and e.actor_id is distinct from v_me
    limit 100
  ) capped;

  return query
  select e.id, e.occurred_at, e.area, e.kind, e.actor_id, a.full_name, e.actor_role,
    w.id, w.display_name, w.profession, w.photo_key, e.profile_id, s.full_name,
    case when v_finance then e.payment_id end,
    case when v_finance then e.amount_santim end,
    e.details, v_unread, e.occurred_at > v_seen
  from (
    select * from private.audit_events x
    where private.alert_group(x.kind) is not null and private.alert_group(x.kind) = any (v_groups)
      and x.occurred_at > now() - interval '30 days' and x.actor_id is distinct from v_me
    order by x.occurred_at desc, x.id desc
    limit least(greatest(coalesce(p_limit, 10), 1), 50)
  ) e
  left join public.profiles a on a.id = e.actor_id
  left join public.workers w on w.id = e.worker_id
  left join public.profiles s on s.id = e.profile_id
  order by e.occurred_at desc, e.id desc;
end;
$$;

-- p_upto is the newest alert that was shown, so one that arrived since stays new.
create function public.admin_mark_alerts_seen(p_upto timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  insert into private.admin_alert_settings as a (admin_id, last_seen_at)
  values ((select public.current_user_id()), least(coalesce(p_upto, now()), now()))
  on conflict (admin_id) do update
    set last_seen_at = greatest(coalesce(a.last_seen_at, excluded.last_seen_at), excluded.last_seen_at);
end;
$$;

create function public.admin_get_alert_settings()
returns table (purchases boolean, payments boolean, verification boolean, system boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  return query
  select coalesce(a.purchases, true), coalesce(a.payments, true), coalesce(a.verification, true), coalesce(a.system, true)
  from (select 1) one
  left join private.admin_alert_settings a on a.admin_id = (select public.current_user_id());
end;
$$;

create function public.admin_save_alert_settings(p_purchases boolean, p_payments boolean, p_verification boolean, p_system boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  if p_purchases is null or p_payments is null or p_verification is null or p_system is null then
    raise exception 'Choose on or off.' using errcode = '22023';
  end if;
  insert into private.admin_alert_settings (admin_id, purchases, payments, verification, system)
  values ((select public.current_user_id()), p_purchases, p_payments, p_verification, p_system)
  on conflict (admin_id) do update set
    purchases = excluded.purchases, payments = excluded.payments,
    verification = excluded.verification, system = excluded.system;
end;
$$;

-- 11. System ------------------------------------------------------------------------------------------------------------

create function private.audit_outbox_jobs()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.log_event('system', 'job_failed', p_details => jsonb_build_object('job', new.kind));
  return null;
end;
$$;
create trigger outbox_jobs_audit
  after update of status on private.outbox_jobs
  for each row when (new.status = 'failed' and old.status <> 'failed')
  execute function private.audit_outbox_jobs();

-- schedules is null when Supabase Cron cannot be read, so the page can say so.
create function public.admin_system_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_schedules jsonb;
begin
  perform private.require_permission('settings');
  begin
    select coalesce(jsonb_agg(jsonb_build_object(
        'name', j.jobname, 'active', j.active, 'last_run_at', d.start_time, 'last_status', d.status
      ) order by j.jobname), '[]'::jsonb)
      into v_schedules
    from cron.job j
    left join lateral (
      select r.start_time, r.status from cron.job_run_details r
      where r.jobid = j.jobid order by r.runid desc limit 1
    ) d on true;
  exception when undefined_table or invalid_schema_name or insufficient_privilege then
    v_schedules := null;
  end;
  return jsonb_build_object(
    'checked_at', now(),
    'database', jsonb_build_object(
      'size_bytes', pg_database_size(current_database()),
      'version', split_part(current_setting('server_version'), ' ', 1)),
    'jobs', (
      select jsonb_build_object(
        'pending', count(*) filter (where o.status = 'pending'),
        'running', count(*) filter (where o.status = 'running'),
        'failed', count(*) filter (where o.status = 'failed'),
        'oldest_due_at', min(o.next_attempt_at) filter (where o.status = 'pending' and o.next_attempt_at <= now()))
      from private.outbox_jobs o where o.status <> 'done'),
    'schedules', v_schedules);
end;
$$;

create function public.admin_retry_job(p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text;
begin
  perform private.require_permission('settings');
  update private.outbox_jobs o set status = 'pending', attempts = 0, next_attempt_at = now(), last_error = null
  where o.id = p_id and o.status = 'failed'
  returning o.kind into v_kind;
  if not found then
    raise exception 'Failed job not found.' using errcode = 'P0002';
  end if;
  perform private.log_event('system', 'job_retried', p_details => jsonb_build_object('job', v_kind));
end;
$$;

-- 12. Who may call what ---------------------------------------------------------------------------------------------------

do $$
declare
  v_fn regprocedure;
begin
  for v_fn in
    select p.oid::regprocedure from pg_catalog.pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'get_my_admin_access', 'admin_get_settings', 'admin_save_general', 'admin_set_maintenance', 'admin_set_brand_image',
      'admin_get_price_rules', 'admin_save_price_rules', 'admin_list_price_history',
      'admin_list_admins', 'admin_role_permissions', 'admin_grant_role', 'admin_update_admin', 'admin_remove_admin',
      'admin_set_admin_active', 'admin_record_sign_out', 'admin_set_require_2fa',
      'admin_reorder_categories', 'admin_reorder_subcategories', 'admin_category_usage',
      'admin_save_worker', 'admin_get_worker', 'admin_provider_status', 'admin_set_payment_provider',
      'admin_list_alerts', 'admin_mark_alerts_seen', 'admin_get_alert_settings', 'admin_save_alert_settings',
      'admin_system_status', 'admin_retry_job')
  loop
    execute format('revoke execute on function %s from public, anon', v_fn);
    execute format('grant execute on function %s to authenticated', v_fn);
  end loop;

  for v_fn in
    select p.oid::regprocedure from pg_catalog.pg_proc p
    where p.pronamespace = 'private'::regnamespace and p.proname in (
      'second_factor_used', 'my_admin_state', 'require_permission', 'platform_settings_after_update',
      'workers_check_price', 'lock_admins', 'lock_admin', 'check_admin_role', 'audit_subcategories',
      'categories_icon_after_change', 'maintenance_on', 'alert_group', 'my_alert_groups', 'audit_outbox_jobs')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated, service_role', v_fn);
  end loop;
end;
$$;

revoke execute on function public.get_public_settings() from public;
grant execute on function public.get_public_settings() to anon, authenticated;
-- start_contact_unlock runs as the caller and asks this.
grant execute on function private.maintenance_on() to authenticated;
