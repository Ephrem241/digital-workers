# Admin Dashboard

Pages for administrators to manage workers, categories, customer accounts and payments. Customers and
signed-out visitors cannot use them. To give someone an admin role, see
`docs/auth.md`. Design and decisions:
[spec 0010](specs/0010-admin-dashboard-from-design.md) and, for workers,
[spec 0011](specs/0011-admin-worker-management.md), and for transactions,
[spec 0014](specs/0014-admin-transactions.md), and for settings,
[spec 0016](specs/0016-admin-settings.md).

## Routes

| Route | Shows | Data source |
|---|---|---|
| `/admin` | Totals, charts, recent activity, workers, sales and transactions for a date range | `admin_dashboard`, `admin_list_activity`, `admin_list_failed_jobs` |
| `/admin/audit-log` | Every recorded action, with filters, figures and CSV export | `admin_list_audit_events`, `admin_audit_overview`, `admin_export_audit_events` RPCs |
| `/admin/audit-log/[id]` | One event: who, from where, old and new values, related events | `admin_get_audit_event` RPC |
| `/admin/no-access` | Shown when the role lacks a permission | none |
| `/admin/workers` | All workers: counts, tabs, search, filters, sort, table or grid, paging, row and bulk actions | `admin_list_workers`, `admin_worker_counts`, `admin_worker_locations`, `admin_update_workers` |
| `/admin/workers/new` | Create a worker, with photos and a first review | `saveWorker` → `admin_save_worker`, then the photo uploads |
| `/admin/workers/[id]` | View a worker: details, review, suspend, publish, price, history, delete | `admin_get_worker`, `admin_list_worker_history`, `admin_review_worker`, `admin_update_workers`, `admin_delete_worker` |
| `/admin/workers/[id]/edit` | Edit details, phone and photos | `admin_save_worker`, `admin_add_worker_photo`, `admin_set_main_photo`, `admin_remove_worker_photo` |
| `/admin/settings` | Opens the first settings tab the role may use | none |
| `/admin/settings/<tab>` | One tab: `general`, `admins`, `categories`, `pricing`, `payments`, `notifications`, `security`, `system` | See "Settings" below |
| `/admin/categories` | Redirects to `/admin/settings/categories` | none |
| `/admin/customers` | Customer accounts, search by name or email, filter active / disabled, paging | `admin_list_customers` RPC |
| `/admin/customers/[id]` | One customer: totals, payments, disable or re-enable | `admin_get_customer`, `admin_list_customer_payments`, `admin_set_customer_disabled` |
| `/admin/payments` | Figures, trends and providers for a period, and every transaction with search, filters, sorting, paging and a details panel | `admin_payment_analytics`, `admin_list_payments`, `admin_list_payment_providers` |
| `/admin/payments/[id]` | One payment: references, customer, worker, contact purchase, history, provider events; settle, check and refund forms | `admin_get_payment`, `admin_payment_history`, `admin_resolve_payment_issue`, `admin_request_payment_check`, `admin_record_refund` |
| `/admin/payments/export` | POST only: the filtered transactions as a CSV file | `admin_export_payments` |
| `/admin/reports` | Six reports (overview, revenue, workers, customers, categories, payments) for a period, with filters | `admin_report`, `admin_report_filters`, `admin_report_workers`, `admin_report_payments`, `admin_list_report_exports` |
| `/admin/reports/history` | Every exported report, each can be built again | `admin_list_report_exports` |
| `/admin/reports/export` | POST only: the report as PDF, Excel or CSV | `admin_export_report` |

## Who can get in

Admin access is checked in three places:

1. `proxy.ts` sends signed-out visitors to `/login?next=/admin…`.
2. `requireAdmin(returnTo, permission)` (`lib/services/admin.ts`) runs on
   every admin page and in every Server Action. It reads the verified Clerk
   session and calls `get_my_admin_access()` (the role in `profiles`).
   Customers go to the home page; an admin without the permission goes to
   `/admin/no-access`.
3. The database: every admin RPC raises `42501` without its permission, and
   the RLS policies check the same one. The `media-upload-url` and
   `media-view-url` Edge Functions check the `workers` permission before
   signing a link.

### Roles (migration 0014)

