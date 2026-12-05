# Admin Dashboard

Pages for administrators to manage workers, categories, customer accounts and payments. Customers and
signed-out visitors cannot use them. To make someone an admin, see
`docs/auth.md`.

## Routes

| Route | Shows | Data source |
|---|---|---|
| `/admin` | Counts and recent workers and payments | `admin_stats` RPC |
| `/admin/workers` | All workers (listed and hidden), search, filters, paging | `admin_list_workers` RPC |
| `/admin/workers/new` | Create a worker | `saveWorker` → `admin_save_worker` |
| `/admin/workers/[id]` | Edit details, phone and listing; upload or remove the photo; delete | `admin_get_worker`, `admin_save_worker`, `admin_set_worker_photo`, `admin_delete_worker` |
| `/admin/categories` | Add, rename, reorder, deactivate and delete categories | `categories` table (RLS: admins only) |
| `/admin/customers` | Customer accounts, search by name or email, filter active / disabled, paging | `admin_list_customers` RPC |
| `/admin/customers/[id]` | One customer: totals, payments, disable or re-enable | `admin_get_customer`, `admin_list_customer_payments`, `admin_set_customer_disabled` |
| `/admin/payments` | All payments, search by reference, customer, email or worker, filter by status, paging | `admin_list_payments` RPC |
| `/admin/payments/[id]` | One payment: customer, worker, contact access, refund record or refund form | `admin_get_payment`, `recordRefund` → `admin_record_refund` |

## Who can get in

Admin access is checked in three places:

1. `proxy.ts` sends signed-out visitors to `/login?next=/admin…`.
2. `requireAdmin()` (`lib/services/admin.ts`) runs on every admin page and
   in every Server Action. It confirms the session with Supabase Auth and
   reads the role from `profiles`. Customers go to the home page.
3. The database: every admin RPC raises `42501` unless `is_admin()`, and the
   RLS policies on `categories`, `workers`, `worker_contacts` and the
   `worker-photos` bucket allow writes only for admins.

The mobile app or any other client can call the same RPCs and gets the same
rules.

## Rules the database enforces

- **Listing needs consent.** A worker is public only when "listed" is on and
  the worker's consent is recorded (`DW002` otherwise). Turning consent off
  clears the recorded time and hides the profile.
- **No deleting bought contacts.** A worker with any `contact_purchases` row
  cannot be deleted (`DW001`), because deleting would remove access customers
  paid for. Hide the profile instead; customers keep the contact.
- **Phone numbers** are E.164 (`DW003` otherwise) and stored only in
  `worker_contacts`. Leaving the field empty removes the number. The form
  also accepts local numbers such as `0911 234 567`.
- **Prices** are integer santim between 100 and 100,000,000 (ETB 1 to
  ETB 1,000,000). Admins type birr; the server converts. A price change
  applies to new purchases only.
- **Categories** with workers cannot be deleted (foreign key, `23503`).
  Deactivate them, or move the workers first. A category's link name (slug)
  cannot be changed after creation because links use it.

## Customer accounts (migration 0006)

- **Disabling** stops the account from starting new contact unlocks:
  `start_contact_unlock` answers `account_disabled` and the profile page says
  so. The payment integration must check the same flag before it creates a
  payment.
- **Bought contacts stay readable** after disabling, as AGENTS.md requires
  that purchased contacts remain accessible. The customer already has those
  numbers.
- **Sign-in is not blocked.** Blocking it needs the Supabase Auth admin API
  and the service-role key, which the app never uses. To lock someone out
  completely, ban the user in the Supabase dashboard.
- **Only customers** can be disabled (`DW004` for admin accounts), so no
  admin can lock out another admin or themselves here.
- The reason is optional (up to 300 characters) and only admins can read it:
  customers get column-level select on `profiles` that leaves out
  `disabled_reason` and `disabled_by`.
- Emails and last sign-in come from `auth.users` through the admin RPCs.
  Searching by email is not indexed; fine at this size.

## Payments and refunds (migration 0007)

- **Finding payment issues.** Filter `/admin/payments` by status: `pending`
  (checkout started, never confirmed) and `failed` show problem payments.
  Fixing them with the provider (reconciliation) comes with build step 8.
- **Recording a refund sends no money.** No payment provider is connected,
  so the admin pays the customer back outside the app, then records it. The
  form makes the admin confirm the money was returned.
- **Only paid payments** (`succeeded`) can be refunded (`DW005` otherwise),
  once each. The payment row is locked, so two admins cannot refund it twice.
- **Always the full amount**, copied from the payment by the database. The
  browser never sends an amount. Partial refunds are not supported.
- **Access: the admin decides** (decided 2026-12-05). "Remove the customer's
  access" is off by default. When ticked, `contact_purchases.revoked_at` is
  set and every access check ignores that purchase: the phone number
  disappears from the customer's contacts and the worker profile shows the
  contact as locked. The purchase row is kept as a record. The customer can
  buy the contact again, because only one *live* purchase per customer and
  worker is allowed (partial unique index).
- Access cannot be restored after removing it, and a refund cannot be
  undone. If that is needed, it is a new database function.
- Refunds are readable by admins only (`refunds` table RLS) and written only
  through `admin_record_refund`. The customer sees the payment as
  "Refunded" in their purchase history.
- Customer counts ("contacts unlocked") count live purchases only.

## Photos

- Stored in the public `worker-photos` bucket at
  `workers/<worker id>/<random>.<ext>`. A new name per upload, so a cached
  copy of an old photo is never served for a new one. The old file is
  deleted after the new one is saved.
- JPG, PNG or WebP, up to 2 MB, checked in the Server Action and by the
  bucket's own limits. The Server Action body limit is 2.5 MB
  (`next.config.ts`).
- Upload a photo only with the worker's consent. Anyone with the URL can
  see a photo, including for hidden workers (the path is not guessable).

## Caching

Nothing on the admin pages is cached: they read cookies and include phone
numbers. Every admin write expires the public cache tags in `CACHE_TAGS`
(`lib/constants.ts`), so once the public pages read cached data from the
database (they still use demo data), an admin edit shows up immediately.

## Code

| File | Job |
|---|---|
| `lib/admin.ts` | Pure logic: form validation, birr → santim, slugs, error codes, row mappers. Tested in `lib/admin.test.ts`. |
| `lib/services/admin.ts` | `requireAdmin()` and the reads. Server only. |
| `lib/services/admin-actions.ts` | Server Actions for every write. |
| `components/admin/` | Frame navigation, overview, worker list, filters, forms. |
| `lib/admin-payments.ts` | Pure logic for payments: filters, row mappers, the refund form. Tested in `lib/admin-payments.test.ts`. |
| `supabase/migrations/0004_admin_dashboard.sql` | The RPCs, indexes, photo bucket and storage policies. |
| `supabase/migrations/0007_admin_payments_and_refunds.sql` | Payment list and detail RPCs, `refunds` table, revoked purchases. |

## Not built yet

- Refunds through the payment provider's API, and reconciling pending or
  failed payments with the provider. These come with the payment integration
  (build step 8).
- An audit log of admin changes.
