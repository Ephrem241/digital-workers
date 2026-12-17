-- 0014: admin roles and permissions, the audit log, and the dashboard
-- figures (spec 0010).
--
--   * Three admin roles: super_admin, admin, finance_admin. What each may do
--     is decided in one place, private.role_has_permission(). is_admin() now
--     means "has any admin role" and only opens /admin.
--   * Every existing admin function and policy moves from is_admin() to a
--     permission. Section 2 repeats the latest version of each function with
--     only that check changed, so every check can be found by searching.
--   * Triggers record important changes in private.audit_events, in the same
--     transaction as the change. Events hold ids, never a person's name,
--     email or phone number.
--   * admin_dashboard() replaces admin_stats().
--
-- Roles are given with SQL by the project owner (docs/auth.md).

-- 1. Roles and permissions ----------------------------------------------------

alter table public.profiles drop constraint profiles_role_check;
-- Until now 'admin' meant full access, so existing admins keep it.
update public.profiles set role = 'super_admin' where role = 'admin';
alter table public.profiles add constraint profiles_role_check
  check (role in ('customer', 'super_admin', 'admin', 'finance_admin'));

-- The only place that maps roles to permissions.
--   workers    workers, phone numbers, prices, photos, categories, failed jobs
--   customers  customer accounts
--   finance    payments, refunds, revenue
--   roles      role changes in the audit log
create function private.role_has_permission(p_role text, p_permission text)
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
  end, false);
$$;

revoke execute on function private.role_has_permission(text, text) from public, anon, authenticated;

-- False for customers, signed-out visitors, deleted profiles and unknown
-- permissions.
create function public.has_admin_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select public.current_user_id())
      and p.deleted_at is null
      and private.role_has_permission(p.role, p_permission)
  );
$$;

revoke execute on function public.has_admin_permission(text) from public;
grant execute on function public.has_admin_permission(text) to anon, authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select public.current_user_id())
      and role in ('super_admin', 'admin', 'finance_admin')
      and deleted_at is null
  );
$$;

-- The caller's admin role and permissions, so a client can hide what the role
-- cannot use. No row for anyone who is not an admin.
create function public.get_my_admin_access()
returns table (role text, full_name text, permissions text[])
language sql
stable
security definer
set search_path = ''
as $$
  select p.role, p.full_name,
    array(
      select v from unnest(array['workers', 'customers', 'finance', 'roles']) v
      where private.role_has_permission(p.role, v)
    )
  from public.profiles p
  where p.id = (select public.current_user_id())
    and p.deleted_at is null
    and p.role in ('super_admin', 'admin', 'finance_admin');
$$;

revoke execute on function public.get_my_admin_access() from public, anon;
grant execute on function public.get_my_admin_access() to authenticated;

-- Policies: each table asks for the permission it belongs to.

drop policy "profiles: read own, admins read all" on public.profiles;
create policy "profiles: read own, customer admins read all"
  on public.profiles for select to authenticated
  using (id = (select public.current_user_id()) or (select public.has_admin_permission('customers')));

drop policy "categories: public reads active, admins read all" on public.categories;
drop policy "categories: admins insert" on public.categories;
drop policy "categories: admins update" on public.categories;
drop policy "categories: admins delete" on public.categories;
create policy "categories: public reads active, worker admins read all"
  on public.categories for select to anon, authenticated
  using (is_active or (select public.has_admin_permission('workers')));
create policy "categories: worker admins insert"
  on public.categories for insert to authenticated
  with check ((select public.has_admin_permission('workers')));
create policy "categories: worker admins update"
  on public.categories for update to authenticated
  using ((select public.has_admin_permission('workers')))
  with check ((select public.has_admin_permission('workers')));
create policy "categories: worker admins delete"
  on public.categories for delete to authenticated
  using ((select public.has_admin_permission('workers')));

-- The public part is the same rule as migration 0005.
drop policy "workers: public reads public workers, admins read all" on public.workers;
drop policy "workers: admins insert" on public.workers;
drop policy "workers: admins update" on public.workers;
drop policy "workers: admins delete" on public.workers;
create policy "workers: public reads public workers, worker admins read all"
  on public.workers for select to anon, authenticated
  using (
    (
      is_listed
      and verification_status in ('pending', 'verified')
      and exists (
        select 1 from public.categories c
        where c.id = category_id and c.is_active
      )
    )
    or (select public.has_admin_permission('workers'))
  );
