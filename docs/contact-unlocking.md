# Contact unlocking

Customers pay once per worker to see that worker's phone number. No payment
provider has been chosen yet, so the flow currently ends at **"Payments are
not available yet"**. Nothing simulates a successful payment.

All the rules are in Postgres
(`supabase/migrations/0002_workers_and_contact_unlocking.sql`), so the mobile
app gets the same behaviour by calling the same functions.

## Flow today

1. Customer opens `/workers/[id]`. The contact panel asks the database what to
   show (`get_worker_contact`).
2. Customer selects **Unlock Contact**.
3. Signed out: they go to `/login?next=/workers/[id]#contact` and come back
   to the same worker after logging in (or signing up).
4. Signed in: the Server Action calls `start_contact_unlock`, which checks
   the rate limit, the worker, and existing purchases, reads the price from
   `workers`, and answers `payments_unavailable`. No payment row is created.
5. Steps 5 to 7 (provider verifies payment, purchase recorded, number shown)
   come with the payment integration (build step 8).

Demo workers (development only) are not in the database. Unlocking one says
"This is a demo profile".

## Tables

| Table | Holds | Who can read | Who can write |
|---|---|---|---|
| `categories` | Worker categories (seeded with the initial 8) | Everyone (active ones); admins all | Admins |
| `workers` | Public profile, price in santim, `is_listed`, consent date. **No phone.** | Everyone (listed workers, public columns only); admins all | Admins |
| `worker_contacts` | Phone number (E.164) | Admins, and customers with a `contact_purchases` row for that worker | Admins |
| `payments` | One row per provider checkout; `unique (provider, provider_reference)` | The customer it belongs to; admins | Server-side payment code only (step 8) |
| `contact_purchases` | Access to one contact; at most one live (not revoked) row per `(customer_id, worker_id)` (migration 0007) | The customer it belongs to; admins | Server-side payment code only (step 8) |
| `private.rate_limit_counters` | Per-account counters | Nobody (definer function only) | `private.consume_rate_limit` |

A worker can only be listed once an admin has recorded consent
(`consent_recorded_at`). Hiding a worker (`is_listed = false`) removes them
from public pages but keeps access for customers who already bought the
contact.

## Functions (callable by signed-in customers)

| Function | Returns | Notes |
|---|---|---|
| `start_contact_unlock(p_worker_id)` | `status`, `price_santim` | `payments_unavailable`, `already_unlocked`, `not_available`, `rate_limited`, `account_disabled` (an admin disabled the account, 0006). 20 attempts per account per hour. |
| `get_worker_contact(p_worker_id)` | `status`, `phone_e164` | `unlocked`, `locked`, `missing`, `rate_limited`. 300 reads per account per hour. Runs as the caller, so `worker_contacts` RLS decides. |
| `has_contact_access(p_worker_id)` | boolean | Used by the RLS policy. |

Both RPCs raise `42501` for signed-out callers; anonymous callers have no
execute permission at all.

The read limit counts calls through `get_worker_contact`. A customer reading
`worker_contacts` directly through the API bypasses that counter, but RLS
still returns only the contacts they bought, so it cannot reveal anything new.

## Rules kept

- Phone numbers are never cached, never in demo data, never in public queries.
- The price comes from `workers.unlock_price_santim` on the server; the
  browser sends only the worker id.
- Money is integer santim (`integer` columns with `check (> 0)`).
- Refunds (migration 0007, decided 2026-12-05): an admin records a refund on
  `/admin/payments/[id]` and chooses per refund whether it removes access
  (off by default). Removing access sets `contact_purchases.revoked_at`;
  `has_contact_access`, `get_worker_contact`, `list_my_contacts` and
  `start_contact_unlock` all ignore revoked purchases, so the customer can
  buy the contact again. See `docs/admin.md`.

## To do in build step 8 (payment integration)

- Refuse to create a payment for a disabled account (`profiles.disabled_at`),
  as `start_contact_unlock` already does.
- In `start_contact_unlock`: insert a `pending` payment at the server-decided
  price and return the provider's checkout details instead of
  `payments_unavailable`.
- A webhook handler (Edge Function, so it can use server credentials outside
  this app) that verifies the event with the provider, marks the payment
  `succeeded` and inserts the `contact_purchases` row, both in one
  transaction. The unique constraints make repeated webhooks harmless.
  Insert the purchase with
  `on conflict (customer_id, worker_id) where revoked_at is null do nothing`
  (the live-purchase index from migration 0007).
- Refunds through the provider: call the provider's refund API first, then
  `admin_record_refund` to record it. Until then the admin pays back outside
  the app and only records it.
- Receipts and admin alerts go through an outbox table, not inline.

## Testing the database rules

The migrations were checked against PGlite (Postgres 17) with a stub `auth`
schema: anonymous access, purchase-gated reads, other customers, admins,
duplicate references, duplicate purchases, refunds, hidden workers, consent
and rate-limit windows. Re-run equivalent checks against a Supabase branch or
local stack before applying to production.
