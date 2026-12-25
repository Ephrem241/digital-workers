# 0014 · Admin transactions and payment management

**Date**: 2026-12-24
**Status**: Done

## Goal
A Finance Admin or Super Admin sees real payment figures and trends, finds
and exports any transaction, reads its full history, and settles problems.
The database protects every financial record, and a payment provider can be
plugged in later without changing these rules.

Design: `design/pc/Digital Workers Payment Dashboard.png`.

## Decisions

User choices (2026-12-24):
- **No provider yet.** Build only provider-neutral work. No provider code,
  name, logo or row in `payment_providers`. Until one is live, the pages show
  zeros and empty states.
- **Refunds keep one step.** One finance admin records a full refund with a
  reason; it is audited. The access choice per refund stays (2026-12-05).
- **Payments before the customer pages.** Migration 0017 (spec 0013, step 1)
  is committed as it is, and this work is migration 0018 on top of it.

From the task and AGENTS.md:
- **Extend `/admin/payments`.** Its URL, functions, refund form and the
  `finance` permission stay.
- **Supabase is the backend.** Rules are Postgres functions and RLS.
- **Payments and purchases stay separate tables**, as today.

Defaults picked:
- **Revenue keeps its one definition**: `succeeded`, `live` payments, by the
  day paid (spec 0010). A refunded payment leaves the total.
- **"Successful" includes payments refunded later**, with the refunded number
  beside it. Reason: the payment itself did succeed.
- **Failed and cancelled are separate counts.** The Failed card shows failed,
  with cancelled as small text.
- **Success rate = successful ÷ (successful + failed + cancelled).** Pending
  is left out, because its result is unknown. With none finished, show "–".
- **Every figure counts `live` payments only.** The table also lists test
  payments, with a "Test" badge.
- **Provider share is by successful payments**, with the revenue beside it.
- **The page's period picker sets the cards, chart and provider panel.** The
  table has its own From and To, default any date. Reason: a search for an old
  reference must not come back empty because of the 30-day default.
- **"Transaction reference" is our `DW-…` code** (`provider_reference`).
  **"Provider reference" is the provider's own id**
  (`provider_transaction_id`). Today's page labels the first one wrongly.
- **Webhook history stores no payload.** Reason: provider payloads hold names
  and phone numbers. We keep the event id, type, result and times.
- **Webhooks with a bad signature are refused and not stored.** Reason: anyone
  could fill the table.
- **A payment issue can be settled with a note.** Reason: a wrong-amount
  payment is `failed`, so it cannot be refunded here, and its "Needs review"
  flag could never be cleared. Settling never grants access.
- **No "mark as paid" button.** Only a provider-confirmed payment unlocks.
- **Export is CSV**, at most 5,000 rows, 10 an hour per admin, each one
  logged. It has customer names but no emails or phone numbers.
- **20 rows per page**, as on the other admin lists. The image shows 5.
- **No notification bell**, as in specs 0010 and 0013.
- **No new dependency or service.**

## Out of scope
- Any real provider: starting a payment, checkout redirects, credentials,
  signature code, provider refunds. Each comes with
  `/contact-payment <provider>`.
- Partial refunds, refund approval by a second person, undoing a refund.
- Accepting a wrong-amount payment, or giving access by hand.
- Reports and Settings pages, receipts, emails, the mobile app, and the rest
  of spec 0013.

## Data and security

Migration `supabase/migrations/0018_admin_transactions.sql`, after 0017. Never
edit 0001 to 0017.

### Tables
**`private.payment_events`**, one row per provider event:
- `id` bigint identity; `provider` (references `payment_providers.code`);
  `event_id` (1 to 200); `source` (`webhook` or `check`); `event_type`
  (at most 80).
- `payment_id` null when the reference is unknown; `reference` (at most 200).
- `outcome` null until processed, then `recorded`, `already_recorded`,
  `needs_review`, `closed`, `still_pending`, `unknown_reference`, `ignored`
  or `error`; `error_code` (at most 80).