| Permission | Covers | Super Admin | Admin | Finance Admin |
|---|---|:-:|:-:|:-:|
| `workers` | Workers, phone numbers, prices, photos, categories, failed jobs | yes | yes | |
| `customers` | Customer accounts, disabling | yes | yes | |
| `finance` | Payments, refunds, revenue, sales by category | yes | | yes |
| `roles` | Admins, their roles and access, the two-factor rule | yes | | |
| `settings` | Platform settings, price rules, provider switches, system status | yes | | |

`private.role_has_permission` is the only place with this table. The website
gets the permission list and hides what is not on it. The Admin role sees no
money anywhere: a customer's paid total comes back as null.

The mobile app or any other client can call the same RPCs and gets the same
rules.

## Rules the database enforces

- **Only published and verified workers are public.** A pending worker can be
  published, and goes live when verified.
- **Publishing needs** recorded consent, a phone number, a description, a
  skill and a language (`DW010`). Withdrawing consent hides the profile and
  deletes the worker's photos.
- **No deleting bought contacts.** A worker with any `contact_purchases` row
  cannot be deleted (`DW001`), because deleting would remove access customers
  paid for. Hide the profile instead; customers keep the contact.
- **Phone numbers** are E.164 (`DW003` otherwise) and stored only in
  `worker_contacts`. A number that customers bought can be changed but
  not removed (`DW008`), and an unpublished worker needs none. The form also
  accepts local numbers such as `0911 234 567`.
- **Prices** are integer santim between 100 and 100,000,000 (ETB 1 to
  ETB 1,000,000). Admins type birr; the server converts. A price change
  applies to new purchases only.
- **Categories** with workers cannot be deleted (foreign key, `23503`).
  Deactivate them, or move the workers first. A category's link name (slug)
  cannot be changed after creation because links use it.

- **Workers are written only through the `admin_*` functions.** Signed-in
  users cannot write `workers` or `worker_contacts` directly, so no rule or
  log entry can be skipped.

## Verification and status (migration 0015)

| From | To | Needs |
|---|---|---|
| Pending, Rejected | Verified | `id_seen` and `phone_confirmed` ticked (`DW013`) |
| Pending, Verified | Rejected | a note (`DW012`) |
| Verified, Rejected | Pending | |
| Any except Suspended | Suspended | a note (`DW012`) |
| Suspended | the status it had before | |

- Any other move answers `DW009`.
- Every change adds a row to `worker_status_history`: who, when, from, to, the
  checks and the note. Only admins with the `workers` permission read it. The
  audit log records the change, never the note.
- No ID files are stored. Notes must not contain ID numbers.
- Full name and email live in `worker_private_details`. Sub-city or area
  (`workers.area`), neighborhood (`workers.neighborhood`) and
  `first_published_at` are columns no customer is granted. All are admin only.
- Specialization (`workers.specialization`, up to 60 characters) is public and
  shows under the profession on cards and the profile (spec 0012).
- In Addis Ababa the sub-city must be one of the 11 in
  `private.addis_sub_cities()` (`DW014`); the same list is `ADDIS_SUB_CITIES` in
  `lib/constants.ts`. Other cities take free text. An older value stays until
  an admin changes it.
- **Draft** means never published, **Unpublished** means published before and
  taken down (`first_published_at`, set once by a trigger), **Published** means
  `is_listed`. The Drafts tab counts both kinds that are not published.
- Suspending never touches purchases: buyers keep the phone number.

**The worker form** (`/admin/workers/new` and `/admin/workers/[id]/edit`)
warns before unsaved changes are lost: reloading or closing the tab, and any
link click on the page, ask first. The browser's Back button is not held.
Cancel goes to the worker (or the list). On a published worker, "Save and
unpublish" asks first. **Preview Profile** opens
`/admin/workers/[id]/preview` in a new tab: the public layout with the last
saved values and the main photo, and never the phone number.

**Bulk actions** (`admin_update_workers`, 1 to 100 workers): publish,
unpublish, suspend, restore, set price. Each worker succeeds or fails on its
own, and the page names the ones that failed and why. Verifying in bulk is
left out on purpose, because each worker is checked by hand.

## Dashboard figures

- **Revenue** is the sum of `succeeded`, `live` payments by the day they were
  paid. A refunded payment leaves the total and the day it was paid.