create policy "workers: worker admins insert"
  on public.workers for insert to authenticated
  with check ((select public.has_admin_permission('workers')));
create policy "workers: worker admins update"
  on public.workers for update to authenticated
  using ((select public.has_admin_permission('workers')))
  with check ((select public.has_admin_permission('workers')));
create policy "workers: worker admins delete"
  on public.workers for delete to authenticated
  using ((select public.has_admin_permission('workers')));

drop policy "worker_contacts: buyers and admins read" on public.worker_contacts;
drop policy "worker_contacts: admins insert" on public.worker_contacts;
drop policy "worker_contacts: admins update" on public.worker_contacts;
drop policy "worker_contacts: admins delete" on public.worker_contacts;
create policy "worker_contacts: buyers and worker admins read"
  on public.worker_contacts for select to authenticated
  using ((select public.has_admin_permission('workers')) or public.has_contact_access(worker_id));
create policy "worker_contacts: worker admins insert"
  on public.worker_contacts for insert to authenticated
  with check ((select public.has_admin_permission('workers')));
create policy "worker_contacts: worker admins update"
  on public.worker_contacts for update to authenticated
  using ((select public.has_admin_permission('workers')))
  with check ((select public.has_admin_permission('workers')));
create policy "worker_contacts: worker admins delete"
  on public.worker_contacts for delete to authenticated
  using ((select public.has_admin_permission('workers')));

drop policy "payments: customers read own, admins read all" on public.payments;
create policy "payments: customers read own, finance admins read all"
  on public.payments for select to authenticated
  using (customer_id = (select public.current_user_id()) or (select public.has_admin_permission('finance')));

drop policy "contact_purchases: customers read own, admins read all" on public.contact_purchases;
create policy "contact_purchases: customers read own, finance admins read all"
  on public.contact_purchases for select to authenticated
  using (customer_id = (select public.current_user_id()) or (select public.has_admin_permission('finance')));

drop policy "refunds: admins read" on public.refunds;
create policy "refunds: finance admins read"
  on public.refunds for select to authenticated
  using ((select public.has_admin_permission('finance')));

-- 2. Existing functions, with the permission they need --------------------------
-- Same signatures and behaviour; grants from earlier migrations stay.

drop function public.admin_stats();

-- Permission: workers