- `deliveries` integer, default 1; `received_at`; `processed_at`.
- Unique `(provider, event_id)`.

**`private.payment_issue_resolutions`**: `payment_id`, `issue`, `note`
(1 to 500), `resolved_by`, `created_at`. A payment can have several, because a
new problem opens it again. Kept apart from `payments` because a
customer can read their own payment row and must not see the note.

**`public.payments`**, new column `issue_resolved_at` timestamptz null.

Both new tables: RLS on, no policies, all grants revoked, including
`service_role`. Only the functions below reach them.

### Protecting financial records
- Direct insert, update, delete and truncate on `payments`,
  `contact_purchases` and `refunds` are revoked from `service_role`.
  `authenticated` never had them. Functions are the only way to write.
- **Guard trigger on `payments`:** no delete; amount, currency, provider,
  reference, mode and `created_at` never change; `customer_id` and
  `worker_id` may only become null; status moves only as below. Otherwise
  `DW018`.

| From | To |
|---|---|
| `pending` | `succeeded`, `failed`, `cancelled` |
| `failed`, `cancelled` | `succeeded` (the customer did pay), `failed` |
| `succeeded` | `refunded` |
| `refunded` | none |

- **Guard trigger on `contact_purchases`:** payment, price and `created_at`
  never change; `revoked_at` is set once and never cleared.
- **Guard trigger on `refunds`:** no update or delete, except `recorded_by`
  becoming null when that profile is deleted.

### Audit (extends 0014)
Ids and codes only.
- `audit_payments` also writes `payment_failed` and `payment_cancelled`, and
  every payment event carries the old and new status. The start of a payment
  is its `created_at`, so it gets no event: customers starting checkouts would
  flood the log.
- New `finance` kinds: `payment_issue_resolved`, `payments_exported` (row
  count), `payment_check_requested`, and `payment_provider_changed` (code,
  enabled, mode; a trigger on `payment_providers`).

### Admin functions
All are `security definer` with an empty `search_path`, check
`has_admin_permission('finance')` first, and are granted to `authenticated`.
None returns a phone number.

| Function | Job |
|---|---|
| `admin_payment_analytics(p_from, p_to, p_bucket)` | JSON: figures for the period and the one before, all-time revenue, series (revenue, transactions, successful, finished), provider shares, attention counts |
| `admin_list_payments(p_search, p_status, p_limit, p_offset, p_provider, p_from, p_to, p_check, p_sort)` | One page and the total. Also returns currency, mode, provider name, provider id, open issue and worker photo key |
| `admin_get_payment(p_id)` | Adds mode, provider name, provider id, amount received, issue, resolution and purchase id |
| `admin_payment_history(p_id)` | JSON: status changes and provider events, oldest first, at most 100 each |
| `admin_list_payment_providers()` | Providers in the table: code, name, mode, enabled |
| `admin_export_payments(<list filters>)` | All matches as one JSON value. Too many rows is `DW017`, too many exports `PT429` |
| `admin_resolve_payment_issue(p_id, p_note)` | Settles an open issue once. No open issue is `DW019` |
| `admin_request_payment_check(p_id)` | Queues a provider check for a pending payment. 30 an hour |
| `admin_record_refund` | Unchanged |

- The two replaced functions are dropped and recreated with new arguments last
  and defaulted, so the live site works between migration and deploy.
- **Search:** our reference, provider id, customer name, customer email,
  worker name. `%` and `_` are literal text.
- **Sort:** `recent` (default), `oldest`, `amount_high`, `amount_low`.
  Unknown values fall back.
- **`p_check`:** `needs_review` (open issue), `stuck` (pending for over an
  hour), `no_access` (succeeded and live, no purchase, no issue). The last one
  should always be empty.
- An issue is **open** while `issue_resolved_at` is null and the payment is
  not refunded. `admin_dashboard` and `get_my_purchase` use the same rule, so
  a settled payment stops saying "We're checking this payment".

