# 0009 · Checkout page and provider-neutral payment rules

**Date**: 2026-12-17
**Status**: Accepted

## Goal
A signed-in customer who selects Unlock Contact lands on a checkout page
showing the worker, the live price, the total and how payment works. The
database can record a verified payment from any provider exactly once. Until
a provider is chosen, the page ends at "Payments are not available yet" and
nobody can be charged.

Design: `design/pc/Digital Workers Secure Payment Checkout.png`. Result page
content: `design/phone/Digital Workers Payment Success Flow.png`.

## Decisions
- **No provider yet** (user choice, 2026-12-17). No provider code, names,
  logos or Edge Functions are written. Reason: AGENTS.md section 3.
- **Supabase, not NestJS** (user choice). The task named NestJS, but the
  project has none. Reason: the rules are shared with the mobile app and the
  tables already live in Postgres.
- **Test keys come later** (user will get them). Nothing is called integrated
  until real test payments pass against the provider's API.
- **Route `/account/checkout/[workerId]`.** Reason: it reuses the account
  sidebar shell in the design, and `proxy.ts` already protects `/account`.
- **Signed out stays as it is:** log in, return to the same worker, then
  select Unlock Contact (AGENTS.md section 7, step 3).
- **Pay Now is visible but disabled** while no provider is enabled, with the
  reason beside it. Reason: a button that can never work must say so.
- **Payment methods come from a table**, `payment_providers`, which ships
  empty. Reason: the page can never offer a method that is not switched on.
- **One open payment per customer and worker**, enforced by a unique index.
  Only the server closes it, after asking the provider. Reason: an old
  checkout link could still be paid, so a second one risks charging twice.
- **Verified money always counts.** A success that arrives after a payment was
  marked failed or cancelled still grants access. Reason: the customer paid.
- **Anything odd goes to an admin, never to silent access:** wrong amount or
  currency, test money on a live payment, a second payment for an owned
  contact, or a worker or customer that no longer exists.
- **Claims in the design that are not true are left out:** star ratings, "PCI
  Compliant", "Trusted by 10K+ Customers", "24/7 Support", "100% Secure &
  Reliable", "Popular", the notification bell and the four provider logos.
  Replacements are under Design.
- **The account top bar keeps its current form** (no site links). Reason:
  spec 0007 set one shell for every account page.

## Out of scope
Everything that needs a provider, which gets its own plan through
`/contact-payment <provider>`:
- starting a payment, redirecting to the provider, webhooks and their
  signatures, the verify call, cancelling before a retry, and reconciliation;
- receipts, admin alerts and provider refunds;
- a live test of payment success, failure and replayed webhooks.

Also out: notifications, ratings and mobile app screens.

## Data and security
Migration `supabase/migrations/0013_checkout.sql`, additive only.

**`public.payment_providers`** (new): `code` text primary key
(`^[a-z0-9_]{2,40}$`), `name`, `description`, `mode` (`test` or `live`),
`is_enabled` default false, `sort_order`. RLS on; signed-in users read enabled
rows only; no write policy or grant. No rows seeded, no credentials stored.

**`public.payments`** (new columns):
- `mode` text not null default `live`, copied from the provider at creation;
- `provider_transaction_id` text null, unique with `provider`;
- `received_santim` integer null, what the provider says was paid;
- `issue` text null: `amount_mismatch`, `currency_mismatch`, `mode_mismatch`,
  `duplicate_payment` or `recipient_missing`;
- unique index on `(customer_id, worker_id) where status = 'pending'`. Check
  for existing duplicates before applying.

**Functions.** All `security definer`, `search_path = ''`, execute revoked
from `public` and `anon`. None returns a phone number.

