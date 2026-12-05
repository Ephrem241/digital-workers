-- 0003: customer dashboard reads (unlocked contacts and purchase history).
--
-- Why functions instead of plain table reads: a customer keeps a contact they
-- bought even after an admin hides the worker (is_listed = false), but the
-- workers RLS policy hides unlisted workers from customers. These functions
-- run as their owner so they can return the bought worker's name, and they
-- filter strictly on auth.uid(), so a customer only ever sees their own rows.
--
-- Both are paged (limit at most 100) and use the existing indexes
-- contact_purchases (customer_id, created_at desc) and
-- payments (customer_id, created_at desc).
--
-- Both raise 42501 for signed-out callers. list_my_contacts counts one hit
-- per call against the same 'contact_read' limit as get_worker_contact and
-- raises PT429 (PostgREST answers HTTP 429) when it is used up.

-- ---------------------------------------------------------------------------
-- RPC: list_my_contacts(limit, offset)
-- The contacts the signed-in customer bought, newest first, with phone
-- numbers. phone_e164 is null when an admin has removed the number.
-- total_count repeats the customer's total on every row (for paging).
-- ---------------------------------------------------------------------------

create function public.list_my_contacts(p_limit integer default 20, p_offset integer default 0)
returns table (
  worker_id     uuid,
  display_name  text,
  profession    text,
  location      text,
  is_listed     boolean,
  unlocked_at   timestamptz,
  phone_e164    text,
  total_count   bigint
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'Sign in to view your contacts.' using errcode = '42501';
  end if;

  if not private.consume_rate_limit('contact_read', 300, interval '1 hour') then
    raise exception 'Too many contact views. Try again later.' using errcode = 'PT429';
  end if;

  return query
  select
    w.id,
    w.display_name,
    w.profession,
    w.location,
    w.is_listed,
    cp.created_at,
    wc.phone_e164,
    count(*) over ()
  from public.contact_purchases cp
  join public.workers w on w.id = cp.worker_id
  left join public.worker_contacts wc on wc.worker_id = cp.worker_id
  where cp.customer_id = v_user
  order by cp.created_at desc, cp.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

revoke execute on function public.list_my_contacts(integer, integer) from public, anon;
grant execute on function public.list_my_contacts(integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- RPC: list_my_purchases(limit, offset)
-- The signed-in customer's payments, newest first, with the worker's name.
-- worker_id and display_name are null if the worker was deleted.
-- No phone numbers here.
-- ---------------------------------------------------------------------------

create function public.list_my_purchases(p_limit integer default 20, p_offset integer default 0)
returns table (
  payment_id          uuid,
  created_at          timestamptz,
  amount_santim       integer,
  currency            text,
  status              text,
  provider_reference  text,
  worker_id           uuid,
  display_name        text,
  profession          text,
  is_listed           boolean,
  total_count         bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'Sign in to view your purchases.' using errcode = '42501';
  end if;

  return query
  select
    p.id,
    p.created_at,
    p.amount_santim,
    p.currency,
    p.status,
    p.provider_reference,
    w.id,
    w.display_name,
    w.profession,
    w.is_listed,
    count(*) over ()
  from public.payments p
  left join public.workers w on w.id = p.worker_id
  where p.customer_id = v_user
  order by p.created_at desc, p.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset least(greatest(coalesce(p_offset, 0), 0), 100000);
end;
$$;

revoke execute on function public.list_my_purchases(integer, integer) from public, anon;
grant execute on function public.list_my_purchases(integer, integer) to authenticated;