### Server functions (`service_role` only)
| Function | Job |
|---|---|
| `begin_payment_event(p_provider, p_event_id, p_source, p_event_type, p_reference)` | Stores the event. Returns `new`, `retry` (seen, not finished) or `duplicate` (finished: do nothing). Unknown provider is refused |
| `finish_payment_event(p_provider, p_event_id, p_outcome, p_error_code)` | Stores the result once |
| `get_payment_for_check(p_id)` | Provider, reference, mode and status for one payment |

`record_verified_payment` and `close_unpaid_payment` do not change. They stay
the only way to turn money into access or to close a payment.

### Provider interface (Edge Functions)
In `supabase/functions/_shared/payments/`:
- `provider.ts`: the type each provider implements.
  - `code`
  - `readWebhook(rawBody, headers)`: event id, type and reference, or
    "invalid". Verifies the signature where the provider supports one.
  - `verifyPayment(reference)`: asks the provider's API. Returns `paid` (with
    transaction id, amount in santim, currency, mode), `unpaid` (`failed` or
    `cancelled`) or `pending`.
- `registry.ts`: the list of providers. **Ships empty.**
- `process.ts`: the shared flow, with its database passed in so it can be
  tested. Begin the event, stop on `duplicate`, call `verifyPayment`, record or
  close, finish the event. **It never trusts the status or amount in a webhook
  body**, only `verifyPayment`.

`supabase/functions/payment-webhook/index.ts` takes `/payment-webhook/<code>`:
- Unknown provider 404, bad signature 400, over 64 KB 413, handled or repeated
  event 200, our own error 500 so the provider retries.
- Logs codes only, never a body. **Not deployed until a provider exists.**

### Reconciliation
- New outbox kind `payment_check` with payload `{ payment_id }`, handled by the
  outbox worker through `process.ts`. Retries, backoff and the failed state
  already exist.
- `private.enqueue_payment_checks()` fills the queue from its own Supabase Cron
  job every 5 minutes: from 10 minutes old, once per clock hour, until 7 days
  old, at most 50 a run. Reason: the worker is only called while a job waits.
- `admin_list_failed_jobs` shows payment checks to `finance` and media jobs to
  `workers`. Today finance would never see them.

### Indexes
- `payments (provider, created_at desc)` and `payments (worker_id)`.
- Trigram on `payments.provider_reference` and
  `payments.provider_transaction_id`.
- `payments (created_at) where issue is not null and issue_resolved_at is null`.
- `private.payment_events (payment_id, received_at)`.
- `private.audit_events (payment_id, occurred_at) where payment_id is not null`.

### Caching and secrets
- Nothing is cached. No new secret or environment variable now.

## Design
Inside the existing admin shell, on `admin-background`. Colours, radii and
shadows come from section 4 of AGENTS.md. **No new token is expected.** Sizes
are estimates from the image.

### `/admin/payments`
1. **Heading:** `ReceiptText` in green, "Transactions & Payment Management"
   (`text-h1`), "Monitor payments, track transactions and manage financial
   activities." Right: the existing range picker, default last 30 days, with
   custom dates.
2. **Attention alerts**, only when not zero: "3 payments need review", "2
   payments are still pending after an hour". Each links to the filtered table.
3. **Five cards** (5 from 1280 px, 3 from 768 px, 2 below, revenue full width):
   - Total Revenue: `Wallet`, green value, change, "ETB … all time".
   - Total Transactions: `ShoppingCart`, change.
   - Successful Payments: `CircleCheck`, success rate, "3 refunded later".
   - Failed Payments: `CircleAlert` in error, share, "4 cancelled".
   - Pending Payments: `Clock` in warning, "Waiting for the provider".

   Sparklines on the first four, from the same series as the chart. A change
   shows only when the period before was not zero.
4. **Payment Trends** (left, about 3/4): tabs Revenue, Transactions, Success
   Rate; steps Day, Week, Month, Year; tooltip, keyboard control and data
   table from the existing chart. Success Rate runs 0 to 100% and leaves a gap
   where no payment finished.