| Function | Who | What it does |
|---|---|---|
| `get_checkout(p_worker_id)` | `authenticated` | Live, read-only. Returns `status`, `price_santim`, public worker fields and `open_payment_id`. Status: `ready`, `payments_unavailable`, `already_unlocked`, `payment_in_progress`, `not_available`, `account_disabled`. Same public worker rule as 0012 |
| `create_contact_payment(p_worker_id, p_provider, p_expected_santim)` | `authenticated` | Creates one `pending` row at the worker's current price with a random server-made reference (`DW-` and 20 characters), and returns `status`, `payment_id`. Shares the `contact_unlock` limit (20 an hour). Returns `price_changed` when the expected price differs; that value is only compared, never charged |
| `record_verified_payment(p_provider, p_reference, p_transaction_id, p_amount_santim, p_currency, p_mode)` | `service_role` | Called only after the provider's API confirmed the payment. Rules below |
| `close_unpaid_payment(p_provider, p_reference, p_status)` | `service_role` | `pending` to `failed` or `cancelled`. Never changes any other status |

`record_verified_payment`, in one transaction:
1. Lock the payment row by provider and reference. Unknown: return
   `unknown_reference` and write nothing.
2. Already `succeeded` or `refunded`: return `already_recorded`.
3. Amount, currency or mode differs: store `received_santim` and `issue`, set
   `failed`, grant nothing, return `needs_review`.
4. Otherwise set `succeeded` and insert `contact_purchases` with
   `on conflict (customer_id, worker_id) where revoked_at is null do nothing`.
   On a conflict set `duplicate_payment`; with no customer or worker set
   `recipient_missing`. Return `recorded` or `needs_review`.

`create_contact_payment` and `record_verified_payment` take the same
transaction advisory lock for the customer and worker, so a purchase cannot
land between "not bought yet" and "new payment".

- `get_my_purchase` is dropped and recreated with `needs_review` and
  `location` added at the end. The live site ignores new columns.
- `start_contact_unlock` stays unchanged for other clients. The website stops
  calling it.
- **Indexes:** the two unique indexes above.
- **Caching:** none. Checkout, price, payment and access are read live inside
  `<Suspense>`.
- **Outbox, secrets, env:** none in this plan.

## Design
Existing tokens only, inside the account shell. Sizes are estimates.

1. **Heading:** `ShieldCheck` in a green icon tile, `h1` "Secure Payment",
   "Complete your payment to unlock this professional's contact information."
   With no provider enabled the text is "Review the contact and its price."
2. **Progress:** ordered list "Order Summary", "Payment Method",
   "Confirmation", with numbered circles and lines. Done and current are
   green, next is muted. `aria-current="step"`, plus hidden "Completed" text.
3. **Two columns from 1280 px** (`1fr` and 27rem), one column below.
   - **Worker card:** photo or initials, name, "Verified" badge when true,
     profession, `MapPin` location, experience in place of the rating, then
     the price in `text-h1 text-green` with "Contact Unlock Fee".
   - **Select Payment Method:** a `fieldset` of radio cards (name and
     description; selected is `border-green bg-green-50`). Empty: an info
     alert "Payments are not available yet", "You have not been charged.
     Unlocking will open once payments are available."
   - **How it works:** three short steps: choose a method, pay on the
     provider's page, come back to see the number.
   - **"How your payment is protected"** on `bg-green-50`: "We confirm every
     payment with the provider before showing the number."
   - **Order Summary:** worker row, "Total Amount", Pay Now (`Lock`, full
     width), then the note. Below 1280 px it follows the methods.
4. **Facts strip** in place of the trust claims: "Pay once per contact",
   "Encrypted connection", "Stays in your account", "Number shown only after
   confirmed payment".

**Other checkout states:** already unlocked (link to My Contacts, nothing to
pay), payment in progress (link to its result page), not available (link to
Browse), account disabled, signed out (redirect), error, skeleton. An unknown
or demo worker is not found.

**Result page `/account/checkout/result/[paymentId]`**, step 3. It reads
`get_my_purchase`, so someone else's payment is "not found". The URL never
decides the state.