- **Contact purchases** count only purchases with such a payment.
- Days are Ethiopian days; weeks start on Monday. Badges compare with the
  period just before, of the same length, and are left out when it was zero.
- The range and step are in the URL (`range`, `from`, `to`, `view`). At most
  400 points; the database refuses more.
- Nothing is cached: the figures depend on the role.

## Settings (migration 0020)

| Tab | Super Admin | Admin | Finance Admin |
|---|:-:|:-:|:-:|
| General, Admins & Roles, Pricing, Security, System | yes | | |
| Categories | yes | yes | |
| Payments | yes | | read only |
| Notifications (their own) | yes | yes | yes |

- **General:** name, description, support contacts, logos and tab icon. Empty
  contacts are hidden on the site. Language, currency and timezone are fixed.
  If someone else saved first, the save is refused (`DW021`).
- **Maintenance mode** refuses new payments and shows a banner. Browsing, sign
  in, bought contacts, admins and payments already started keep working.
- **Admins:** the person signs up first, then a Super Admin adds them by email.
  Nobody can change their own access (`DW024`), so one Super Admin always
  remains. Turning off or removing an admin works at their next request, then
  ends their Clerk sessions. A removed admin becomes a customer and keeps the
  contacts they bought.
- **Categories:** order, icon and one level of subcategories. Customers never
  see subcategories. One that a worker uses cannot be deleted.
- **Pricing:** a default for new workers, and limits checked whenever a price is
  set or changed (`DW022`), also in bulk. Older prices, payments and purchases
  do not change.
- **Payments:** turning a provider on needs `payment_providers.ready_at` and
  live mode (`DW026`). `ready_at` is set only with SQL, after real test payments
  pass. Turning one off always works. The page shows the names of secret keys
  and whether they are set, never a value.
- **Notifications:** each admin's own choices per category. Security is always
  on. Email is not available: no email service is chosen.
- **Security:** see "Two-factor for admins" in `docs/auth.md`.
- **System:** live checks of the database, storage, functions and jobs. A check
  that gets no answer says "Could not check". A failed job can be tried again.

Images (logo, tab icon, category icons) are PNG, JPEG or WebP, resized in the
browser, 1 MB at most. They go straight to the public bucket, and a replaced
image is deleted by the outbox.

## Notifications (migration 0022)

`/admin/notifications` and the bell ([spec 0018](specs/0018-admin-notifications-center.md)).
Open to every admin role; each admin sees only their own.

- **Created from the audit log.** One trigger on `private.audit_events` asks
  `private.notification_rule` for the category and priority, and writes one
  receipt per admin who should get it. A new event that needs a notification is
  added there and in `NOTIFICATION_RULES` (a test compares them). An error in
  this step never stops the change itself.
- **No text is stored**, only the event. Names come from the live records, so a
  deleted person does not live on here. Never put a phone number, email, note
  or refund reason in the words.
- **Who gets what:** workers, customers, payments (`finance`), system
  (`settings`) and security (`roles`). The role is checked again on every read.
  Your own actions are hidden, except workers to verify.
- **Security cannot be turned off**, by the page or by calling the database.
- **Kept 90 days**, then deleted by the `notifications-retention` cron job.
- **Live updates:** the database sends an empty "changed" signal on the admin's
  own private Realtime channel. The Notifications page then reads itself again;
  other pages reload only the bell, so a half filled form is not reset. Without
  the connection, coming back to the tab updates the bell.
- **System Healthy** counts four checks: the database, failed jobs, jobs waiting
  too long, and schedules.
- **Email later:** `private.notification_deliveries` is ready and empty.

## Support (migration 0024)

`/admin/support` lists the tickets, and `?ticket=<number>` opens one.
`/admin/support/new` opens a ticket for a customer.

- **Who:** the Admin role handles every ticket but sees no payment details. Finance
  Admin sees only payment, refund and contact-unlock tickets, with the linked
  payment. Super Admin sees everything. The database decides for each ticket.
- **Statuses:** Open, In Progress, Pending Customer, Resolved, Closed. A customer's
  reply opens a resolved ticket again for 14 days; then it closes by itself. Only a
  Super Admin can reopen a closed ticket. Nobody can write in a closed one.
- **Notes** are in their own table, which no customer function reads. They cannot
  be changed or deleted.
- **Refunds:** a ticket only links to a payment. Checks and refunds are on the
  transaction page.