5. **Payment Providers** (right, about 1/4): name, share, green bar and
   revenue. Shows enabled providers and any that has payments in the
   period. Empty: "No payment provider is connected yet."
6. **Transactions** (left):
   - Toolbar: search ("Search by reference, customer or worker…"), Status,
     Provider, Needs attention, From, To, Sort by, Clear Filters, and Export
     (outline green, `Download`).
   - Table: Date & Time, Customer, Worker, Amount with currency, Provider,
     Status, Reference, Actions (`Eye`). "Needs review" and "Test" badges sit
     by the status. Cards replace the table when its container is too narrow.
   - Footer: "Showing 1–20 of 2,486 transactions" and the shared pagination.
7. **Transaction Details panel** (right, from 1280 px) for the chosen row, or
   the first one: status icon and sentence, reference, date, amount, customer,
   worker, provider, then "View Full Details". Below 1280 px, `Eye` opens the
   full page.

Period, filters, sort, page and chosen row live in the URL. Changing a filter
returns to page 1. The filters work as a plain GET form.

### `/admin/payments/[id]`
"Back to transactions", then reference, amount, status and badges. Two columns
from 1024 px:
- **Left:** Transaction (references, amount, currency, mode, provider, started,
  confirmed); Customer and Worker, linked when the role may open them; Contact
  Purchase (purchase id, date, access kept or removed); History (status changes
  with who and when); Provider Events (type, source, result, times received).
- **Right:** Settle this issue, when one is open (note, confirm); Check with
  provider, when pending and the provider is enabled; Refund form or record.

### States
- **Loading:** skeletons shaped like the cards, chart, table and panel.
- **Empty:** "No transactions yet"; "No transactions match these filters" with
  Clear Filters; "No provider events for this payment".
- **Error:** the existing "Could not load this page". Figures and table load
  separately, so one can fail while the other still works.
- **Success:** the existing toast. **No permission:** `/admin/no-access`.

### Differences from the image
A fifth card; more filters, as the task asks; no provider logos, bell or
portraits of customers; pill buttons (section 4); "View All" is dropped because
the table already pages through everything; "View Customer Purchase" is "View
Full Details", since the purchase is on that page.

Check at 375, 768, 1024, 1280 and 1440 px.

## Steps

### 0. Branch
Commit 0017, its test and spec 0013 on `feat/admin-customer-management`.
Leave `.env.example` out: its uncommitted change removes documented variables
and needs the user's decision. Create `feat/admin-transactions-dashboard`.

### 1. Migration and database tests
Load the `supabase` and `supabase-postgres-best-practices` skills. Write 0018
as above and `supabase/tests/admin_transactions_0018.sql` in the style of
`admin_customers_0017.sql`: one transaction that rolls back. Start each changed
function from its latest version (0014, and 0013 for `get_my_purchase`). Update
older tests only where this plan changes a rule, and list each change. Run all
migrations and tests in PGlite from a temporary folder. Done: every check is
`ok = true`.

### 2. Provider interface, webhook and reconciliation
The files above, with tests for `process.ts` using a fake provider that exists
only in the test file. Extend the outbox worker so a `payment_check` job does
not need R2.

### 3. App logic and reads
`lib/admin-payments.ts` (pure, tested): filters, URLs, mappers, rate and share
sums, labels. `lib/csv.ts` (tested): CSV building that prefixes cells starting
with `=`, `+`, `-`, `@`, a tab or a line break, so a name never runs as a
formula. Spec 0013 will reuse it. Update `lib/services/admin.ts`,
`admin-actions.ts` and `lib/admin-activity.ts`. All text goes in
`lib/constants.ts`. Read the Next.js guides in `node_modules/next/dist/docs/`
first.

### 4. Transactions page
Cards, chart, providers, toolbar, table, cards, panel, pagination, states.
Make the existing chart accept these metrics without changing the dashboard.

### 5. Details page and export
All sections and forms. Export is a `POST` route that checks the permission and
the request's origin, and answers `Cache-Control: no-store`.