| Payment | Shows |
|---|---|
| `pending` | "Confirming your payment", "Don't pay again", Check Again |
| `succeeded` with access | "Payment Successful!", worker, phone number read live through `get_worker_contact`, Call, Copy, reference, View My Contacts |
| `failed`, `cancelled` | What happened, "Try Again" back to checkout |
| `needs_review` | "We're checking this payment", reference, Contact Us, no Try Again |
| `refunded`, or access removed | That it was refunded, no number |

No confetti or skyline art: no such asset exists.

Check at 375, 768, 1024 and 1440 px.

## Steps
### 1. Migration and database tests
Write 0013 as above in the style of 0012, and
`supabase/tests/checkout_0013.sql` (one transaction that rolls back). Run all
migrations and tests in PGlite from a temporary folder, with no new project
dependency. Done: every check is `ok = true`, including the older test files.

### 2. Pure logic and services
`lib/checkout.ts` with tests: map `get_checkout` rows and payment rows to page
states; unknown values become "error", never success. `lib/services/checkout.ts`:
`getCheckout`, `listPaymentMethods`. Extend `PurchaseDetail` in
`lib/account.ts`. Add `ROUTES.checkout` and `ROUTES.checkoutResult`, and a
`CHECKOUT_TEXT` block in `lib/constants.ts`.

### 3. Checkout page
`app/account/checkout/[workerId]/page.tsx` and components in
`components/checkout/`. In the profile panel, Unlock Contact for a signed-in
customer becomes a link to checkout; remove the form, action and service
function it replaces, and their unused text.

### 4. Result page
`app/account/checkout/result/[paymentId]/page.tsx` with the states above.
Link pending payments in the purchase history to it.

### 5. Admin visibility
On `/admin/payments/[id]` and in the list, show a "Needs review" badge and the
issue in words, with the amount received.

### 6. Visual pass and docs
Show every checkout and result state on `/design-system` (development only)
with demo data and no phone number. Screenshot at four widths against the
design. Update `docs/contact-unlocking.md` and the FAQ text if needed.

## Verification
- **SQL, access:** signed out gets `42501`; a customer cannot call the two
  `service_role` functions, write `payments`, `contact_purchases` or
  `payment_providers`, or see another customer's payment; disabled providers
  are not listed.
- **SQL, payment rules:** success grants access once; the same event twice
  leaves one purchase; wrong amount, currency or mode grants nothing; unknown
  reference writes nothing; failure grants nothing and allows a retry; late
  success after a failure grants access; a second payment is flagged; an owned
  contact cannot be paid for; a revoked one can; a price change is refused;
  a later price change does not alter the stored amount.
- **SQL, phone numbers:** hidden before payment, while pending, after failure
  and from other customers; readable after `record_verified_payment`.
- **Browser, as a test customer:** Unlock Contact to checkout, price matches
  the profile, Pay Now disabled with its reason, someone else's payment id is
  not found, page HTML holds no phone number.
- Keyboard only; no horizontal overflow at 375 px.
- `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build`.

The payment cases are proven at the database level only. They must be run
again against the real provider before payments are switched on.

Applying 0013 to the live Supabase project is a separate step that needs the
user's go-ahead. The website change must not be deployed before it.

## AGENTS.md updates
- Section 7: a provider integration records money only through
  `record_verified_payment`, after its verify API confirmed it. Reason: one
  place for amount, currency and duplicate checks.
- Section 7: methods offered at checkout come from `payment_providers`; enable
  a row only after real test payments pass.
- Section 7: "Payments are not available yet" now shows on the checkout page.

## Result
Built 2026-12-17 on `feat/checkout-page`. Steps 1 to 6 are done. Migration
0013 was applied to the live database on 2026-12-17. The status stays Accepted
until the signed-in pages are checked against it.

- 207 database checks pass in PGlite (91 new), plus the unit tests, lint, type
  check and build.
- Every state was checked at 375, 768, 1024 and 1440 px inside the account
  shell with demo data. No horizontal overflow.
- Not checked: the signed-in pages against real data, and any real payment.

Differences from the plan:
- One more issue value, `transaction_reused`: the same provider transaction id
  on two of our payments.