- **Files:** JPEG, PNG, WebP and PDF, 5 MB each, 3 per message, in the private
  bucket. Pictures are drawn again in the browser, which removes the place they were
  taken. `support-files` checks the first bytes. There is no virus scan, so
  be careful with PDFs.
- **Deleted:** closed tickets after 12 months, files that were never sent after a day.
- **Limits:** 10 open tickets per customer, and hourly limits on messages and files.

## Reports (migration 0019)

Only the `finance` permission opens them. Figures about customers are totals:
no report or file holds a customer's name, email or phone number, and workers
appear by display name only.

- **Revenue** has the same definition as on the dashboard.
- **Purchases** come from `contact_purchases`, never from payments, so a
  customer who paid twice counts once. The average uses the price of each
  purchase.
- **Conversion** is purchases out of profile views, counted from the first day
  views were recorded. With a payment provider chosen there is none, because a
  view has no provider.
- **Profile views** are counts per worker and day, with nothing about the
  visitor. See `docs/public-data.md`.
- Every figure is compared with the period just before, of the same length.
- Registrations and new workers do not follow every filter; the page says so.

**Exports** use the period and filters of the page, and the same tables, so a
file always matches the screen. The database checks the permission, refuses too
many rows or too many exports, and writes one `report_exported` event. Files are
not kept: a download from the history builds the report again with current data,
so a later refund can change its figures.

## Audit log

Database triggers write one row per change to `private.audit_events`, in the
same transaction, whoever makes the change. Rows hold ids, never names,
emails or phone numbers, and cannot be edited or deleted. "System" means no
signed-in person (provider, webhook, SQL). Older records copied in by the
migration show "Not recorded". Counts stop at 10,000; use the dates to go
further back. The page shows the last 30 days unless you choose dates.

Since migration 0021 ([spec 0017](specs/0017-admin-audit-logs.md)):

- **Append-only.** Triggers refuse every update, delete and truncate, also for
  the service role. Events are kept forever.
- **Who sees what.** Each role sees its own areas. Only a Super Admin sees
  sign-ins, security events and IP addresses, and only a Super Admin exports
  (5,000 rows, 10 an hour; the export is logged, and has no IP addresses).
- **Failures.** A refused change rolls back its own log row, so the website
  reports it in a second request (`admin_record_failure`): an action name, an
  error code and one id, never a message. This happens inside
  `lib/supabase/admin.ts`, for the actions in `lib/audit-actions.ts`. A new
  admin write must be added there and in `private.audit_action_area`; a test
  compares the two.
- **Old and new values** only for fields that say nothing about a person. For
  names, phones, emails and free text the log says only that they changed.
- **IP addresses** of admins are in `private.audit_requests` and deleted after
  90 days by the `audit-requests-retention` cron job. Customers' addresses are
  never stored. The website signs the address with `AUDIT_SIGNING_SECRET`. If
  the secret is missing or different, no address is stored. "Not verified" means
  the request reached the database without passing through the website.
- **Not in the log:** wrong passwords (see them in Clerk), form mistakes, page
  views, and refused calls made straight to the database API.

To set the secret: create one random value of at least 32 characters, add it as
`AUDIT_SIGNING_SECRET` in Vercel (server only), and in the Supabase SQL editor
run `select vault.create_secret('<the value>', 'audit_signing_secret');`.

To look at the dashboard without an admin account, open
`/design-system/admin/super_admin` in development (also `/admin`,
`/finance_admin`, `/empty`, `/audit-log`, `/audit-log-finance`,
`/audit-log-empty`, `/audit-log-loading`, `/audit-log-failed`, `/audit-event`,
`/audit-event-failed`, `/workers`, `/workers-empty`,
`/worker`, `/worker-new`, `/worker-edit`, `/payments`, `/payments-empty`,
`/payments-loading`, `/payment`, `/payment-review`, `/payment-pending`,
`/payment-refunded`, `/reports` with `?report=`, `/reports-empty`,
`/reports-loading`, `/reports-history`, and `/settings-` followed by a tab name,
`problems` or `loading`). Its figures are invented.

## Customer accounts (migration 0006)

- **Disabling** stops the account from starting new contact unlocks:
  `start_contact_unlock` answers `account_disabled` and the profile page says
  so. `get_checkout` and `create_contact_payment` (0013) check the same flag.
