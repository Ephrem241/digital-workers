-- Admin Support Center (spec 0019).
--
--   * Tables are in private, with no policies and no grants: only the
--     functions below reach them, for the website and the mobile app.
--   * 'customers' covers every ticket, 'finance' only the money categories.
--     private.can_handle_ticket decides; roles stay in private.role_has_permission.
--   * Internal notes have their own table. No customer function reads it.
--   * A ticket never changes a payment, a refund or a purchase.
--   * The audit log, notifications and live signals never hold a subject, a
--     message, a note or a file name.
--
-- Deploy the outbox-worker and support-files Edge Functions first: the worker
-- must know the new file keys before a delete is queued.

-- 1. Tables ----------------------------------------------------------------------------

create table private.support_tickets (
  id               bigint generated always as identity primary key,
  customer_id      text not null references public.profiles (id) on delete cascade,
  opened_by        text references public.profiles (id) on delete set null,
  category         text not null check (category in
                     ('payment', 'worker_complaint', 'account', 'technical', 'contact_unlock', 'general', 'refund')),
  subject          text not null check (char_length(subject) between 3 and 120),
  priority         text not null check (priority in ('low', 'medium', 'high')),
  status           text not null default 'open' check (status in
                     ('open', 'in_progress', 'pending_customer', 'resolved', 'closed')),
  assignee_id      text references public.profiles (id) on delete set null,
  payment_id       uuid references public.payments (id) on delete set null,
  worker_id        uuid references public.workers (id) on delete set null,
  client_key       uuid not null,
  created_at       timestamptz not null default now(),
  last_message_at  timestamptz not null default now(),
  resolved_at      timestamptz,
  closed_at        timestamptz,
  reopened_count   integer not null default 0,
  unique (opened_by, client_key),
  check ((status = 'closed') = (closed_at is not null)),
  check (status <> 'resolved' or resolved_at is not null)
);
comment on table private.support_tickets is
  'Customer support requests. The id is the ticket number (TK-00142). Deleted 12 months after closing.';

create index support_tickets_created_idx on private.support_tickets (created_at desc, id desc);
create index support_tickets_status_idx on private.support_tickets (status, created_at desc, id desc);
create index support_tickets_customer_idx on private.support_tickets (customer_id, created_at desc, id desc);
create index support_tickets_category_idx on private.support_tickets (category, created_at desc, id desc);
create index support_tickets_assignee_idx on private.support_tickets (assignee_id, created_at desc, id desc)
  where assignee_id is not null;
create index support_tickets_high_idx on private.support_tickets (created_at desc, id desc)
  where priority = 'high' and status in ('open', 'in_progress', 'pending_customer');
create index support_tickets_resolved_idx on private.support_tickets (resolved_at) where status = 'resolved';
create index support_tickets_closed_idx on private.support_tickets (closed_at) where status = 'closed';
create index support_tickets_payment_idx on private.support_tickets (payment_id) where payment_id is not null;
create index support_tickets_worker_idx on private.support_tickets (worker_id) where worker_id is not null;
create index support_tickets_subject_trgm_idx on private.support_tickets using gin (subject extensions.gin_trgm_ops);

create table private.support_messages (
  id          bigint generated always as identity primary key,
  ticket_id   bigint not null references private.support_tickets (id) on delete cascade,
  author_id   text references public.profiles (id) on delete set null,
  side        text not null check (side in ('customer', 'support')),
  body        text not null check (char_length(body) between 1 and 4000),
  client_key  uuid not null,
  created_at  timestamptz not null default now(),
  -- A double click sends once.
  unique (ticket_id, client_key)
);
comment on table private.support_messages is 'The conversation the customer sees. Never edited.';
create index support_messages_ticket_idx on private.support_messages (ticket_id, id);
create index support_messages_author_idx on private.support_messages (author_id);

create table private.support_notes (
  id          bigint generated always as identity primary key,
  ticket_id   bigint not null references private.support_tickets (id) on delete cascade,
  author_id   text references public.profiles (id) on delete set null,
  body        text not null check (char_length(body) between 1 and 2000),
  created_at  timestamptz not null default now()
);
comment on table private.support_notes is
  'Internal admin notes. Never return anything from this table, not even a count, to a customer.';
create index support_notes_ticket_idx on private.support_notes (ticket_id, id);
create index support_notes_author_idx on private.support_notes (author_id);

create table private.support_attachments (
  id            uuid primary key default gen_random_uuid(),
  uploaded_by   text not null references public.profiles (id) on delete cascade,
  -- Empty until the message is sent.
  message_id    bigint references private.support_messages (id) on delete cascade,
  -- Where the browser uploads. The checked copy is under object_key, which no upload URL can write to.
  upload_key    text not null unique check (upload_key ~ '^support-uploads/[0-9a-f-]{36}/[0-9a-f]{32}\.(webp|jpg|png|pdf)$'),
  object_key    text not null unique check (object_key ~ '^support/[0-9a-f-]{36}/[0-9a-f]{32}\.(webp|jpg|png|pdf)$'),
  file_name     text not null check (char_length(file_name) between 1 and 120),
  content_type  text not null check (content_type in ('image/webp', 'image/jpeg', 'image/png', 'application/pdf')),
  size_bytes    integer not null check (size_bytes between 1 and 5242880),
  status        text not null default 'uploading' check (status in ('uploading', 'checking', 'ready')),
  created_at    timestamptz not null default now(),
  check (message_id is null or status = 'ready')
);
comment on table private.support_attachments is 'Files of support messages, in the private R2 bucket. Opened only through support-files.';
create index support_attachments_message_idx on private.support_attachments (message_id) where message_id is not null;
create index support_attachments_unsent_idx on private.support_attachments (created_at) where message_id is null;
create index support_attachments_uploader_idx on private.support_attachments (uploaded_by);

create table private.support_reads (
  ticket_id        bigint not null references private.support_tickets (id) on delete cascade,
  reader_id        text not null references public.profiles (id) on delete cascade,
  last_message_id  bigint not null,
  primary key (ticket_id, reader_id)
);
comment on table private.support_reads is 'The newest message each person has seen, the customer and each admin apart.';
create index support_reads_reader_idx on private.support_reads (reader_id);

alter table private.support_tickets enable row level security;
alter table private.support_messages enable row level security;
alter table private.support_notes enable row level security;
alter table private.support_attachments enable row level security;
alter table private.support_reads enable row level security;
revoke all on private.support_tickets, private.support_messages, private.support_notes,
  private.support_attachments, private.support_reads
  from public, anon, authenticated, service_role;

-- 2. Who may handle what ---------------------------------------------------------------

-- The one place that says which role handles which category.
create function private.can_handle_ticket(p_role text, p_category text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select private.role_has_permission(p_role, 'customers')
    or (p_category in ('payment', 'refund', 'contact_unlock') and private.role_has_permission(p_role, 'finance'));
$$;

-- The categories the caller may handle now. Empty for a customer, a turned-off
-- admin and one missing required two-factor.
create function private.my_ticket_categories()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(c), '{}')
  from private.my_admin_state() a
  cross join unnest(array['payment', 'worker_complaint', 'account', 'technical', 'contact_unlock', 'general', 'refund']) c
  where a.blocked is null and private.can_handle_ticket(a.role, c);
$$;

create function private.require_support()
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_categories text[] := private.my_ticket_categories();
begin
  if cardinality(v_categories) = 0 then
    raise exception 'Admin access required.' using errcode = '42501';
  end if;
  return v_categories;
end;
$$;

-- Locks a ticket the calling admin may handle. Anything else is "not found".
create function private.lock_ticket(p_id bigint)
returns private.support_tickets
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_categories text[] := private.require_support();
  v_ticket private.support_tickets%rowtype;
