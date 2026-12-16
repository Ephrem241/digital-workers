-- 0011: saved (favourite) workers and the customer dashboard overview
-- (spec 0007).
--
--   * saved_workers is private, per customer data. Customers read only their
--     own rows through RLS; every write goes through save_worker /
--     unsave_worker, which check the caller, the worker and the limits.
--   * At most 200 saved workers per customer, and 120 save or remove calls
--     per hour (private.consume_rate_limit, action 'save_worker').
--   * A deleted worker's saved rows go with it (on delete cascade). A hidden
--     worker's row is kept but not listed or counted.
--   * list_my_contacts and list_my_purchases also return photo_key and
--     verification_status. Their return types change, so they are dropped
--     and created again with the same rules and grants.
--   * Nothing here returns a phone number except list_my_contacts, which
--     keeps its existing rule (purchased, not revoked) and rate limit.

-- 1. Table --------------------------------------------------------------------

create table public.saved_workers (
  customer_id text not null references public.profiles (id) on delete cascade,
  worker_id   uuid not null references public.workers (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (customer_id, worker_id)
);

comment on table public.saved_workers is
  'Workers a customer saved as favourites. Private: read own rows only; write through save_worker / unsave_worker.';

create index saved_workers_customer_created_idx
  on public.saved_workers (customer_id, created_at desc);
create index saved_workers_worker_idx on public.saved_workers (worker_id);

alter table public.saved_workers enable row level security;

create policy "Customers read their own saved workers"
  on public.saved_workers for select
  to authenticated
  using (customer_id = (select public.current_user_id()));

revoke all on public.saved_workers from anon, authenticated;
grant select on public.saved_workers to authenticated;

-- 2. Save and remove ------------------------------------------------------------

create function public.save_worker(p_worker_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
begin
  if v_user is null then
    raise exception 'Sign in to save workers.' using errcode = '42501';
  end if;

  if not private.consume_rate_limit('save_worker', 120, interval '1 hour') then
    raise exception 'Too many changes. Try again later.' using errcode = 'PT429';
  end if;

  if not exists (select 1 from public.workers w where w.id = p_worker_id and w.is_listed) then
    raise exception 'This worker is not available.' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.saved_workers s
    where s.customer_id = v_user and s.worker_id = p_worker_id
  ) then
    return true;
  end if;

  if (select count(*) from public.saved_workers s where s.customer_id = v_user) >= 200 then
    raise exception 'Your saved list is full.' using errcode = 'PT400';
  end if;

  insert into public.saved_workers (customer_id, worker_id)
  values (v_user, p_worker_id)
  on conflict (customer_id, worker_id) do nothing;

  return true;
end;
$$;

create function public.unsave_worker(p_worker_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
  v_removed integer;
begin
  if v_user is null then
    raise exception 'Sign in to change saved workers.' using errcode = '42501';
  end if;

  if not private.consume_rate_limit('save_worker', 120, interval '1 hour') then
    raise exception 'Too many changes. Try again later.' using errcode = 'PT429';
  end if;

  delete from public.saved_workers s
  where s.customer_id = v_user and s.worker_id = p_worker_id;
  get diagnostics v_removed = row_count;

  return v_removed > 0;
end;
$$;

-- False when signed out (no error), so a public page can ask safely.
create function public.is_worker_saved(p_worker_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.saved_workers s
    where s.customer_id = (select public.current_user_id())
      and s.worker_id = p_worker_id
  );
$$;

-- 3. Reads ----------------------------------------------------------------------

create function public.list_my_saved_workers(p_limit integer default 20, p_offset integer default 0)
returns table (
  worker_id uuid, display_name text, profession text, location text,
  photo_key text, verification_status text, unlock_price_santim integer,
  saved_at timestamptz, total_count bigint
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
    raise exception 'Sign in to view your saved workers.' using errcode = '42501';
  end if;

  return query
  select
    w.id, w.display_name, w.profession, w.location, w.photo_key,
    w.verification_status, w.unlock_price_santim, s.created_at, count(*) over ()
  from public.saved_workers s
  join public.workers w on w.id = s.worker_id
  where s.customer_id = v_user
    and w.is_listed
  order by s.created_at desc, w.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

create function public.get_my_dashboard_summary()
returns table (
  contacts_count bigint, saved_count bigint,
  succeeded_payments_count bigint, total_spent_santim bigint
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
    raise exception 'Sign in to view your account.' using errcode = '42501';
  end if;

  return query
  select
    (select count(*) from public.contact_purchases cp
      where cp.customer_id = v_user and cp.revoked_at is null),
    (select count(*) from public.saved_workers s
      join public.workers w on w.id = s.worker_id
      where s.customer_id = v_user and w.is_listed),
    (select count(*) from public.payments p
      where p.customer_id = v_user and p.status = 'succeeded'),
    (select coalesce(sum(p.amount_santim), 0)::bigint from public.payments p
      where p.customer_id = v_user and p.status = 'succeeded');
end;
$$;

create function public.get_my_purchase(p_payment_id uuid)
returns table (
  payment_id uuid, created_at timestamptz, amount_santim integer, currency text,
  status text, provider_reference text, worker_id uuid, display_name text,
  profession text, is_listed boolean, photo_key text, verification_status text,
  has_contact boolean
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
    )
  from public.payments p
  left join public.workers w on w.id = p.worker_id
  where p.id = p_payment_id
    and p.customer_id = v_user;
end;
$$;

-- 4. Existing lists gain photo_key and verification_status ------------------

drop function public.list_my_contacts(integer, integer);
drop function public.list_my_purchases(integer, integer);

create function public.list_my_contacts(p_limit integer default 20, p_offset integer default 0)
returns table (
  worker_id uuid, display_name text, profession text, location text,
  is_listed boolean, unlocked_at timestamptz, phone_e164 text,
  photo_key text, verification_status text, total_count bigint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
begin
  if v_user is null then
    raise exception 'Sign in to view your contacts.' using errcode = '42501';
  end if;

  if not private.consume_rate_limit('contact_read', 300, interval '1 hour') then
    raise exception 'Too many contact views. Try again later.' using errcode = 'PT429';
  end if;

  return query
  select
    w.id, w.display_name, w.profession, w.location, w.is_listed,
    cp.created_at, wc.phone_e164, w.photo_key, w.verification_status, count(*) over ()
  from public.contact_purchases cp
  join public.workers w on w.id = cp.worker_id
  left join public.worker_contacts wc on wc.worker_id = cp.worker_id
  where cp.customer_id = v_user
    and cp.revoked_at is null
  order by cp.created_at desc, cp.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

create function public.list_my_purchases(p_limit integer default 20, p_offset integer default 0)
returns table (
  payment_id uuid, created_at timestamptz, amount_santim integer, currency text,
  status text, provider_reference text, worker_id uuid, display_name text,
  profession text, is_listed boolean, photo_key text, verification_status text,
  total_count bigint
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
    count(*) over ()
  from public.payments p
  left join public.workers w on w.id = p.worker_id
  where p.customer_id = v_user
  order by p.created_at desc, p.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

-- 5. Grants ---------------------------------------------------------------------

revoke execute on function public.save_worker(uuid) from public, anon;
grant execute on function public.save_worker(uuid) to authenticated;
revoke execute on function public.unsave_worker(uuid) from public, anon;
grant execute on function public.unsave_worker(uuid) to authenticated;
revoke execute on function public.is_worker_saved(uuid) from public, anon;
grant execute on function public.is_worker_saved(uuid) to authenticated;
revoke execute on function public.list_my_saved_workers(integer, integer) from public, anon;
grant execute on function public.list_my_saved_workers(integer, integer) to authenticated;
revoke execute on function public.get_my_dashboard_summary() from public, anon;
grant execute on function public.get_my_dashboard_summary() to authenticated;
revoke execute on function public.get_my_purchase(uuid) from public, anon;
grant execute on function public.get_my_purchase(uuid) to authenticated;
revoke execute on function public.list_my_contacts(integer, integer) from public, anon;
grant execute on function public.list_my_contacts(integer, integer) to authenticated;
revoke execute on function public.list_my_purchases(integer, integer) from public, anon;
grant execute on function public.list_my_purchases(integer, integer) to authenticated;