- **Bought contacts stay readable** after disabling, as AGENTS.md requires
  that purchased contacts remain accessible. The customer already has those
  numbers.
- **Sign in is not blocked.** Blocking it needs Clerk's secret API, which
  the database cannot call. To lock someone out completely, ban the user in
  the Clerk dashboard.
- **Only customers** can be disabled (`DW004` for admin accounts), so no
  admin can lock out another admin or themselves here.
- The reason is optional (up to 300 characters) and only admins can read it:
  customers get column-level select on `profiles` that leaves out
  `disabled_reason` and `disabled_by`.
- Emails and last sign-in come from `auth.users` through the admin RPCs.
  Searching by email is not indexed; fine at this size.

## Payments and refunds (migration 0007)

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

Up to 5 per worker (`DW011`), only with consent (`DW007`). One is the main
photo, the only one customers ever see. Stored in Cloudflare R2
([spec 0004](specs/0004-clerk-auth-r2-media/index.md), [spec 0011](specs/0011-admin-worker-management.md)); the database keeps only object keys.

- **Originals** are in the private bucket (`worker_photos.photo_key`).
- **The public bucket holds a copy** of the main photo, only while the worker
  is published and verified (`worker_photos.public_key` and
  `workers.photo_key`).

1. The browser resizes the picked JPG, PNG or WebP to WebP, longest side
   1200 px. This also removes EXIF data such as GPS location.
2. `media-upload-url` checks the `workers` permission, consent, the photo
   limit, the type and the size (5 MB at most), makes the key and signs a PUT
   to the private bucket that works for 5 minutes.
3. The browser uploads straight to R2, then `admin_add_worker_photo` stores
   the key and refuses one of another worker (`DW006`).
4. Admin pages show originals through links from `media-view-url` that expire
   within 5 minutes. They are never stored or cached.

- When a worker becomes public, or the main photo changes, the database queues
  `r2_publish_photo`. The `outbox-worker` Edge Function copies the file to a
  new public key, then `finish_photo_publish` switches it on if the worker is
  still public. Customers see initials for the minute or so that takes.
- Hiding, suspending or rejecting a worker clears the public photo in the same
  transaction and queues `r2_delete_public`, which also purges Cloudflare's
  cache. Removing a photo queues `r2_delete_private`.
- Jobs that fail 8 times show on the overview page.

## Caching

Nothing on the admin pages is cached: they read cookies and include phone
numbers. Every admin write expires the public cache tags in `CACHE_TAGS`
(`lib/constants.ts`), so an admin edit shows up immediately. A public photo
follows once the outbox has copied it.

## Code