create or replace function public.admin_list_workers(
  p_search text default null,
  p_category_slug text default null,
  p_status text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id uuid, display_name text, profession text, category_slug text, category_name text,
  location text, years_experience integer, verification_status text,
  unlock_price_santim integer, photo_key text, is_listed boolean, has_phone boolean,
  created_at timestamptz, total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  -- The search text is matched literally: escape the ilike wildcards.
  v_pattern text := case
    when nullif(btrim(p_search), '') is null then null
    else '%' || replace(replace(replace(left(btrim(p_search), 80), '\', '\\'), '%', '\%'), '_', '\_') || '%'
  end;
begin
  if not public.has_admin_permission('workers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return query
  select
    w.id, w.display_name, w.profession, c.slug, c.name, w.location,
    w.years_experience, w.verification_status, w.unlock_price_santim,
    w.photo_key, w.is_listed,
    exists (select 1 from public.worker_contacts wc where wc.worker_id = w.id),
    w.created_at,
    count(*) over ()
  from public.workers w
  join public.categories c on c.id = w.category_id
  where (v_pattern is null or w.display_name ilike v_pattern or w.profession ilike v_pattern)
    and (nullif(p_category_slug, '') is null or c.slug = p_category_slug)
    and (
      nullif(p_status, '') is null
      or (p_status = 'listed' and w.is_listed)
      or (p_status = 'hidden' and not w.is_listed)
      or w.verification_status = p_status
    )
  order by w.created_at desc, w.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

create or replace function public.admin_get_worker(p_id uuid)
returns table (
  id uuid, display_name text, profession text, category_slug text, location text,
  location_slug text, years_experience integer, bio text, skills text[], languages text[],
  availability text, verification_status text, unlock_price_santim integer, photo_key text,
  is_listed boolean, consent_recorded_at timestamptz, phone_e164 text, purchase_count bigint,
  created_at timestamptz, updated_at timestamptz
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
    w.id, w.display_name, w.profession, c.slug, w.location, w.location_slug,
    w.years_experience, w.bio, w.skills, w.languages, w.availability,
    w.verification_status, w.unlock_price_santim, w.photo_key, w.is_listed,
    w.consent_recorded_at, wc.phone_e164,
    (select count(*) from public.contact_purchases cp where cp.worker_id = w.id),
    w.created_at, w.updated_at
  from public.workers w
  join public.categories c on c.id = w.category_id
  left join public.worker_contacts wc on wc.worker_id = w.id
  where w.id = p_id;
end;
$$;

create or replace function public.admin_save_worker(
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
  p_verification_status text,
  p_unlock_price_santim integer,
  p_consent             boolean,
  p_is_listed           boolean,
  p_phone_e164          text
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
begin
  if not public.has_admin_permission('workers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  select c.id into v_category_id from public.categories c where c.slug = p_category_slug;
  if v_category_id is null then
    raise exception 'Category not found.' using errcode = 'P0002';
  end if;

  if coalesce(p_is_listed, false) and not coalesce(p_consent, false) then
    raise exception 'A worker can be listed only with recorded consent.' using errcode = 'DW002';
  end if;

  if v_phone is not null and v_phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Phone number must be in E.164 format.' using errcode = 'DW003';
  end if;

  if v_id is null then
    insert into public.workers (
      display_name, profession, category_id, location, location_slug,
      years_experience, bio, skills, languages, availability,
      verification_status, unlock_price_santim, consent_recorded_at, is_listed
    )
    values (
      btrim(p_display_name), btrim(p_profession), v_category_id,
      btrim(p_location), p_location_slug, p_years_experience,
      coalesce(btrim(p_bio), ''), coalesce(p_skills, '{}'), coalesce(p_languages, '{}'),
      p_availability, p_verification_status, p_unlock_price_santim,
      case when p_consent then now() end,
      coalesce(p_is_listed, false)
    )
    returning workers.id into v_id;
  else
    update public.workers w set
      display_name        = btrim(p_display_name),
      profession          = btrim(p_profession),
      category_id         = v_category_id,
      location            = btrim(p_location),
      location_slug       = p_location_slug,
      years_experience    = p_years_experience,
      bio                 = coalesce(btrim(p_bio), ''),
      skills              = coalesce(p_skills, '{}'),
      languages           = coalesce(p_languages, '{}'),
      availability        = p_availability,
      verification_status = p_verification_status,
      unlock_price_santim = p_unlock_price_santim,
      -- Keep the original consent time while consent stays on.
      consent_recorded_at = case when p_consent then coalesce(w.consent_recorded_at, now()) end,
      is_listed           = coalesce(p_is_listed, false)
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

  return v_id;
end;
$$;

create or replace function public.admin_delete_worker(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('workers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  -- Lock the worker so a purchase cannot be recorded between check and delete.
  perform 1 from public.workers w where w.id = p_id for update;
  if not found then
    raise exception 'Worker not found.' using errcode = 'P0002';
  end if;

  if exists (select 1 from public.contact_purchases cp where cp.worker_id = p_id) then
    raise exception 'Customers have bought this contact. Hide the profile instead.' using errcode = 'DW001';
  end if;

  delete from public.workers w where w.id = p_id;
end;
$$;

create or replace function public.admin_set_worker_photo(p_id uuid, p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_listed boolean;
begin
  if not public.has_admin_permission('workers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  if p_key is not null and p_key !~ ('^workers/' || p_id::text || '/[0-9a-f]{32}\.(webp|jpg|png)$') then
    raise exception 'This photo does not belong to this worker.' using errcode = 'DW006';
  end if;

  select w.is_listed into v_listed from public.workers w where w.id = p_id for update;
  if not found then
    raise exception 'Worker not found.' using errcode = 'P0002';
  end if;

  if p_key is not null and not v_listed then
    raise exception 'List the worker before adding a photo.' using errcode = 'DW007';
  end if;

  update public.workers w set photo_key = p_key where w.id = p_id;
end;
$$;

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
begin
  if not public.has_admin_permission('workers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return query
  select j.id, j.kind, j.payload ->> 'key', j.attempts, j.last_error, j.created_at, j.updated_at
  from private.outbox_jobs j
  where j.status = 'failed'
  order by j.updated_at desc, j.id desc
  limit 50;
end;
$$;

create or replace function public.get_worker_contact(p_worker_id uuid)
returns table (status text, phone_e164 text)
language plpgsql
set search_path = ''
as $$
declare
  v_phone text;
begin
  if (select public.current_user_id()) is null then
    raise exception 'Sign in to view contacts.' using errcode = '42501';
  end if;

  if not ((select public.has_admin_permission('workers')) or public.has_contact_access(p_worker_id)) then
    return query select 'locked'::text, null::text;
    return;
  end if;

  if not private.consume_rate_limit('contact_read', 300, interval '1 hour') then
    return query select 'rate_limited'::text, null::text;
    return;
  end if;

  select wc.phone_e164 into v_phone
  from public.worker_contacts wc
  where wc.worker_id = p_worker_id;

  if v_phone is null then
    return query select 'missing'::text, null::text;
    return;
  end if;

  return query select 'unlocked'::text, v_phone;
end;
$$;

-- Permission: customers

create or replace function public.admin_list_customers(
  p_search text default null,
  p_status text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id text, full_name text, email text, created_at timestamptz,
  deleted_at timestamptz, disabled_at timestamptz, purchase_count bigint, total_count bigint
)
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
  if not public.has_admin_permission('customers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return query
  select
    p.id, p.full_name, p.email, p.created_at, p.deleted_at, p.disabled_at,
    (select count(*) from public.contact_purchases cp
      where cp.customer_id = p.id and cp.revoked_at is null),
    count(*) over ()
  from public.profiles p
  where p.role = 'customer'
    and (v_pattern is null or p.full_name ilike v_pattern or p.email ilike v_pattern)
    and (
      nullif(p_status, '') is null
      or (p_status = 'active' and p.disabled_at is null and p.deleted_at is null)
      or (p_status = 'disabled' and p.disabled_at is not null)
    )
  order by p.created_at desc, p.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

create or replace function public.admin_get_customer(p_id text)
returns table (
  id text, full_name text, email text, created_at timestamptz, deleted_at timestamptz,
  disabled_at timestamptz, disabled_reason text, disabled_by_name text,
  purchase_count bigint, payment_count bigint, paid_santim bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_admin_permission('customers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return query
  select
    p.id, p.full_name, p.email, p.created_at, p.deleted_at,
    p.disabled_at, p.disabled_reason, a.full_name,
    (select count(*) from public.contact_purchases cp
      where cp.customer_id = p.id and cp.revoked_at is null),
    (select count(*) from public.payments pay where pay.customer_id = p.id),
    -- Money is for the finance permission; null means "not yours to see".
    case when public.has_admin_permission('finance') then
      (select coalesce(sum(pay.amount_santim), 0)::bigint
         from public.payments pay
        where pay.customer_id = p.id and pay.status = 'succeeded')
    end
  from public.profiles p
  left join public.profiles a on a.id = p.disabled_by
  where p.id = p_id and p.role = 'customer';
end;
$$;

create or replace function public.admin_set_customer_disabled(
  p_id text,
  p_disabled boolean,
  p_reason text default null
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_disabled_at timestamptz;
begin
  if not public.has_admin_permission('customers') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  select p.role into v_role from public.profiles p where p.id = p_id for update;
  if not found then
    raise exception 'Customer not found.' using errcode = 'P0002';
  end if;
  if v_role <> 'customer' then
    raise exception 'Only customer accounts can be disabled.' using errcode = 'DW004';
  end if;

  if coalesce(p_disabled, false) then
    update public.profiles p set
      disabled_at     = coalesce(p.disabled_at, now()),
      disabled_reason = nullif(btrim(p_reason), ''),
      disabled_by     = (select public.current_user_id())
    where p.id = p_id
    returning p.disabled_at into v_disabled_at;
  else
    update public.profiles p set
      disabled_at     = null,
      disabled_reason = null,
      disabled_by     = null
    where p.id = p_id;
    v_disabled_at := null;
  end if;

  return v_disabled_at;
end;
$$;

-- Permission: finance

create or replace function public.admin_list_customer_payments(
  p_customer_id text,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  payment_id uuid, created_at timestamptz, amount_santim integer, status text,
  provider text, provider_reference text, worker_id uuid, worker_name text,
  unlocked boolean, total_count bigint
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
    pay.id, pay.created_at, pay.amount_santim, pay.status, pay.provider,
    pay.provider_reference, w.id, w.display_name,
    exists (select 1 from public.contact_purchases cp
             where cp.payment_id = pay.id and cp.revoked_at is null),
    count(*) over ()
  from public.payments pay
  left join public.workers w on w.id = pay.worker_id
  where pay.customer_id = p_customer_id
  order by pay.created_at desc, pay.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

create or replace function public.admin_list_payments(
  p_search text default null,
  p_status text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  payment_id uuid, created_at timestamptz, amount_santim integer, status text,
  provider text, provider_reference text, customer_id text, customer_name text,
  customer_email text, worker_id uuid, worker_name text, access text, total_count bigint
)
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
  if not public.has_admin_permission('finance') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  return query
  select
    pay.id, pay.created_at, pay.amount_santim, pay.status, pay.provider,
    pay.provider_reference, c.id, c.full_name, c.email, w.id, w.display_name,
    case
      when cp.id is null then 'none'
      when cp.revoked_at is null then 'unlocked'
      else 'revoked'
    end,
    count(*) over ()
  from public.payments pay
  left join public.profiles c on c.id = pay.customer_id
  left join public.workers w on w.id = pay.worker_id
  left join public.contact_purchases cp on cp.payment_id = pay.id
  where (nullif(p_status, '') is null or pay.status = p_status)
    and (
      v_pattern is null
      or pay.provider_reference ilike v_pattern
      or c.full_name ilike v_pattern
      or c.email ilike v_pattern
      or w.display_name ilike v_pattern
    )
  order by pay.created_at desc, pay.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

create or replace function public.admin_get_payment(p_id uuid)
returns table (
  payment_id uuid, created_at timestamptz, updated_at timestamptz,
  succeeded_at timestamptz, refunded_at timestamptz, amount_santim integer,
  currency text, status text, provider text, provider_reference text,
  customer_id text, customer_name text, customer_email text,
  worker_id uuid, worker_name text,
  purchase_created_at timestamptz, purchase_revoked_at timestamptz,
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
    pay.amount_santim, pay.currency, pay.status, pay.provider, pay.provider_reference,
    c.id, c.full_name, c.email,
    w.id, w.display_name,
    cp.created_at, cp.revoked_at,
    r.amount_santim, r.reason, r.external_reference, r.revoked_access,
    a.full_name, r.created_at
  from public.payments pay
  left join public.profiles c on c.id = pay.customer_id
  left join public.workers w on w.id = pay.worker_id
  left join public.contact_purchases cp on cp.payment_id = pay.id
  left join public.refunds r on r.payment_id = pay.id
  left join public.profiles a on a.id = r.recorded_by
  where pay.id = p_id;
end;
$$;

create or replace function public.admin_record_refund(
  p_payment_id uuid,
  p_reason text,
  p_reference text default null,
  p_revoke_access boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_amount integer;
  v_refund_id uuid;
  v_revoke boolean := coalesce(p_revoke_access, false);
  v_admin text := (select public.current_user_id());
begin
  if not public.has_admin_permission('finance') then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;

  select pay.status, pay.amount_santim into v_status, v_amount
  from public.payments pay
  where pay.id = p_payment_id
  for update;
  if not found then
    raise exception 'Payment not found.' using errcode = 'P0002';
  end if;
  if v_status <> 'succeeded' then
    raise exception 'Only a paid payment can be refunded.' using errcode = 'DW005';
  end if;

  -- The check constraints reject an empty or too long reason or reference (23514).
  insert into public.refunds (payment_id, amount_santim, reason, external_reference, revoked_access, recorded_by)
  values (
    p_payment_id, v_amount, btrim(coalesce(p_reason, '')),
    nullif(btrim(p_reference), ''), v_revoke, v_admin
  )
  returning id into v_refund_id;

  update public.payments pay set
    status      = 'refunded',
    refunded_at = now()
  where pay.id = p_payment_id;

  if v_revoke then
    update public.contact_purchases cp set
      revoked_at = now(),
      revoked_by = v_admin
    where cp.payment_id = p_payment_id and cp.revoked_at is null;
  end if;

  return v_refund_id;
end;
$$;

-- 3. Audit events ---------------------------------------------------------------

create table private.audit_events (
  id             bigint generated always as identity primary key,
  occurred_at    timestamptz not null default now(),
  area           text not null check (area in ('worker', 'category', 'customer', 'purchase', 'finance', 'role')),
  kind           text not null check (kind ~ '^[a-z_]{3,40}$'),
  -- Who did it. Null when no signed-in user did: the SQL editor, the Clerk
  -- webhook or a payment provider. No foreign keys: an event outlives its
  -- subject, and its ids must not change when a row is deleted.
  actor_id       text,
  actor_role     text,
  worker_id      uuid,
  profile_id     text,
  payment_id     uuid,
  category_id    uuid,
  amount_santim  integer,
  details        jsonb not null default '{}'::jsonb
);

comment on table private.audit_events is
  'Append-only record of important changes, written by triggers. Ids only: never store a person''s name, email or phone number here.';

create index audit_events_occurred_idx on private.audit_events (occurred_at desc, id desc);
create index audit_events_area_occurred_idx on private.audit_events (area, occurred_at desc, id desc);

alter table private.audit_events enable row level security;
revoke all on private.audit_events from public, anon, authenticated, service_role;

create function private.log_event(
  p_area text,
  p_kind text,
  p_worker_id uuid default null,
  p_profile_id text default null,
  p_payment_id uuid default null,
  p_category_id uuid default null,
  p_amount_santim integer default null,
  p_details jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor text := (select public.current_user_id());
begin
  insert into private.audit_events
    (area, kind, actor_id, actor_role, worker_id, profile_id, payment_id, category_id, amount_santim, details)
  values (
    p_area, p_kind, v_actor, (select p.role from public.profiles p where p.id = v_actor),
    p_worker_id, p_profile_id, p_payment_id, p_category_id, p_amount_santim, p_details
  );
end;
$$;

-- One event per change, named after its most important part. 'changed' lists
-- every field that changed, by name only.
create function private.audit_workers()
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
    case when new.category_id is distinct from old.category_id then 'category' end,
    case when new.location is distinct from old.location
           or new.location_slug is distinct from old.location_slug then 'location' end,
    case when new.years_experience is distinct from old.years_experience then 'experience' end,
    case when new.bio is distinct from old.bio then 'about' end,
    case when new.skills is distinct from old.skills then 'skills' end,
    case when new.languages is distinct from old.languages then 'languages' end,
    case when new.availability is distinct from old.availability then 'availability' end,
    case when new.verification_status is distinct from old.verification_status then 'status' end,
    case when new.unlock_price_santim is distinct from old.unlock_price_santim then 'price' end,
    case when new.consent_recorded_at is distinct from old.consent_recorded_at then 'consent' end,
    case when new.is_listed is distinct from old.is_listed then 'listing' end,
    case when new.photo_key is distinct from old.photo_key then 'photo' end
  ], null);
  if cardinality(v_changed) = 0 then
    return null;
  end if;

  v_kind := case
    when new.verification_status is distinct from old.verification_status then
      case new.verification_status
        when 'verified' then 'worker_verified'
        when 'suspended' then 'worker_suspended'
        else 'worker_status_changed'
      end
    when new.is_listed and not old.is_listed then 'worker_listed'
    when old.is_listed and not new.is_listed then 'worker_hidden'
    when new.unlock_price_santim is distinct from old.unlock_price_santim then 'worker_price_changed'
    when v_changed = array['photo'] then 'worker_photo_changed'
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

-- Says that the number changed, never the number.
create function private.audit_worker_contacts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_worker uuid := case when tg_op = 'DELETE' then old.worker_id else new.worker_id end;
begin
  if tg_op = 'INSERT' then
    -- Part of creating the worker: worker_created already says it.
    if exists (select 1 from public.workers w where w.id = v_worker and w.created_at = now()) then
      return null;
    end if;
    perform private.log_event('worker', 'worker_phone_added', p_worker_id => v_worker);
  elsif tg_op = 'UPDATE' then
    if new.phone_e164 is distinct from old.phone_e164 then
      perform private.log_event('worker', 'worker_phone_changed', p_worker_id => v_worker);
    end if;
  -- Deleting a worker removes its number too: worker_deleted already says it.
  elsif exists (select 1 from public.workers w where w.id = v_worker) then
    perform private.log_event('worker', 'worker_phone_removed', p_worker_id => v_worker);
  end if;
  return null;
end;
$$;

-- A category name is not personal data, so it is kept: a deleted category
-- would otherwise be unreadable in the log.
create function private.audit_categories()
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
    case when new.is_active is distinct from old.is_active then 'active' end
  ], null);
  if cardinality(v_changed) > 0 then
    perform private.log_event('category', 'category_updated', p_category_id => new.id,
      p_details => jsonb_build_object('category', new.name, 'changed', to_jsonb(v_changed)));
  end if;
  return null;
end;
$$;

create function private.audit_profiles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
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
    perform private.log_event('customer', 'customer_disabled', p_profile_id => new.id);
  elsif new.disabled_at is null and old.disabled_at is not null then
    perform private.log_event('customer', 'customer_enabled', p_profile_id => new.id);
  end if;
  return null;
end;
$$;

create function private.audit_contact_purchases()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.log_event('purchase', 'contact_purchased', new.worker_id, new.customer_id, new.payment_id,
      p_amount_santim => new.price_santim);
  elsif new.revoked_at is not null and old.revoked_at is null then
    perform private.log_event('purchase', 'access_removed', new.worker_id, new.customer_id, new.payment_id,
      p_amount_santim => new.price_santim);
  end if;
  return null;
end;
$$;

create function private.audit_payments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_status text := case when tg_op = 'UPDATE' then old.status end;
  v_old_issue text := case when tg_op = 'UPDATE' then old.issue end;
begin
  if new.issue is not null and new.issue is distinct from v_old_issue then
    perform private.log_event('finance', 'payment_needs_review', new.worker_id, new.customer_id, new.id,
      p_amount_santim => new.amount_santim,
      p_details => jsonb_build_object('issue', new.issue, 'mode', new.mode));
  elsif new.status = 'succeeded' and v_old_status is distinct from 'succeeded' then
    perform private.log_event('finance', 'payment_confirmed', new.worker_id, new.customer_id, new.id,
      p_amount_santim => new.amount_santim, p_details => jsonb_build_object('mode', new.mode));
  end if;
  return null;
end;
$$;

create function private.audit_refunds()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_worker uuid;
  v_customer text;
begin
  select pay.worker_id, pay.customer_id into v_worker, v_customer
  from public.payments pay where pay.id = new.payment_id;
  perform private.log_event('finance', 'refund_recorded', v_worker, v_customer, new.payment_id,
    p_amount_santim => new.amount_santim,
    p_details => jsonb_build_object('revoked_access', new.revoked_access));
  return null;
end;
$$;

revoke execute on function private.log_event(text, text, uuid, text, uuid, uuid, integer, jsonb) from public, anon, authenticated;
revoke execute on function private.audit_workers() from public, anon, authenticated;
revoke execute on function private.audit_worker_contacts() from public, anon, authenticated;
revoke execute on function private.audit_categories() from public, anon, authenticated;
revoke execute on function private.audit_profiles() from public, anon, authenticated;
revoke execute on function private.audit_contact_purchases() from public, anon, authenticated;
revoke execute on function private.audit_payments() from public, anon, authenticated;
revoke execute on function private.audit_refunds() from public, anon, authenticated;

-- What already happened, from the timestamps we have. Earlier verifications
-- and edits were never recorded, so they are not here.
insert into private.audit_events (occurred_at, area, kind, worker_id, profile_id, payment_id, amount_santim, details)
select e.occurred_at, e.area, e.kind, e.worker_id, e.profile_id, e.payment_id, e.amount_santim,
       e.extra || '{"backfilled": true}'::jsonb
from (
  select w.created_at, 'worker', 'worker_created', w.id, null::text, null::uuid, null::integer, '{}'::jsonb
    from public.workers w
  union all
  select p.created_at, 'customer', 'customer_registered', null::uuid, p.id, null::uuid, null::integer, '{}'::jsonb
    from public.profiles p where p.role = 'customer' and p.deleted_at is null
  union all
  select cp.created_at, 'purchase', 'contact_purchased', cp.worker_id, cp.customer_id, cp.payment_id, cp.price_santim, '{}'::jsonb
    from public.contact_purchases cp
  union all
  select pay.succeeded_at, 'finance', 'payment_confirmed', pay.worker_id, pay.customer_id, pay.id, pay.amount_santim,
         jsonb_build_object('mode', pay.mode)
    from public.payments pay where pay.succeeded_at is not null
  union all
  select r.created_at, 'finance', 'refund_recorded', pay.worker_id, pay.customer_id, pay.id, r.amount_santim,
         jsonb_build_object('revoked_access', r.revoked_access)
    from public.refunds r join public.payments pay on pay.id = r.payment_id
) as e(occurred_at, area, kind, worker_id, profile_id, payment_id, amount_santim, extra)
order by e.occurred_at;

create trigger workers_audit
  after insert or update or delete on public.workers
  for each row execute function private.audit_workers();
create trigger worker_contacts_audit
  after insert or update or delete on public.worker_contacts
  for each row execute function private.audit_worker_contacts();
create trigger categories_audit
  after insert or update or delete on public.categories
  for each row execute function private.audit_categories();
create trigger profiles_audit
  after insert or update on public.profiles
  for each row execute function private.audit_profiles();
create trigger contact_purchases_audit
  after insert or update on public.contact_purchases
  for each row execute function private.audit_contact_purchases();
create trigger payments_audit
  after insert or update on public.payments
  for each row execute function private.audit_payments();
create trigger refunds_audit
  after insert on public.refunds
  for each row execute function private.audit_refunds();

-- Newest events first. Each role sees only its own areas, and an amount only
-- with the finance permission. total_count stops at 10,000 so the count stays
-- quick as the log grows; older events are reached with the date filter.
create function public.admin_list_activity(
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
    case when public.has_admin_permission('roles') then 'role' end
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

revoke execute on function public.admin_list_activity(text, date, date, integer, integer) from public, anon;
grant execute on function public.admin_list_activity(text, date, date, integer, integer) to authenticated;

-- 4. Dashboard figures ------------------------------------------------------------

create index payments_succeeded_at_idx on public.payments (succeeded_at) where status = 'succeeded';
create index contact_purchases_created_idx on public.contact_purchases (created_at);

-- Money we kept: paid, live, not refunded. The one definition of revenue.
create view private.revenue_payments as
  select pay.id, pay.worker_id, pay.amount_santim, pay.succeeded_at
  from public.payments pay
  where pay.status = 'succeeded' and pay.mode = 'live';

-- Contacts bought with that money.
create view private.paid_purchases as
  select cp.id, cp.created_at
  from public.contact_purchases cp
  join public.payments pay on pay.id = cp.payment_id
  where pay.status = 'succeeded' and pay.mode = 'live';

revoke all on private.revenue_payments, private.paid_purchases from public, anon, authenticated, service_role;

-- Totals now, plus series and comparisons for p_from to p_to (both included,
-- Ethiopian days). Sections the caller may not see are left out.
create function public.admin_dashboard(p_from date, p_to date, p_bucket text default 'day')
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
          select pay.id, pay.amount_santim, pay.status, pay.issue, pay.created_at,
                 w.display_name as worker_name, c.full_name as customer_name
          from public.payments pay
          left join public.workers w on w.id = pay.worker_id
          left join public.profiles c on c.id = pay.customer_id
          order by pay.created_at desc, pay.id limit 5
        ) t
      ),
      'needs_review', (
        select count(*) from public.payments pay where pay.issue is not null and pay.status <> 'refunded'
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

revoke execute on function public.admin_dashboard(date, date, text) from public, anon;
grant execute on function public.admin_dashboard(date, date, text) to authenticated;