begin
  select * into v_ticket from private.support_tickets t
  where t.id = p_id and t.category = any (v_categories) and t.customer_id <> public.current_user_id()
  for update;
  if not found then
    raise exception 'Ticket not found.' using errcode = 'P0002';
  end if;
  return v_ticket;
end;
$$;

create function private.refuse_if_ticket_closed(p_status text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_status = 'closed' then
    raise exception 'This ticket is closed.' using errcode = 'DW029';
  end if;
end;
$$;

-- 3. Events and signals ----------------------------------------------------------------

alter table private.audit_events drop constraint audit_events_area_check;
alter table private.audit_events add constraint audit_events_area_check
  check (area in ('worker', 'category', 'customer', 'purchase', 'finance', 'role', 'settings', 'system', 'security', 'support'));

-- Ids and choices only, never text from the ticket.
create function private.log_ticket(p_kind text, p_ticket private.support_tickets, p_details jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.log_event('support', p_kind, p_profile_id => p_ticket.customer_id,
    p_details => jsonb_build_object('ticket', p_ticket.id, 'category', p_ticket.category) || p_details);
$$;

-- Tells open Support pages to read again. Empty, and never fails. p_customer
-- is null for what the customer must not notice (notes, assignment, priority).
create function private.signal_support(p_customer text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send('{}'::jsonb, 'changed', 'support-admin', true);
  if p_customer is not null then
    perform realtime.send('{}'::jsonb, 'changed', 'support-customer:' || p_customer, true);
  end if;
exception when others then
  raise warning 'Support signal not sent: %', sqlstate;
end;
$$;

-- 4. Files -------------------------------------------------------------------------------

create function private.enqueue_support_file_delete(p_key text, p_wait interval)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.outbox_jobs (kind, payload, idempotency_key, next_attempt_at)
  values ('r2_delete_private', jsonb_build_object('key', p_key), 'r2_delete_private:' || p_key, now() + p_wait)
  on conflict (idempotency_key) do nothing;
$$;

-- The upload address works for 5 minutes, so what it wrote is deleted after that.
create function private.support_attachments_cleanup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    -- Both, and later: a check that is still running may be about to copy it.
    perform private.enqueue_support_file_delete(old.upload_key, '10 minutes');
    perform private.enqueue_support_file_delete(old.object_key, '10 minutes');
  elsif new.status = 'ready' and old.status <> 'ready' then
    perform private.enqueue_support_file_delete(new.upload_key, '10 minutes');
  end if;
  return null;
end;
$$;
create trigger support_attachments_cleanup
  after update of status or delete on private.support_attachments
  for each row execute function private.support_attachments_cleanup();

-- Step 1: a row and the key to upload to, both chosen here.
create function public.start_support_upload(p_name text, p_type text, p_size integer)
returns table (id uuid, upload_key text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
  v_id uuid := gen_random_uuid();
  v_ext text := case p_type when 'image/webp' then 'webp' when 'image/jpeg' then 'jpg'
    when 'image/png' then 'png' when 'application/pdf' then 'pdf' end;
  v_name text;
  v_upload text;
begin
  if v_user is null then
    raise exception 'Sign in to add a file.' using errcode = '42501';
  end if;
  if v_ext is null or p_size is null or p_size not between 1 and 5242880 then
    raise exception 'This file is not allowed.' using errcode = '22023';
  end if;
  perform public.ensure_profile();
  if not exists (select 1 from public.profiles p where p.id = v_user and p.deleted_at is null
                 and (p.role = 'customer' or cardinality(private.my_ticket_categories()) > 0)) then
    raise exception 'You cannot add files.' using errcode = '42501';
  end if;
  if not private.consume_rate_limit('support_upload', 30, interval '1 hour') then
    raise exception 'Too many files. Try again later.' using errcode = 'PT429';
  end if;

  -- Shown to people only. No paths, control or text-direction characters, and
  -- always the ending of the real type.
  v_name := regexp_replace(coalesce(p_name, ''), '^.*[/\\]', '');
  v_name := regexp_replace(v_name, U&'[[:cntrl:]\200B-\200F\202A-\202E\2066-\2069]', '', 'g');
  v_name := btrim(left(regexp_replace(v_name, '\.[A-Za-z0-9]{1,5}$', ''), 100));
  v_name := coalesce(nullif(v_name, ''), 'file') || '.' || v_ext;

  v_upload := 'support-uploads/' || v_id || '/' || replace(gen_random_uuid()::text, '-', '') || '.' || v_ext;
  insert into private.support_attachments (id, uploaded_by, upload_key, object_key, file_name, content_type, size_bytes)
  values (v_id, v_user, v_upload,
    'support/' || v_id || '/' || replace(gen_random_uuid()::text, '-', '') || '.' || v_ext, v_name, p_type, p_size);
  return query select v_id, v_upload;
end;
$$;

-- Step 2: what support-files needs to check the caller's own upload. Answers
-- once: a second check at the same time could copy a swapped file over the
-- one that was approved.
create function public.claim_my_support_upload(p_id uuid)
returns table (upload_key text, object_key text, file_name text, content_type text, size_bytes integer)
language sql
security definer
set search_path = ''
as $$
  update private.support_attachments a set status = 'checking'
  where a.id = p_id and a.uploaded_by = (select public.current_user_id()) and a.status = 'uploading'
  returning a.upload_key, a.object_key, a.file_name, a.content_type, a.size_bytes;
$$;

-- Service role only, after the bytes of the copy were checked.
create function public.finish_support_upload(p_id uuid, p_ok boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_ok then
    update private.support_attachments a set status = 'ready' where a.id = p_id and a.status = 'checking';
  else
    delete from private.support_attachments a where a.id = p_id and a.status = 'checking';
  end if;
end;
$$;

-- The sender took a file out again before sending.
create function public.discard_my_support_upload(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.support_attachments a
  where a.id = p_id and a.uploaded_by = (select public.current_user_id()) and a.message_id is null;
$$;

-- Keys for support-files: only of sent files, for the ticket's customer or an
-- admin who may handle the ticket. Others are left out.
create function public.support_attachment_keys(p_ids uuid[])
returns table (id uuid, object_key text, file_name text, content_type text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
  v_categories text[] := private.my_ticket_categories();
begin
  if v_user is null then
    raise exception 'Sign in to open files.' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_ids), 0) not between 1 and 50 then
    raise exception 'Choose 1 to 50 files.' using errcode = '22023';
  end if;
  return query
  select a.id, a.object_key, a.file_name, a.content_type
  from private.support_attachments a
  join private.support_messages m on m.id = a.message_id
  join private.support_tickets t on t.id = m.ticket_id
  where a.id = any (p_ids) and a.status = 'ready'
    and (t.customer_id = v_user or t.category = any (v_categories));
end;
$$;

create function private.support_files_json(p_message_id bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'name', a.file_name, 'type', a.content_type, 'size', a.size_bytes) order by a.created_at, a.id), '[]'::jsonb)
  from private.support_attachments a where a.message_id = p_message_id;
$$;

-- 5. Writing messages ----------------------------------------------------------------------

-- Callers hold the ticket's row lock and have checked the caller and the ticket.
create function private.add_support_message(
  p_ticket_id bigint, p_side text, p_body text, p_files uuid[], p_client_key uuid
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
  v_body text := btrim(coalesce(p_body, ''), E' \t\r\n');
  v_files uuid[] := array(select distinct f from unnest(p_files) f where f is not null);
  v_id bigint;
  v_count integer;
begin
  if char_length(v_body) not between 1 and 4000 or p_client_key is null then
    raise exception 'Write a message of 1 to 4,000 characters.' using errcode = '22023';
  end if;
  if cardinality(v_files) > 3 then
    raise exception 'At most 3 files.' using errcode = '22023';
  end if;
  insert into private.support_messages (ticket_id, author_id, side, body, client_key)
  values (p_ticket_id, v_user, p_side, v_body, p_client_key)
  returning id into v_id;

  if cardinality(v_files) > 0 then
    update private.support_attachments a set message_id = v_id
    where a.id = any (v_files) and a.uploaded_by = v_user and a.status = 'ready' and a.message_id is null;
    get diagnostics v_count = row_count;
    if v_count <> cardinality(v_files) then
      raise exception 'A file is not ready.' using errcode = 'DW030';
    end if;
  end if;

  update private.support_tickets t set last_message_at = now() where t.id = p_ticket_id;
  insert into private.support_reads as r (ticket_id, reader_id, last_message_id) values (p_ticket_id, v_user, v_id)
  on conflict (ticket_id, reader_id) do update set last_message_id = greatest(r.last_message_id, excluded.last_message_id);
  return v_id;
end;
$$;

create function private.default_ticket_priority(p_category text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_category in ('payment', 'contact_unlock') then 'high' when p_category = 'general' then 'low' else 'medium' end;
$$;

-- True when there was something new to mark.
create function private.mark_ticket_read(p_ticket_id bigint, p_upto bigint)
returns boolean
language sql
security definer
set search_path = ''
as $$
  insert into private.support_reads as r (ticket_id, reader_id, last_message_id)
  select p_ticket_id, (select public.current_user_id()), max(m.id)
  from private.support_messages m where m.ticket_id = p_ticket_id and m.id <= p_upto
  having max(m.id) is not null
  on conflict (ticket_id, reader_id) do update set last_message_id = excluded.last_message_id
    where r.last_message_id < excluded.last_message_id
  returning true;
$$;

-- 6. Customer functions ----------------------------------------------------------------------

-- A suspended customer may write to support. Sending the same client key again
-- answers with the ticket it already made.
create function public.create_my_ticket(
  p_category text, p_subject text, p_body text, p_client_key uuid,
  p_payment_id uuid default null, p_worker_id uuid default null, p_attachment_ids uuid[] default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
  v_subject text := btrim(regexp_replace(coalesce(p_subject, ''), '\s+', ' ', 'g'));
  v_ticket private.support_tickets%rowtype;
begin
  if v_user is null then
    raise exception 'Sign in to contact support.' using errcode = '42501';
  end if;
  perform public.ensure_profile();
  if not exists (select 1 from public.profiles p where p.id = v_user and p.role = 'customer' and p.deleted_at is null) then
    raise exception 'Only customer accounts can open a ticket.' using errcode = 'DW004';
  end if;
  -- One at a time per customer, so the limits below hold.
  perform pg_advisory_xact_lock(hashtextextended('support_ticket:' || v_user, 0));
  select * into v_ticket from private.support_tickets t where t.opened_by = v_user and t.client_key = p_client_key;
  if found then
    return v_ticket.id;
  end if;

  if p_client_key is null or p_category is null or char_length(v_subject) not between 3 and 120
     or p_category not in ('payment', 'worker_complaint', 'account', 'technical', 'contact_unlock', 'general', 'refund') then
    raise exception 'Check the form.' using errcode = '22023';
  end if;
  if p_payment_id is not null and not exists (
    select 1 from public.payments y where y.id = p_payment_id and y.customer_id = v_user) then
    raise exception 'Payment not found.' using errcode = 'DW033';
  end if;
  if p_worker_id is not null and not exists (
    select 1 from public.contact_purchases cp where cp.worker_id = p_worker_id and cp.customer_id = v_user) then
    raise exception 'Worker not found.' using errcode = 'DW033';
  end if;
  if (select count(*) from private.support_tickets t
      where t.customer_id = v_user and t.status in ('open', 'in_progress', 'pending_customer')) >= 10 then
    raise exception 'You already have 10 open tickets.' using errcode = 'DW032';
  end if;
  if not private.consume_rate_limit('support_ticket', 5, interval '1 day') then
    raise exception 'Too many tickets today.' using errcode = 'PT429';
  end if;

  insert into private.support_tickets (customer_id, opened_by, category, subject, priority, payment_id, worker_id, client_key)
  values (v_user, v_user, p_category, v_subject, private.default_ticket_priority(p_category), p_payment_id, p_worker_id, p_client_key)
  returning * into v_ticket;
  perform private.add_support_message(v_ticket.id, 'customer', p_body, p_attachment_ids, p_client_key);
  perform private.log_ticket('ticket_created', v_ticket, jsonb_build_object('priority', v_ticket.priority));
  perform private.signal_support(v_user);
  return v_ticket.id;
end;
$$;

create function public.list_my_tickets(p_limit integer default 10, p_offset integer default 0)
returns table (
  id bigint, subject text, category text, status text, created_at timestamptz, last_message_at timestamptz,
  unread bigint, total_count bigint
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
    raise exception 'Sign in to view your tickets.' using errcode = '42501';
  end if;
  return query
  select t.id, t.subject, t.category, t.status, t.created_at, t.last_message_at,
    (select count(*) from private.support_messages m where m.ticket_id = t.id and m.side = 'support'
      and m.id > coalesce((select r.last_message_id from private.support_reads r
        where r.ticket_id = t.id and r.reader_id = v_user), 0)),
    count(*) over ()
  from private.support_tickets t
  where t.customer_id = v_user
  order by t.created_at desc, t.id desc
  limit least(greatest(coalesce(p_limit, 10), 1), 50)
  offset least(greatest(coalesce(p_offset, 0), 0), 10000);
end;
$$;

-- Tickets with a reply the customer has not read. 0 for a visitor.
create function public.my_unread_ticket_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from private.support_tickets t
  left join private.support_reads r on r.ticket_id = t.id and r.reader_id = t.customer_id
  where t.customer_id = (select public.current_user_id())
    and exists (select 1 from private.support_messages m
      where m.ticket_id = t.id and m.side = 'support' and m.id > coalesce(r.last_message_id, 0));
$$;

-- Everything the customer may see: never the priority, the assignee, an
-- admin's name or anything about notes. The newest 200 messages.
create function public.get_my_ticket(p_id bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
  v_ticket private.support_tickets%rowtype;
begin
  if v_user is null then
    raise exception 'Sign in to view your tickets.' using errcode = '42501';
  end if;
  select * into v_ticket from private.support_tickets t where t.id = p_id and t.customer_id = v_user;
  if not found then
    raise exception 'Ticket not found.' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'id', v_ticket.id, 'subject', v_ticket.subject, 'category', v_ticket.category, 'status', v_ticket.status,
    'created_at', v_ticket.created_at,
    'by_support', v_ticket.opened_by is distinct from v_ticket.customer_id,
    'can_reply', v_ticket.status <> 'closed'
      and (v_ticket.status <> 'resolved' or v_ticket.resolved_at > now() - interval '14 days'),
    'reply_until', case when v_ticket.status = 'resolved' then v_ticket.resolved_at + interval '14 days' end,
    'payment_id', v_ticket.payment_id,
    'worker_name', (select w.display_name from public.workers w where w.id = v_ticket.worker_id),
    'message_count', (select count(*) from private.support_messages m where m.ticket_id = v_ticket.id),
    'messages', (
      select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'side', x.side, 'body', x.body, 'created_at', x.created_at,
        'files', private.support_files_json(x.id)) order by x.id), '[]'::jsonb)
      from (select m.* from private.support_messages m where m.ticket_id = v_ticket.id order by m.id desc limit 200) x));
end;
$$;

create function public.reply_to_my_ticket(p_id bigint, p_body text, p_client_key uuid, p_attachment_ids uuid[] default null)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user text := (select public.current_user_id());
  v_ticket private.support_tickets%rowtype;
  v_status text;
  v_message bigint;
begin
  if v_user is null then
    raise exception 'Sign in to reply.' using errcode = '42501';
  end if;
  select * into v_ticket from private.support_tickets t where t.id = p_id and t.customer_id = v_user for update;
  if not found then
    raise exception 'Ticket not found.' using errcode = 'P0002';
  end if;
  select m.id into v_message from private.support_messages m where m.ticket_id = p_id and m.client_key = p_client_key;
  if found then
    return v_message;
  end if;
  if v_ticket.status = 'closed'
     or (v_ticket.status = 'resolved' and v_ticket.resolved_at <= now() - interval '14 days') then
    raise exception 'This ticket is closed.' using errcode = 'DW029';
  end if;
  if not private.consume_rate_limit('support_reply', 30, interval '1 hour') then
    raise exception 'Too many messages. Try again later.' using errcode = 'PT429';
  end if;

  v_message := private.add_support_message(p_id, 'customer', p_body, p_attachment_ids, p_client_key);
  v_status := case when v_ticket.status in ('pending_customer', 'resolved')
    then case when v_ticket.assignee_id is null then 'open' else 'in_progress' end else v_ticket.status end;
  if v_status <> v_ticket.status then
    update private.support_tickets t set status = v_status, resolved_at = null,
      reopened_count = t.reopened_count + case when v_ticket.status = 'resolved' then 1 else 0 end
    where t.id = p_id;
  end if;
  perform private.log_ticket(case when v_ticket.status = 'resolved' then 'ticket_reopened' else 'ticket_customer_replied' end,
    v_ticket, private.ticket_change('status', v_ticket.status, v_status));
  perform private.signal_support(v_user);
  return v_message;
end;
$$;

create function public.mark_my_ticket_read(p_id bigint, p_upto bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from private.support_tickets t
                 where t.id = p_id and t.customer_id = (select public.current_user_id())) then
    raise exception 'Ticket not found.' using errcode = 'P0002';
  end if;
  -- Admins see "Seen" under their reply.
  if private.mark_ticket_read(p_id, p_upto) then
    perform private.signal_support();
  end if;
end;
$$;

-- 7. Admin: reading ----------------------------------------------------------------------------

-- Matching tickets the caller may handle. The one place that filters, for the
-- list and its count.
--   p_state     a status, 'unfinished' (open, in progress, pending) or 'finished' (resolved, closed)
--   p_assignee  'me', 'none' or an admin's id
--   p_search    the ticket number, the subject, or the customer's name or email
create function private.find_tickets(
  p_search text, p_state text, p_category text, p_priority text, p_assignee text, p_sort text,
  p_limit integer, p_offset integer
)
returns table (id bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_categories text[] := private.require_support();
  v_me text := (select public.current_user_id());
  v_sort text := coalesce(nullif(p_sort, ''), 'newest');
  v_state text := nullif(p_state, '');
  v_statuses text[];
  v_assignee text := nullif(p_assignee, '');
  v_search text := nullif(btrim(p_search), '');
  v_pattern text := '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  v_number bigint := (regexp_match(v_search, '^#?(?:tk-?)?0*([0-9]{1,15})$', 'i'))[1]::bigint;
begin
  if v_sort not in ('newest', 'oldest') or char_length(v_search) > 80
     or v_state not in ('open', 'in_progress', 'pending_customer', 'resolved', 'closed', 'unfinished', 'finished')
     or nullif(p_priority, '') not in ('low', 'medium', 'high')
     or nullif(p_category, '') not in ('payment', 'worker_complaint', 'account', 'technical', 'contact_unlock', 'general', 'refund') then
    raise exception 'Unknown filter.' using errcode = '22023';
  end if;
  v_statuses := case v_state
    when 'unfinished' then array['open', 'in_progress', 'pending_customer']
    when 'finished' then array['resolved', 'closed']
    else array[v_state] end;
  if nullif(p_category, '') is not null then
    v_categories := array(select c from unnest(v_categories) c where c = p_category);
  end if;
  if v_assignee = 'me' then
    v_assignee := v_me;
  end if;

  return query
  select t.id from private.support_tickets t
  join public.profiles c on c.id = t.customer_id
  where t.category = any (v_categories)
    and t.customer_id <> v_me
    and (v_state is null or t.status = any (v_statuses))
    and (nullif(p_priority, '') is null or t.priority = p_priority)
    and (v_assignee is null or case when v_assignee = 'none' then t.assignee_id is null else t.assignee_id = v_assignee end)
    and (v_search is null or t.id = v_number or t.subject ilike v_pattern
      or c.full_name ilike v_pattern or c.email ilike v_pattern)
  order by
    case when v_sort = 'oldest' then t.created_at end,
    case when v_sort = 'oldest' then t.id end,
    t.created_at desc, t.id desc
  limit p_limit offset p_offset;
end;
$$;

-- total_count stops at 10,000 so it stays quick. customer_id needs 'customers',
-- because it opens the customer's page.
create function public.admin_list_tickets(
  p_search text default null, p_state text default null, p_category text default null, p_priority text default null,
  p_assignee text default null, p_sort text default null, p_limit integer default 7, p_offset integer default 0
)
returns table (
  id bigint, subject text, category text, priority text, status text, created_at timestamptz, last_message_at timestamptz,
  customer_id text, customer_name text, customer_image_url text, assignee_id text, assignee_name text,
  unread boolean, total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_total bigint;
  v_ids bigint[];
  v_me text := (select public.current_user_id());
  v_customers boolean := public.has_admin_permission('customers');
begin
  select count(*) into v_total
  from private.find_tickets(p_search, p_state, p_category, p_priority, p_assignee, null, 10000, 0);
  select array_agg(f.id order by f.place) into v_ids
  from private.find_tickets(p_search, p_state, p_category, p_priority, p_assignee, p_sort,
    least(greatest(coalesce(p_limit, 7), 1), 100), least(greatest(coalesce(p_offset, 0), 0), 10000))
    with ordinality f (id, place);
  return query
  select t.id, t.subject, t.category, t.priority, t.status, t.created_at, t.last_message_at,
    case when v_customers then c.id end, c.full_name, c.image_url, a.id, a.full_name,
    exists (select 1 from private.support_messages m where m.ticket_id = t.id and m.side = 'customer'
      and m.id > coalesce((select r.last_message_id from private.support_reads r
        where r.ticket_id = t.id and r.reader_id = v_me), 0)),
    v_total
  from private.support_tickets t
  join public.profiles c on c.id = t.customer_id
  left join public.profiles a on a.id = t.assignee_id
  where t.id = any (v_ids)
  order by array_position(v_ids, t.id);
end;
$$;

-- The figures, the tab counts and the admins to filter by, all for the tickets
-- the caller may handle. complaints is null when they are not among those.
create function public.admin_support_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_categories text[] := private.require_support();
  v_me text := (select public.current_user_id());
begin
  return (
    select jsonb_build_object(
      'total', count(*),
      'open', count(*) filter (where t.status = 'open'),
      'in_progress', count(*) filter (where t.status = 'in_progress'),
      'pending_customer', count(*) filter (where t.status = 'pending_customer'),
      'finished', count(*) filter (where t.status in ('resolved', 'closed')),
      'high', count(*) filter (where t.priority = 'high' and t.status in ('open', 'in_progress', 'pending_customer')),
      'complaints', case when 'worker_complaint' = any (v_categories)
        then count(*) filter (where t.category = 'worker_complaint') end,
      'created_now', count(*) filter (where t.created_at > now() - interval '30 days'),
      'created_before', count(*) filter (where t.created_at <= now() - interval '30 days' and t.created_at > now() - interval '60 days'),
      'finished_now', count(*) filter (where t.status in ('resolved', 'closed')
        and coalesce(t.resolved_at, t.closed_at) > now() - interval '30 days'),
      'finished_before', count(*) filter (where t.status in ('resolved', 'closed')
        and coalesce(t.resolved_at, t.closed_at) <= now() - interval '30 days'
        and coalesce(t.resolved_at, t.closed_at) > now() - interval '60 days'))
    from private.support_tickets t
    where t.category = any (v_categories) and t.customer_id <> v_me
  ) || jsonb_build_object('admins', (
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name) order by p.full_name, p.id), '[]'::jsonb)
    from public.profiles p
    where p.role in ('super_admin', 'admin', 'finance_admin') and p.disabled_at is null and p.deleted_at is null
      and exists (select 1 from unnest(v_categories) c where private.can_handle_ticket(p.role, c))));
end;
$$;

-- One ticket. The phone number and the link to the customer need 'customers';
-- anything about the payment beyond "one is linked" needs 'finance'.
create function public.admin_get_ticket(p_id bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_categories text[] := private.require_support();
  v_customers boolean := public.has_admin_permission('customers');
  v_finance boolean := public.has_admin_permission('finance');
  v_ticket private.support_tickets%rowtype;
begin
  select * into v_ticket from private.support_tickets t
  where t.id = p_id and t.category = any (v_categories) and t.customer_id <> (select public.current_user_id());
  if not found then
    raise exception 'Ticket not found.' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'id', v_ticket.id, 'subject', v_ticket.subject, 'category', v_ticket.category, 'priority', v_ticket.priority,
    'status', v_ticket.status, 'created_at', v_ticket.created_at, 'resolved_at', v_ticket.resolved_at,
    'closed_at', v_ticket.closed_at, 'reopened_count', v_ticket.reopened_count,
    'can_reopen', v_ticket.status = 'resolved' or (v_ticket.status = 'closed' and public.has_admin_permission('roles')),
    'opened_by_admin', (select p.full_name from public.profiles p
      where p.id = v_ticket.opened_by and v_ticket.opened_by <> v_ticket.customer_id),
    'customer', (
      select jsonb_build_object('id', case when v_customers then c.id end, 'name', c.full_name, 'email', c.email,
        'phone', case when v_customers then c.phone_e164 end, 'image_url', c.image_url)
      from public.profiles c where c.id = v_ticket.customer_id),
    'assignee', (select jsonb_build_object('id', a.id, 'name', a.full_name)
      from public.profiles a where a.id = v_ticket.assignee_id),
    'worker', (select jsonb_build_object('id', w.id, 'name', w.display_name)
      from public.workers w where w.id = v_ticket.worker_id),
    'payment_linked', v_ticket.payment_id is not null,
    'payment', case when v_finance then (
      select jsonb_build_object('id', y.id, 'amount_santim', y.amount_santim, 'status', y.status, 'mode', y.mode,
        'reference', y.provider_reference, 'created_at', y.created_at, 'worker_name', w.display_name,
        'issue', case when y.issue_resolved_at is null and y.status <> 'refunded' then y.issue end,
        'refunded_at', y.refunded_at,
        'has_contact', exists (select 1 from public.contact_purchases cp
          where cp.customer_id = y.customer_id and cp.worker_id = y.worker_id and cp.revoked_at is null))
      from public.payments y left join public.workers w on w.id = y.worker_id
      where y.id = v_ticket.payment_id) end,
    'customer_read', (select r.last_message_id from private.support_reads r
      where r.ticket_id = v_ticket.id and r.reader_id = v_ticket.customer_id),
    'message_count', (select count(*) from private.support_messages m where m.ticket_id = v_ticket.id),
    'messages', (
      select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'side', x.side, 'body', x.body, 'created_at', x.created_at,
        'author', case when x.side = 'support' then (select p.full_name from public.profiles p where p.id = x.author_id) end,
        'files', private.support_files_json(x.id)) order by x.id), '[]'::jsonb)
      from (select m.* from private.support_messages m where m.ticket_id = v_ticket.id order by m.id desc limit 200) x),
    'notes', (
      select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'body', x.body, 'created_at', x.created_at,
        'author', (select p.full_name from public.profiles p where p.id = x.author_id)) order by x.id), '[]'::jsonb)
      from (select n.* from private.support_notes n where n.ticket_id = v_ticket.id order by n.id desc limit 200) x));