| File | Job |
|---|---|
| `lib/admin.ts` | Pure logic: form validation, birr → santim, slugs, error codes, row mappers. Tested in `lib/admin.test.ts`. |
| `lib/services/admin.ts` | `requireAdmin()` and the reads. Server only. |
| `lib/services/admin-actions.ts` | Server Actions for every write. |
| `lib/admin-workers.ts` | Pure logic for workers: list parameters, URLs, row mappers, allowed status moves, publish requirements. Tested in `lib/admin-workers.test.ts`. |
| `lib/photo-upload.ts` | Browser resize, direct R2 upload with progress, private photo links. |
| `components/admin/` | Frame navigation, overview, categories, customers, payments. |
| `components/admin/workers/` | Worker list, form, view page, photos and dialogs. |
| `lib/admin-payments.ts` | Pure logic for payments: filters, URLs, row mappers, rates, export columns, forms. Tested in `lib/admin-payments.test.ts`. |
| `lib/csv.ts`, `lib/same-origin.ts` | Safe CSV building; the origin check of the export route. Both tested. |
| `components/admin/payments/` | Transactions page and payment page. |
| `lib/admin-reports.ts` | Pure logic for reports: filters, URLs, mappers, rates. Tested. |
| `lib/admin-report-tables.ts`, `lib/exports/` | One set of tables for the page and the files; the CSV, Excel and PDF writers and their fonts. Tested. |
| `components/admin/reports/` | Reports page, export menu and history. |
| `lib/admin-settings.ts`, `lib/public-settings.ts` | Pure logic for settings: tab access, validation, mappers, status. Tested. |
| `lib/services/admin-settings.ts`, `admin-settings-actions.ts`, `admin-sessions.ts` | Settings reads, Server Actions, and Clerk sessions and two-factor. |
| `components/admin/settings/`, `components/admin/notifications/` | The settings tabs and shared pieces; the Notifications Center and the bell. |
| `lib/admin-notifications.ts`, `lib/services/admin-notifications.ts`, `admin-notification-actions.ts`, `live-signal.ts`, `components/live/` | Pure logic (tested), reads, writes, and the live signal, which Support shares. |
| `lib/support.ts`, `lib/services/admin-support.ts`, `admin-support-actions.ts`, `support.ts`, `support-actions.ts`, `lib/support-upload.ts` | Support tickets: pure logic (tested), reads and writes for admins and customers, file uploads. |
| `components/admin/support/`, `components/support/`, `components/account/support/` | The Support page; the conversation, reply form and files both sides share; the customer's pages. |
| `supabase/functions/support-files`, `supabase/migrations/0024_support_tickets.sql` | File uploads, checks and links; tables, rules and functions of tickets. |
| `supabase/migrations/0022_admin_notifications.sql`, `0023_remove_admin_alerts.sql` | Notifications; removing the older alerts. |
| `supabase/functions/settings-status` | Storage, provider code and secret names (never values). Needs `finance`. |
| `supabase/migrations/0020_admin_settings.sql` | Settings, admins, subcategories, price rules, alerts, system status. |
| `supabase/migrations/0019_admin_reports.sql` | Report figures, lists, exports and profile views. |
| `supabase/migrations/0018_admin_transactions.sql` | Figures, list, export, history, settling, provider events, payment checks, guard triggers. |
| `supabase/migrations/0004_admin_dashboard.sql` | The RPCs and indexes. |
| `supabase/migrations/0010_r2_media_outbox.sql` | `photo_key`, the outbox table, photo triggers, failed jobs list, cron job. |
| `supabase/migrations/0015_admin_worker_management.sql` | Worker functions, photos, history, the public rule. |
| `supabase/functions/media-upload-url`, `media-view-url`, `outbox-worker` | Upload links; view links for admins; R2 copy, delete and cache purge. |
| `supabase/migrations/0007_admin_payments_and_refunds.sql` | Payment list and detail RPCs, `refunds` table, revoked purchases. |

## Not built yet

- Any payment provider. Until one is connected, `/admin/payments` shows zeros
  and empty states, and nothing is checked with a provider.
- Refunds through the payment provider's API (build step 8).
- Verifying in bulk, storing ID documents, and a public photo gallery.

## Payments that need review (migration 0013)

A payment the provider confirmed can still not match ours: wrong amount, wrong
currency, test instead of live, a reused transaction, or a second payment for
a contact the customer already has. The reason is stored in `payments.issue`.
The payment list shows a "Needs review" badge, and the payment page explains
the reason in words with the amount received. Recording a refund settles it, and
so does **Settle this issue** with a note (up to 500 characters). Settling never
gives access to the contact. Only admins with the `finance` permission can read
the note.

## Transactions (migration 0018)

- **Who:** Finance Admin and Super Admin. The Admin role sees no money.
- **Figures count live payments only.** Revenue is what was kept, by the day it
  was paid. "Successful" includes payments refunded later. Success rate is
  successful ÷ (successful + failed + cancelled); pending is left out.
- **The period picker sets the cards, chart and provider panel, not the table.**
  The table has its own From and To, so an old reference is always found.
- **Transaction reference** is our `DW-…` code. **Provider reference** is the
  provider's own id.
- **Needs attention:** needs review (an open issue), stuck (pending for over an
  hour), and paid without access, which should always be empty.
- **Export:** at most 5,000 rows (`DW017`) and 10 an hour per admin. Each export
  is in the audit log with its row count. The file has customer names, but no
  emails or phone numbers.
- **Records are protected.** Payments, purchases and refunds are written only by
  database functions. Triggers refuse deletes, changed amounts and status moves
  that make no sense (`DW018`).
- **There is no "mark as paid" button.** Only a payment the provider confirmed
  unlocks a contact.
- **Checks with the provider:** a pending payment is checked every hour from 10
  minutes old until it is 7 days old, and "Check now" asks at once (30 an hour).
  Failed checks show on the dashboard for the `finance` permission.