### 6. Docs and checks
Update `docs/admin.md`, `docs/contact-unlocking.md` (how to add a provider) and
`docs/architecture.md`. Add demo versions of both pages under
`/design-system/admin`, with marked demo data and no phone numbers. Run the
verification.

## Verification
- **SQL, access:** every admin function as signed out, customer, Admin, Finance
  Admin and Super Admin. Only the last two pass. Server functions are refused
  for all of them. Direct writes to the three money tables, and any access to
  the new tables, are refused for every role, including `service_role`.
- **SQL, payments:** success grants access once; failed and cancelled grant
  none; a late success after a failure grants access; wrong amount, currency or
  mode grants none and needs review; a repeated purchase is refused before
  payment, and flagged if it was paid anyway.
- **SQL, webhooks:** the same event twice gives one purchase and
  `deliveries = 2`; an event that stopped halfway is retried; an unknown
  reference changes nothing.
- **SQL, records:** each forbidden status move, amount change and delete is
  refused. Changing a worker's price leaves old amounts alone.
- **SQL, refunds:** full amount once, access kept or removed as chosen, not
  possible for unpaid payments, revenue falls, one audit event.
- **SQL, issues:** settling needs a note, works once, grants nothing, and
  clears the flag for admin and customer. The customer cannot read the note.
- **SQL, reconciliation:** checks are queued at 10 minutes and hourly, stop
  after 7 days, and never queue twice for the same hour.
- **SQL, figures and lists:** against known fixtures: test and refunded
  payments, Ethiopian day edges, empty periods, each filter, sort and page, the
  export limits.
- **Unit tests:** `process.ts` (signature refused, webhook body claiming
  "paid" while the provider says pending, duplicate, provider down), filters,
  mappers, CSV.
- **Browser:** both demo pages at every width, by keyboard, with reduced motion
  and no sideways scrolling. Then, as a Finance Admin: filter, open, export,
  refund and settle against test rows. As an Admin: the page is refused.
- `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build`.

**Not provable now:** anything against a real provider. No provider counts as
integrated until its own test payments pass.

**Going live:** apply 0016 and 0017 if they are not applied yet, then 0018,
redeploy `outbox-worker`, then deploy the website.

## AGENTS.md updates
- Section 7: `payments`, `contact_purchases` and `refunds` are written only
  through functions, and triggers refuse changed amounts, deletes and unknown
  status moves.
- Section 7: a provider implements `_shared/payments/provider.ts`; a webhook
  body is only a hint, and `verifyPayment` decides.
- Section 7: webhook events are stored without their payload.
- Section 7: an admin can settle a payment issue with a note, which never
  grants access.
- Section 8: pending payments are rechecked through the outbox
  (`payment_check`).

## Result
Built on 2026-12-24 on `feat/admin-transactions-dashboard`. Migrations 0017 and
0018 were applied to the live database on 2026-12-25. The website and
`outbox-worker` are not deployed yet.

**Checked**
- SQL: 1,186 of 1,186 checks pass on all migrations in PGlite (272 are new, in
  `admin_transactions_0018.sql`). The live functions, policies, triggers and
  customer and admin permissions match the tested schema by fingerprint.
- `npm test`: 246 of 246. Lint, type check and build pass.
- Browser, with demo data: both main demo pages at 375, 768, 1024, 1280 and
  1440 px, the other states at 1280 px, by keyboard and with reduced motion. No
  sideways scrolling.

**Not checked**
- The real pages while signed in as a Finance Admin or an Admin.
- `payment-webhook` and `outbox-worker` were not type-checked or run (Deno is not
  installed). Their shared logic in `process.ts` is tested.
- Anything against a real provider.

**Differences from the plan**
- `admin_0014.sql`: one check changed, because failed jobs are now open to
  `workers` or `finance`.
- A signed-out export is redirected to the login page by `proxy.ts` before the
  route runs. The Export button shows "Your session ended" instead of saving the
  login page as a file.