end;
$$;

-- Active admins who can handle this ticket's category.
create function public.admin_list_ticket_handlers(p_id bigint)
returns table (id text, full_name text, role text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_categories text[] := private.require_support();
  v_ticket private.support_tickets%rowtype;
begin
  select * into v_ticket from private.support_tickets t
  where t.id = p_id and t.category = any (v_categories) and t.customer_id <> (select public.current_user_id());
  if not found then
    raise exception 'Ticket not found.' using errcode = 'P0002';
  end if;
  return query
  select p.id, p.full_name, p.role from public.profiles p
  where p.role in ('super_admin', 'admin', 'finance_admin') and p.disabled_at is null and p.deleted_at is null
    and p.id <> v_ticket.customer_id and private.can_handle_ticket(p.role, v_ticket.category)
  order by p.full_name, p.id;
end;
$$;

create function public.admin_mark_ticket_read(p_id bigint, p_upto bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.lock_ticket(p_id);
  perform private.mark_ticket_read(p_id, p_upto);
end;
$$;

-- 8. Admin: acting --------------------------------------------------------------------------------

create function private.ticket_change(p_field text, p_from text, p_to text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when p_from is distinct from p_to
    then jsonb_build_object('changes', jsonb_build_object(p_field, jsonb_build_object('from', p_from, 'to', p_to)))
    else '{}'::jsonb end;
$$;

create function public.admin_create_ticket(
  p_customer_id text, p_category text, p_subject text, p_body text, p_client_key uuid,
  p_priority text default null, p_attachment_ids uuid[] default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me text := (select public.current_user_id());
  v_subject text := btrim(regexp_replace(coalesce(p_subject, ''), '\s+', ' ', 'g'));
  v_ticket private.support_tickets%rowtype;
begin
  -- Checks 'customers', and that this is a customer who was not deleted. Its row
  -- lock also makes two clicks wait for each other.
  perform private.lock_customer(p_customer_id);
  select * into v_ticket from private.support_tickets t where t.opened_by = v_me and t.client_key = p_client_key;
  if found then
    return v_ticket.id;
  end if;
  if p_client_key is null or p_category is null or char_length(v_subject) not between 3 and 120
     or p_category not in ('payment', 'worker_complaint', 'account', 'technical', 'contact_unlock', 'general', 'refund')
     or nullif(p_priority, '') not in ('low', 'medium', 'high') then
    raise exception 'Check the form.' using errcode = '22023';
  end if;
  if not private.consume_rate_limit('support_admin', 120, interval '1 hour') then
    raise exception 'Too many messages. Try again later.' using errcode = 'PT429';
  end if;
  insert into private.support_tickets (customer_id, opened_by, category, subject, priority, client_key)
  values (p_customer_id, v_me, p_category, v_subject,
    coalesce(nullif(p_priority, ''), private.default_ticket_priority(p_category)), p_client_key)
  returning * into v_ticket;
  perform private.add_support_message(v_ticket.id, 'support', p_body, p_attachment_ids, p_client_key);
  perform private.log_ticket('ticket_created', v_ticket, jsonb_build_object('priority', v_ticket.priority));
  perform private.signal_support(p_customer_id);
  return v_ticket.id;
end;
$$;

-- The first reply moves an open ticket to in progress.
create function public.admin_reply_to_ticket(p_id bigint, p_body text, p_client_key uuid, p_attachment_ids uuid[] default null)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket private.support_tickets%rowtype := private.lock_ticket(p_id);
  v_status text := case when v_ticket.status = 'open' then 'in_progress' else v_ticket.status end;
  v_message bigint;
begin
  select m.id into v_message from private.support_messages m where m.ticket_id = p_id and m.client_key = p_client_key;
  if found then
    return v_message;
  end if;
  perform private.refuse_if_ticket_closed(v_ticket.status);
  if not private.consume_rate_limit('support_admin', 120, interval '1 hour') then
    raise exception 'Too many messages. Try again later.' using errcode = 'PT429';
  end if;
  v_message := private.add_support_message(p_id, 'support', p_body, p_attachment_ids, p_client_key);
  if v_status <> v_ticket.status then
    update private.support_tickets t set status = v_status where t.id = p_id;
  end if;
  perform private.log_ticket('ticket_replied', v_ticket, private.ticket_change('status', v_ticket.status, v_status));
  perform private.signal_support(v_ticket.customer_id);
  return v_message;
end;
$$;

create function public.admin_add_ticket_note(p_id bigint, p_body text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket private.support_tickets%rowtype := private.lock_ticket(p_id);
  v_body text := btrim(coalesce(p_body, ''), E' \t\r\n');
  v_note bigint;
begin
  perform private.refuse_if_ticket_closed(v_ticket.status);
  if char_length(v_body) not between 1 and 2000 then
    raise exception 'Write a note of 1 to 2,000 characters.' using errcode = '22023';
  end if;
  if not private.consume_rate_limit('support_admin', 120, interval '1 hour') then
    raise exception 'Too many messages. Try again later.' using errcode = 'PT429';
  end if;
  insert into private.support_notes (ticket_id, author_id, body)
  values (p_id, (select public.current_user_id()), v_body) returning id into v_note;
  perform private.log_ticket('ticket_note_added', v_ticket);
  perform private.signal_support();
  return v_note;
end;
$$;

-- null unassigns.
create function public.admin_assign_ticket(p_id bigint, p_admin_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket private.support_tickets%rowtype := private.lock_ticket(p_id);
  v_admin text := nullif(p_admin_id, '');
begin
  perform private.refuse_if_ticket_closed(v_ticket.status);
  if v_admin is not distinct from v_ticket.assignee_id then
    return;
  end if;
  if v_admin is not null then
    -- Locked, so their role cannot change at the same moment.
    perform 1 from public.profiles p
    where p.id = v_admin and p.disabled_at is null and p.deleted_at is null and p.id <> v_ticket.customer_id
      and p.role in ('super_admin', 'admin', 'finance_admin') and private.can_handle_ticket(p.role, v_ticket.category)
    for share;
    if not found then
      raise exception 'This admin cannot handle this ticket.' using errcode = 'DW031';
    end if;
  end if;
  update private.support_tickets t set assignee_id = v_admin where t.id = p_id;
  perform private.log_ticket('ticket_assigned', v_ticket, jsonb_build_object('assignee', v_admin));
  perform private.signal_support();
end;
$$;

create function public.admin_set_ticket_priority(p_id bigint, p_priority text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket private.support_tickets%rowtype := private.lock_ticket(p_id);
begin
  perform private.refuse_if_ticket_closed(v_ticket.status);
  if p_priority is null or p_priority not in ('low', 'medium', 'high') then
    raise exception 'Unknown priority.' using errcode = '22023';
  end if;
  if p_priority = v_ticket.priority then
    return;
  end if;
  update private.support_tickets t set priority = p_priority where t.id = p_id;
  perform private.log_ticket('ticket_priority_changed', v_ticket, private.ticket_change('priority', v_ticket.priority, p_priority));
  perform private.signal_support();
end;
$$;

-- Needs 'customers': it decides whether finance admins see the ticket.
create function public.admin_set_ticket_category(p_id bigint, p_category text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket private.support_tickets%rowtype;
  v_keep boolean;
begin
  perform private.require_permission('customers');
  v_ticket := private.lock_ticket(p_id);
  perform private.refuse_if_ticket_closed(v_ticket.status);
  if p_category is null
     or p_category not in ('payment', 'worker_complaint', 'account', 'technical', 'contact_unlock', 'general', 'refund') then
    raise exception 'Unknown category.' using errcode = '22023';
  end if;
  if p_category = v_ticket.category then
    return;
  end if;
  v_keep := exists (select 1 from public.profiles p
    where p.id = v_ticket.assignee_id and private.can_handle_ticket(p.role, p_category));
  update private.support_tickets t
  set category = p_category, assignee_id = case when v_keep then t.assignee_id end
  where t.id = p_id;
  perform private.log_ticket('ticket_category_changed', v_ticket,
    private.ticket_change('category', v_ticket.category, p_category) || jsonb_build_object('category', p_category));
  perform private.signal_support(v_ticket.customer_id);
end;
$$;

create function public.admin_set_ticket_status(p_id bigint, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket private.support_tickets%rowtype := private.lock_ticket(p_id);
  v_from text := v_ticket.status;
  v_reopen boolean := v_from in ('resolved', 'closed') and p_status in ('open', 'in_progress');
begin
  if p_status is null or p_status not in ('open', 'in_progress', 'pending_customer', 'resolved', 'closed') then
    raise exception 'Unknown status.' using errcode = '22023';
  end if;
  if p_status = v_from then
    return;
  end if;
  if not (case v_from
    when 'open' then p_status in ('in_progress', 'pending_customer', 'resolved', 'closed')
    when 'in_progress' then p_status in ('pending_customer', 'resolved', 'closed')
    when 'pending_customer' then p_status in ('open', 'in_progress', 'resolved', 'closed')
    when 'resolved' then p_status in ('open', 'in_progress', 'closed')
    else p_status = 'open'
  end) then
    raise exception 'This change is not allowed.' using errcode = 'DW029';
  end if;
  if v_from = 'closed' then
    perform private.require_permission('roles');
  end if;

  update private.support_tickets t set
    status = p_status,
    resolved_at = case when p_status = 'resolved' then now() when p_status = 'closed' then t.resolved_at end,
    closed_at = case when p_status = 'closed' then now() end,
    reopened_count = t.reopened_count + case when v_reopen then 1 else 0 end
  where t.id = p_id;
  perform private.log_ticket(case when v_reopen then 'ticket_reopened' else 'ticket_status_changed' end,
    v_ticket, private.ticket_change('status', v_from, p_status));
  perform private.signal_support(v_ticket.customer_id);
end;
$$;

-- Links one of the customer's payments for finance to look into, or null for
-- none. Changes nothing about the payment.
create function public.admin_link_ticket_payment(p_id bigint, p_payment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket private.support_tickets%rowtype;
begin
  perform private.require_permission('finance');
  v_ticket := private.lock_ticket(p_id);
  perform private.refuse_if_ticket_closed(v_ticket.status);
  if p_payment_id is not distinct from v_ticket.payment_id then
    return;
  end if;
  if p_payment_id is not null and not exists (
    select 1 from public.payments y where y.id = p_payment_id and y.customer_id = v_ticket.customer_id) then
    raise exception 'Payment not found.' using errcode = 'DW033';
  end if;
  update private.support_tickets t set payment_id = p_payment_id where t.id = p_id;
  perform private.log_ticket('ticket_payment_linked', v_ticket, jsonb_build_object('linked', p_payment_id is not null));
  perform private.signal_support(v_ticket.customer_id);
end;
$$;

-- The customer's payments to choose from. Finance has no access to the customer's own page.
create function public.admin_list_ticket_payments(p_id bigint)
returns table (payment_id uuid, created_at timestamptz, amount_santim integer, status text, worker_name text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_customer text;
begin
  perform private.require_permission('finance');
  select t.customer_id into v_customer from private.support_tickets t
  where t.id = p_id and t.category = any (private.my_ticket_categories()) and t.customer_id <> (select public.current_user_id());
  if not found then
    raise exception 'Ticket not found.' using errcode = 'P0002';
  end if;
  return query
  select y.id, y.created_at, y.amount_santim, y.status, w.display_name
  from public.payments y left join public.workers w on w.id = y.worker_id
  where y.customer_id = v_customer
  order by y.created_at desc, y.id limit 50;
end;
$$;

-- An admin who may no longer handle a ticket does not keep it.
create function private.support_unassign()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket private.support_tickets%rowtype;
begin
  for v_ticket in
    update private.support_tickets t set assignee_id = null
    where t.assignee_id = new.id
      and (new.disabled_at is not null or new.deleted_at is not null or not private.can_handle_ticket(new.role, t.category))
    returning t.*
  loop
    perform private.log_ticket('ticket_assigned', v_ticket, jsonb_build_object('assignee', null));
  end loop;
  return null;
end;
$$;
create trigger profiles_support_unassign
  after update of role, disabled_at, deleted_at on public.profiles
  for each row
  when (old.role is distinct from new.role or old.disabled_at is distinct from new.disabled_at
    or old.deleted_at is distinct from new.deleted_at)
  execute function private.support_unassign();

-- 9. Clean-up ---------------------------------------------------------------------------------------

create function private.support_housekeeping()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket private.support_tickets%rowtype;
begin
  for v_ticket in
    update private.support_tickets t set status = 'closed', closed_at = now()
    where t.status = 'resolved' and t.resolved_at <= now() - interval '14 days'
    returning t.*
  loop
    perform private.log_ticket('ticket_status_changed', v_ticket, private.ticket_change('status', 'resolved', 'closed'));
  end loop;
  -- Messages, notes, reads and files go with the ticket; the file deletes are queued by a trigger.
  delete from private.support_tickets t where t.status = 'closed' and t.closed_at < now() - interval '12 months';
  delete from private.support_attachments a where a.message_id is null and a.created_at < now() - interval '24 hours';
end;
$$;

select cron.schedule(
  'support-housekeeping',
  '17 23 * * *',
  $cron$ select private.support_housekeeping(); $cron$
);

-- 10. Audit log ---------------------------------------------------------------------------------------

-- The 0021 version, plus support for those who handle every ticket. A finance
-- admin reads a ticket's history on the ticket.
create or replace function private.my_audit_areas()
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
    case when public.has_admin_permission('settings') then 'system' end,
    case when public.has_admin_permission('customers') then 'support' end
  ], null);
$$;

-- The 0022 version, plus the support actions.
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
    when p_action in ('admin_create_ticket', 'admin_reply_to_ticket', 'admin_add_ticket_note', 'admin_assign_ticket',
      'admin_set_ticket_priority', 'admin_set_ticket_category', 'admin_set_ticket_status', 'admin_link_ticket_payment') then 'support'
    when p_action in ('open_page', 'admin_export_audit_events') then 'security'
  end;
$$;

-- The 0017 version, plus: a deleted customer's tickets and unsent files go too.
create or replace function public.sync_clerk_user(
  p_event text,
  p_id text,
  p_email text,
  p_full_name text,
  p_updated_at bigint,
  p_image_url text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := nullif(left(lower(btrim(coalesce(p_email, ''))), 320), '');
  v_name text := left(btrim(coalesce(p_full_name, '')), 80);
  v_image text := case
    when char_length(p_image_url) <= 500 and p_image_url like 'https://img.clerk.com/%' then p_image_url
  end;
begin
  if p_id is null or p_id !~ '^user_[A-Za-z0-9]+$' then
    raise exception 'Invalid Clerk user id.' using errcode = '22023';
  end if;

  if p_event = 'deleted' then
    -- Keep the row (a tombstone if it never existed) so a late created or
    -- updated event cannot bring the account back. Purchases and payments
    -- stay; everything personal goes.
    insert into public.profiles (id, deleted_at)
    values (p_id, now())
    on conflict (id) do update set
      deleted_at      = coalesce(public.profiles.deleted_at, now()),
      full_name       = '',
      email           = null,
      phone_e164      = null,
      image_url       = null,
      disabled_reason = null;
    delete from public.customer_notes n where n.customer_id = p_id;
    delete from public.customer_messages m where m.customer_id = p_id;
    delete from private.support_tickets t where t.customer_id = p_id;
    delete from private.support_attachments a where a.uploaded_by = p_id and a.message_id is null;
    return;
  end if;

  if p_event not in ('created', 'updated') then
    raise exception 'Unknown event.' using errcode = '22023';
  end if;

  insert into public.profiles (id, email, full_name, clerk_updated_at, image_url)
  values (p_id, v_email, v_name, p_updated_at, v_image)
  on conflict (id) do update set
    email            = excluded.email,
    full_name        = case when public.profiles.full_name = ''
                            then excluded.full_name
                            else public.profiles.full_name end,
    image_url        = excluded.image_url,
    clerk_updated_at = excluded.clerk_updated_at
  where public.profiles.deleted_at is null
    and (
      public.profiles.clerk_updated_at is null
      or (excluded.clerk_updated_at is not null
          and excluded.clerk_updated_at > public.profiles.clerk_updated_at)
    );
end;
$$;

-- 11. Notifications ------------------------------------------------------------------------------------

alter table private.notifications drop constraint notifications_category_check;
alter table private.notifications add constraint notifications_category_check
  check (category in ('system', 'payments', 'workers', 'customers', 'security', 'support'));
-- Who may see a support notification depends on the ticket as it is now. It goes with the ticket.
alter table private.notifications add column ticket_id bigint references private.support_tickets (id) on delete cascade;
create index notifications_ticket_idx on private.notifications (ticket_id) where ticket_id is not null;
alter table private.notifications add constraint notifications_support_has_ticket
  check ((category = 'support') = (ticket_id is not null));

alter table private.notification_preferences add column support boolean not null default true;

-- The 0022 version, plus support. A new ticket is as urgent as the ticket itself.
create or replace function private.notification_rule(p_kind text, p_details jsonb)
returns table (category text, priority text)
language sql
immutable
set search_path = ''
as $$
  select r.category, case when p_kind = 'ticket_created' and p_details ->> 'priority' = 'high' then 'high' else r.priority end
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
    ('admin_turned_off', 'security', 'high'),
    ('ticket_created', 'support', 'normal'),
    ('ticket_customer_replied', 'support', 'normal'),
    ('ticket_assigned', 'support', 'normal'),
    ('ticket_reopened', 'support', 'high')
  ) as r (kind, category, priority)
  where r.kind = p_kind
    -- These two only when the worker is now waiting for verification.
    and (p_kind not in ('worker_created', 'worker_status_changed') or p_details ->> 'status' = 'pending');
$$;

create or replace function private.my_notification_categories()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(c), '{}')
  from unnest(array['system', 'payments', 'workers', 'customers', 'security', 'support']) c
  where case when c = 'support' then cardinality(private.my_ticket_categories()) > 0
    else public.has_admin_permission(private.notification_permission(c)) end;
$$;

-- A support notification is the caller's only while they may handle the ticket.
create function private.notification_open_to_me(p_ticket_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_ticket_id is null or exists (
    select 1 from private.support_tickets t
    where t.id = p_ticket_id and t.category = any ((select private.my_ticket_categories())::text[])
      and t.customer_id <> (select public.current_user_id()));
$$;

-- The 0022 version, plus support.
create or replace function private.create_notification(p_event private.audit_events, p_signal boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rule record;
  v_id bigint;
  v_admin text;
  v_ticket private.support_tickets%rowtype;
  v_hour text := to_char(p_event.occurred_at at time zone 'UTC', 'YYYYMMDDHH24');
begin
  if p_event.details ->> 'backfilled' = 'true' then
    return;
  end if;
  select * into v_rule from private.notification_rule(p_event.kind, p_event.details);
  if not found then
    return;
  end if;

  if v_rule.category = 'support' then
    select * into v_ticket from private.support_tickets t where t.id = (p_event.details ->> 'ticket')::bigint;
    if not found or (p_event.kind = 'ticket_assigned' and v_ticket.assignee_id is null) then
      return;
    end if;
  end if;

  insert into private.notifications (event_id, category, kind, priority, occurred_at, ticket_id, dedupe_key)
  values (p_event.id, v_rule.category, p_event.kind, v_rule.priority, p_event.occurred_at, v_ticket.id,
    case
      when p_event.kind = 'ticket_customer_replied' then concat_ws(':', p_event.kind, v_ticket.id, v_hour)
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
      and case when v_rule.category = 'support'
        then private.can_handle_ticket(p.role, v_ticket.category) and p.id <> v_ticket.customer_id
          -- A new ticket goes to everyone who can handle it, the rest to its assignee when it has one.
          and (p_event.kind = 'ticket_created' or v_ticket.assignee_id is null or p.id = v_ticket.assignee_id)
        else private.role_has_permission(p.role, private.notification_permission(v_rule.category)) end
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
        when 'support' then coalesce(f.support, true)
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

create or replace function private.find_notifications(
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
     or nullif(p_category, '') not in ('system', 'payments', 'workers', 'customers', 'security', 'support')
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
    and private.notification_open_to_me(n.ticket_id)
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

create or replace function public.admin_get_notification(p_id bigint)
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
  if v_row is null or not exists (
    select 1 from private.notifications n where n.id = p_id and private.notification_open_to_me(n.ticket_id)) then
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
      from public.profiles s where s.id = v_row ->> 'profile_id'),
    'ticket', (
      select jsonb_build_object('id', t.id, 'status', t.status, 'priority', t.priority, 'category', t.category)
      from private.support_tickets t join private.notifications n on n.ticket_id = t.id where n.id = p_id));
end;
$$;

create or replace function public.admin_notification_overview()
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
        and private.notification_open_to_me(n.ticket_id)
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

create or replace function public.admin_mark_notifications_read(p_ids bigint[], p_read boolean default true)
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
  where r.admin_id = v_me and n.id = any (p_ids) and n.category = any (private.my_notification_categories())
    and private.notification_open_to_me(n.ticket_id);
  if v_mine <> (select count(distinct x) from unnest(p_ids) x) then
    raise exception 'Notification not found.' using errcode = 'P0002';
  end if;
  update private.notification_receipts r
  set read_at = case when p_read then now() end
  where r.admin_id = v_me and r.notification_id = any (p_ids) and (r.read_at is null) = p_read;
end;
$$;

create or replace function public.admin_mark_all_notifications_read(p_upto bigint, p_category text default null)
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
    and n.id <= p_upto and n.category = any (v_categories) and private.notification_open_to_me(n.ticket_id)
    and (nullif(p_category, '') is null or n.category = p_category);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.admin_archive_notification(p_id bigint, p_archived boolean default true)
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
  where n.id = r.notification_id and r.admin_id = v_me and n.id = p_id and n.category = any (v_categories)
    and private.notification_open_to_me(n.ticket_id);
  if not found then
    raise exception 'Notification not found.' using errcode = 'P0002';
  end if;
end;
$$;

drop function public.admin_get_notification_preferences();
create function public.admin_get_notification_preferences()
returns table (system boolean, payments boolean, workers boolean, customers boolean, support boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me text := private.require_admin();
begin
  return query
  select coalesce(f.system, true), coalesce(f.payments, true), coalesce(f.workers, true), coalesce(f.customers, true),
    coalesce(f.support, true)
  from (select 1) one
  left join private.notification_preferences f on f.admin_id = v_me;
end;
$$;

-- p_support is optional, so the website that is live today keeps working until
-- the new one is deployed.
drop function public.admin_save_notification_preferences(boolean, boolean, boolean, boolean);
create function public.admin_save_notification_preferences(
  p_system boolean, p_payments boolean, p_workers boolean, p_customers boolean,
  p_support boolean default null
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
    || private.audit_change('customers', v_old.customers, p_customers)
    || private.audit_change('support', v_old.support, coalesce(p_support, v_old.support));
  if v_changes = '{}'::jsonb then
    return;
  end if;
  update private.notification_preferences f
  set system = p_system, payments = p_payments, workers = p_workers, customers = p_customers,
    support = coalesce(p_support, f.support)
  where f.admin_id = v_me;
  perform private.log_event('settings', 'notification_preferences_changed', p_details => jsonb_build_object(
    'changed', (select jsonb_agg(k) from jsonb_object_keys(v_changes) k), 'changes', v_changes));
end;
$$;

-- 12. Live signal --------------------------------------------------------------------------------------

-- No insert policies, so a browser cannot send.
create policy "support admins receive the support signal"
  on realtime.messages for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) = 'support-admin'
    and ((select public.has_admin_permission('customers')) or (select public.has_admin_permission('finance')))
  );
create policy "customers receive their own support signal"
  on realtime.messages for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) = 'support-customer:' || (select public.current_user_id())
  );

-- 13. Who may call what --------------------------------------------------------------------------------

do $$
declare
  v_fn regprocedure;
begin
  for v_fn in
    select p.oid::regprocedure from pg_catalog.pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in (
      'start_support_upload', 'claim_my_support_upload', 'discard_my_support_upload', 'support_attachment_keys',
      'create_my_ticket', 'list_my_tickets', 'my_unread_ticket_count', 'get_my_ticket', 'reply_to_my_ticket', 'mark_my_ticket_read',
      'admin_list_tickets', 'admin_support_overview', 'admin_get_ticket', 'admin_list_ticket_handlers', 'admin_mark_ticket_read',
      'admin_create_ticket', 'admin_reply_to_ticket', 'admin_add_ticket_note', 'admin_assign_ticket', 'admin_set_ticket_priority',
      'admin_set_ticket_category', 'admin_set_ticket_status', 'admin_link_ticket_payment', 'admin_list_ticket_payments',
      'admin_get_notification_preferences', 'admin_save_notification_preferences')
  loop
    execute format('revoke execute on function %s from public, anon', v_fn);
    execute format('grant execute on function %s to authenticated', v_fn);
  end loop;

  revoke execute on function public.finish_support_upload(uuid, boolean) from public, anon, authenticated;
  grant execute on function public.finish_support_upload(uuid, boolean) to service_role;

  for v_fn in
    select p.oid::regprocedure from pg_catalog.pg_proc p
    where p.pronamespace = 'private'::regnamespace and p.proname in (
      'can_handle_ticket', 'my_ticket_categories', 'require_support', 'lock_ticket', 'refuse_if_ticket_closed', 'log_ticket',
      'signal_support', 'enqueue_support_file_delete', 'support_attachments_cleanup', 'support_files_json', 'add_support_message',
      'default_ticket_priority', 'mark_ticket_read', 'find_tickets', 'ticket_change', 'support_unassign', 'support_housekeeping',
      'notification_open_to_me')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated, service_role', v_fn);
  end loop;
end;
$$;
