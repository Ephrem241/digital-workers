# Contact unlocking

Customers pay once per worker to see that worker's phone number. No payment
provider has been chosen yet, so the flow currently ends at **"Payments are
not available yet"**. Nothing simulates a successful payment.

All the rules are in Postgres
(`supabase/migrations/0002_workers_and_contact_unlocking.sql` and
`0013_checkout.sql`), so the mobile app gets the same behaviour by calling the
same functions.

## Flow today

1. Customer opens `/workers/[id]`. The contact panel asks the database what to
   show (`get_worker_contact`).
2. Customer selects **Unlock Contact**.
3. Signed out: they go to `/login?next=/workers/[id]#contact` and come back
   to the same worker after logging in (or signing up).
4. Signed in: they go to `/account/checkout/[workerId]`. `get_checkout`
   reads the price, existing access and any open payment. With no row enabled
   in `payment_providers` it answers `payments_unavailable`, and Pay Now stays
   disabled. No payment row is created.
5. `/account/checkout/result/[paymentId]` shows what happened to one payment,
   read from the stored row and never from the URL. No customer reaches it
   until a provider creates payments.

Demo workers (development only) are not in the database, so they have no
checkout.

## Checkout rules (migration 0013)

| Function | Who calls it | What it does |
|---|---|---|
| `get_checkout(p_worker_id)` | Signed-in customer | Reads the worker, price and status for the page. |
| `create_contact_payment(p_worker_id, p_provider, p_expected_santim)` | Signed-in customer | Creates one `pending` payment at the server's price. Refuses a changed price, an owned contact, a disabled account and a disabled provider; returns the open payment instead of creating a second. |
| `record_verified_payment(...)` | `service_role` only | The only way money becomes access. Checks amount, ETB, mode (test or live) and the provider's transaction id, then grants access once. A repeated event changes nothing. |
| `close_unpaid_payment(...)` | `service_role` only | Marks a pending payment `failed` or `cancelled`, so the customer can try again. |

A verified payment that does not match, or that did not give access, keeps the
reason in `payments.issue`. The customer sees "We're checking this payment";
admins see "Needs review" on `/admin/payments`. Recording a refund, or settling
it with a note (0018), closes it.

## Tables

| Table | Holds | Who can read | Who can write |
|---|---|---|---|
| `categories` | Worker categories (seeded with the initial 8) | Everyone (active ones); admins all | Admins |
| `workers` | Public profile, price in santim, `is_listed`, consent date. **No phone.** | Everyone (listed workers, public columns only); admins all | Admins |
| `worker_contacts` | Phone number (E.164) | Admins, and customers with a `contact_purchases` row for that worker | Admins |
| `payments` | One row per provider checkout; `unique (provider, provider_reference)` | The customer it belongs to; admins | Database functions only (0018) |
| `contact_purchases` | Access to one contact; at most one live (not revoked) row per `(customer_id, worker_id)` (migration 0007) | The customer it belongs to; admins | Database functions only (0018) |
| `private.payment_events` | Provider events: id, type, result, times received. Never the payload (0018) | Nobody directly; `finance` admins through `admin_payment_history` | `begin_payment_event`, `finish_payment_event` |
| `private.payment_issue_resolutions` | Notes on settled payment issues (0018) | Nobody directly; `finance` admins through `admin_get_payment` | `admin_resolve_payment_issue` |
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

The database, the webhook flow and the hourly check of pending payments are
ready ([spec 0014](specs/0014-admin-transactions.md)), but no provider is
connected. To add one:

1. Write `supabase/functions/_shared/payments/<code>.ts`, implementing
   `PaymentProvider` from `provider.ts`: `readWebhook` checks the signature on
   the raw body, and `verifyPayment` asks the provider's API. Add it to
   `registry.ts`. Its keys are Edge Function secrets.
2. Add its row to `payment_providers` in `test` mode, not enabled.
3. Write an Edge Function that calls `create_contact_payment`, starts the
   payment with the provider and returns its checkout address. Then enable Pay
   Now.
4. Deploy `payment-webhook` and `outbox-worker`, and give the provider the
   address `/functions/v1/payment-webhook/<code>`.
5. Pass real test payments: paid, failed, cancelled, wrong amount, and the same
   event twice. Only then enable the row.

`process.ts` is shared by the webhook and the hourly check. It never uses the
status or amount in a webhook: `verifyPayment` decides, and
`record_verified_payment` checks the amount, currency, mode and duplicates.

Still to build with the provider:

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
