# 0010 · Admin dashboard, admin roles and audit log

**Date**: 2026-12-17
**Status**: Done

## Goal
An administrator opens `/admin` and sees the approved Admin Dashboard design
filled with real figures, charts and activity for a chosen date range. Each
administrator is a Super Admin, Admin or Finance Admin, and the database
decides what each may see and do. Every important admin action is recorded
in an audit log.

Design: `design/pc/Digital Workers Admin Dashboard.png`.

## Decisions

User choices (2026-12-17):
- **Build Audit Logs only.** Reports and Settings appear as "Coming soon" and
  cannot be clicked. Reason: the task excludes unrelated pages, and section
  11 bans links that only look functional.
- **The Admin role sees no money.** Revenue, payments, refunds and sales by
  category are for Finance Admin and Super Admin.
- **Roles are given with SQL by the owner**, as today. Every role change is
  audited.
- **Revenue leaves refunded payments out.** A refunded payment also leaves
  the day it was paid.
- **Supabase, not NestJS** (spec 0009). "Enforce permissions on NestJS
  endpoints" becomes Postgres functions, RLS and the Edge Function.

Defaults picked:
- **Extend `/admin`, rebuild nothing.** Workers, categories, customers,
  payments and refunds keep their pages, forms and URLs. They gain the new
  sidebar and the role checks.
- **"Transactions" is the existing `/admin/payments`**, relabelled.
- **Categories move to a "Manage categories" link on the Workers page.**
  Reason: the requested sidebar has no Categories item, and the page must
  stay reachable.
- **Existing `admin` users become `super_admin`.** Reason: today `admin`
  means full access. The live database has no admin, so nobody changes today.
- **One table serves Recent Activity and Audit Logs.** Reason: two records of
  the same event could disagree.
- **Database triggers write the audit events**, not app code. Reason: the
  website, the mobile app and direct API writes are all covered, and the
  event commits or rolls back with the change.
- **Audit events hold ids, never names, emails or phone numbers.** Names are
  read when shown. Reason: a deleted person must not live on in a log.
- **Days are Ethiopian days** (`Africa/Addis_Ababa`); weeks start on Monday.
- **Percentages compare with the period just before, of the same length.** No
  badge when that period was zero. Reason: growth from zero has no percentage.
- **No notification bell.** There are no notifications (spec 0007). The
  failed jobs alert stays, and payments that need review get one like it.
- **Charts are our own SVG components.** Reason: no new dependency.
- **Page background is `#F7F9FC` on admin pages only**, as the task asks, in
  a new token. Other pages keep `#FAFBFC`.
- **The Caveat tagline shows in the admin sidebar**, as in the design.

## Out of scope
- Reports and Settings pages, CSV export, and a screen for giving roles.
- Notifications, admin profile photos, the mobile app.
- Payment provider work. Revenue stays at zero until a provider is live.
- Changes to the worker, customer and payment forms beyond role checks.

## Data and security

Migration `supabase/migrations/0014_admin_roles_audit_analytics.sql`.

### Roles and permissions
`profiles.role` allows `customer`, `super_admin`, `admin`, `finance_admin`.

| Permission | Covers | Super Admin | Admin | Finance Admin |
|---|---|:-:|:-:|:-:|
| `workers` | Workers, phone numbers, prices, photos, categories, failed jobs | ✓ | ✓ | |
| `customers` | Customer accounts, disabling | ✓ | ✓ | |
| `finance` | Payments, refunds, revenue, sales by category | ✓ | | ✓ |
| `roles` | Role changes in the audit log | ✓ | | |

- `has_admin_permission(p_permission text) returns boolean` is the only place
  that maps roles to permissions. Unknown permission, customer, signed out or
  deleted profile: false.
- `get_my_admin_access()` returns the caller's role and permission list. The
  website uses it to hide what a role cannot use, so the map is not copied.
- `is_admin()` stays and means "has any admin role". It only opens `/admin`.

Every existing check moves from `is_admin()` to a permission:

| Permission | Functions and policies |
|---|---|
| `workers` | `admin_list_workers`, `admin_get_worker`, `admin_save_worker`, `admin_delete_worker`, `admin_set_worker_photo`, `admin_list_failed_jobs`, the admin branch of `get_worker_contact`; policies on `workers`, `categories`, `worker_contacts` |
| `customers` | `admin_list_customers`, `admin_get_customer`, `admin_set_customer_disabled`; admin read on `profiles` |
| `finance` | `admin_list_payments`, `admin_get_payment`, `admin_record_refund`, `admin_list_customer_payments`; admin read on `payments`, `contact_purchases`, `refunds` |

- `admin_get_customer` returns `paid_santim` as null without `finance`.
- Functions are rewritten in full in the migration, so each check can be
  found by searching the repo.
- `media-upload-url` asks for the `workers` permission and must be redeployed.
- `admin_stats` is dropped; `admin_dashboard` replaces it.

### Audit events
`private.audit_events`: `id` bigint identity, `occurred_at`, `area`
(`worker`, `category`, `customer`, `purchase`, `finance`, `role`), `kind`,
`actor_id` text null, `actor_role` text null, `subject_id` text, `details`
jsonb. RLS on, no policies, no grants to `anon` or `authenticated`. Rows are
only ever added: update and delete are revoked from `service_role` too.
Indexes: `(occurred_at desc, id desc)` and `(area, occurred_at desc, id desc)`.

| Trigger on | Events |
|---|---|
| `workers` | created, verified, suspended, other status change, price changed (old and new), listed, hidden, photo changed, updated (names of changed fields), deleted |
| `worker_contacts` | phone number added, changed, removed (never the number) |
| `categories` | created, updated, deleted |
| `profiles` | customer registered, disabled, enabled, account deleted, role changed (old and new) |
| `contact_purchases` | contact purchased, access removed |
| `payments` | payment confirmed, payment needs review |
| `refunds` | refund recorded |

- One update writes one event, named after its most important change, with
  every changed field listed. A save that changes nothing writes nothing.
- No signed-in user (SQL editor, webhook, provider) means `actor_id` is null
  and the page shows "System".
- **Backfill** from existing timestamps: workers created, customers
  registered, purchases, confirmed payments, refunds, marked
  `"backfilled": true`. Past verifications were never recorded, so they are
  not invented.

`admin_list_activity(p_area, p_from, p_to, p_limit, p_offset)` returns events
newest first with current names and a total count. Each role sees its own
areas: `workers` gives worker and category events, `customers` gives customer
and purchase events, `finance` gives finance and purchase events, `roles`
gives role events. Purchase events carry an amount only with `finance`.

### Dashboard figures
`admin_dashboard(p_from date, p_to date, p_bucket text) returns jsonb`,
read-only. Each section is left out when the caller lacks its permission.

| Figure | Definition | Needs |
|---|---|---|
| Total, verified, pending, suspended workers | Rows in `workers` by `verification_status`, now | `workers` |
| Total customers | `role = 'customer'`, not deleted, now | `customers` |
| Contact purchases | Purchases whose payment is `succeeded` and `live` | `customers` or `finance` |
| Revenue | Sum of `amount_santim`, `succeeded` and `live`, by `succeeded_at` | `finance` |
| Sales by category | That revenue by the worker's current category, in the range; deleted workers are "Other" | `finance` |
| Recent transactions | 5 newest payments | `finance` |

- Cards show all-time totals. The badge and small chart cover the range.
- Series: revenue, purchases, customers and workers per bucket, with empty
  buckets as zero. Test-mode payments never count.
- Validation in the database: bucket is `day`, `week`, `month` or `year`;
  `from` is not after `to`; at most 400 buckets. Otherwise `22023`.
- Sums use `bigint`.
- Indexes: `payments (succeeded_at) where status = 'succeeded'` and
  `contact_purchases (created_at)`. `workers` and `profiles` already have
  theirs.

### Caching, queue, secrets
Nothing is cached: the figures are per role. No outbox job and no new secret.

## Design

### Shell, on every admin page
- **Sidebar from 1024 px**, 260 px wide, `bg-navy`, like the account sidebar:
  logo, then Dashboard (`LayoutGrid`), Workers (`UsersRound`), Customers
  (`UserRound`), Transactions (`CreditCard`), Reports (`ChartColumn`), Settings
  (`Settings`), Audit Logs (`ScrollText`), a rule, Logout (`LogOut`). The
  current item is `bg-green` with `shadow-glow-green`.
- Items the role cannot use are not shown. Reports and Settings are plain
  text with a "Coming soon" label, not links.
- Footer: Caveat tagline with the accent swoosh. The skyline art does not
  exist, so its marked placeholder shows in development only.
- **Top bar:** menu button on the left. It opens a drawer below 1024 px and
  collapses the sidebar above. On the right: initials, name, role, and the
  existing account menu.
- The account sidebar, drawer and nav list become shared components used by
  both shells, with no visual change to account pages.

### Dashboard, top to bottom
1. **Heading:** "Admin Dashboard" (`text-h1`), "Welcome back! Here's what's
   happening with Digital Workers today." Right: date range control with
   `CalendarDays`: Last 7 days, 30 days (default), 90 days, 12 months, This
   year, Custom (two date inputs and Apply).
2. **Alerts**, only when true: payments that need review, failed jobs.
3. **Four main cards** (4, 2, then 1 column): Total Workers, Verified Workers,
   Total Customers, Total Revenue. Each has an icon, the figure in `text-h3`,
   a label, a "↑ 12%" badge and a small area chart. Green, green, info and
   accent; revenue sits on `warning-50`. Verified Workers shows "75% of all
   workers" in place of the badge and chart, because past verifications were
   not recorded.
4. **Three smaller cards:** Pending Workers, Suspended Workers, Contact
   Purchases. The first two link to the filtered worker list.
5. **Analytics Overview** (about 64% wide): tabs Revenue, Customers, Workers,
   Purchases, and a Daily, Weekly, Monthly, Yearly control. Area chart with a
   2 px line, light grid, round axis steps, a tooltip on hover, focus and
   touch, and "View as table".
6. **Recent Activity** (about 36%): newest 6 events with photo or initials,
   icon, title, subject and relative time. "View All" opens Audit Logs.
7. **Manage Workers:** 3 newest workers with status badge and Manage. "View
   All" opens Workers.
8. **Sales by Category:** donut with the top 3 categories and Other, in
   `green`, `info`, `accent` and `muted`, 2 px gaps. The legend shows name
   and percentage, the centre shows the top share. The three colours pass the
   colour blindness check; the legend covers the low contrast of `accent`.
9. **Quick Actions** (2 columns): Add Worker, Manage Workers, Review Pending
   Workers, Manage Customers, View Transactions, then Generate Reports and
   System Settings as "Coming soon". Only those the role may use.
10. **Recent Transactions**, full width: worker, customer, amount, status,
    date. A table from 768 px, cards below.

**By role:** Admin sees no revenue card, Revenue tab, sales by category or
transactions. Finance Admin sees revenue and purchases only: no worker or
customer cards, tabs or lists. The grid closes up with no empty slots.

### Audit Logs, `/admin/audit-log`
Heading, filters (area, from, to), then when, who with role, what, and which
record with a link when it still exists. 20 per page. Table from 768 px,
cards below.

### States
- **Loading:** skeletons shaped like each section.
- **Error:** the existing "Could not load this page".
- **Empty:** "No revenue in this period" in place of a flat line; the same
  for activity, transactions and sales.
- **No permission:** "You don't have access to this page", linking back to the
  dashboard.

New token: `--dw-admin-background: #f7f9fc`. Muted text on it measures 4.51:1
and passes. Green measures 4.40:1, so green text there uses `green-700`.

Sizes are estimates from the image. Check at 375, 768, 1024 and 1440 px.

## Steps

### 1. Migration and database tests
Write 0014 as above, and `supabase/tests/admin_0014.sql` in the style of
`checkout_0013.sql` (one transaction that rolls back). Change the fixtures in
older test files to `super_admin` where they need full access. Run every
migration and test in PGlite from a temporary folder, with no new project
dependency. Done: every check is `ok = true`.

### 2. Permissions in the app
`lib/admin-access.ts` (pure, tested): map the access row. `requireAdmin` takes
an optional permission; every admin page, read and Server Action names the one
it needs. Customers still go home; an admin without the permission sees the
no-access state. Update `media-upload-url`.

### 3. Shell
Extract the shared sidebar, drawer and nav list from `components/account/`.
Build the admin sidebar and top bar, replace the admin layout and its tabs,
and link categories from the Workers page. Account pages must look the same.

### 4. Figures and charts
`lib/admin-dashboard.ts` (pure, tested): range and bucket parsing, default
bucket per range, previous period, percentage change, axis steps, top 3 plus
Other, relative time, row mappers. `getAdminDashboard` in
`lib/services/admin.ts`. Chart components in `components/admin/charts/`.

### 5. Dashboard page
Build the sections above on `/admin`. Range and view live in the URL, so a
view can be shared and works after a refresh.

### 6. Audit Logs page
Build `/admin/audit-log` on `admin_list_activity`.

### 7. Visual pass and docs
Show the dashboard for each role, with data and empty, on `/design-system`
(development only) using marked demo data. Screenshot at four widths, compare
with the design and fix. Update `docs/admin.md`, `docs/auth.md` and
`docs/architecture.md`.

## Verification
- **SQL, access:** signed out, customer, Admin, Finance Admin, Super Admin and
  a deleted admin, each against every admin function, table policy and the
  audit table. Admin cannot read payments, refunds or amounts by any path.
  Finance Admin cannot read phone numbers or customer accounts, or write
  workers. Nobody can change a role, or write to or edit the audit log.
- **SQL, figures:** worker counts per status; revenue with paid, pending,
  failed, refunded, test-mode and deleted-worker payments; a payment at 23:30
  and 00:30 Addis Ababa time lands on the right day; every bucket size; empty
  buckets; bad ranges refused; series add up to the totals.
- **SQL, audit:** each event in the table above is written once with the right
  actor; a save with no change writes nothing; a rolled back change leaves no
  event; no phone number, name or email in any row.
- **Older database tests** still pass.
- **Unit tests** for the pure logic in steps 2 and 4.
- **Browser:** each role at four widths, no horizontal overflow at 375 px,
  keyboard only, reduced motion, date range and view changes, table view.
- `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build`.

**Going live needs the user's go-ahead and this order:** apply 0014, redeploy
`media-upload-url`, deploy the website, then give the first Super Admin role.
Between the first and third steps the old `/admin` overview shows its error
state; no admin account exists, so nobody is affected.

## AGENTS.md updates
- Section 4: the `admin-background` token; Caveat is also allowed on the
  account and admin sidebars (today's line allows only the auth pages).
- Section 6: the three admin roles and what each covers, replacing the single
  role. Checks use `has_admin_permission`; `is_admin()` only opens `/admin`.
- Section 7: revenue counts `succeeded`, live payments, so refunds drop out.
- Section 8: important changes are audited by triggers into
  `private.audit_events`, ids only; a new admin-managed table adds its trigger
  in the same migration. Update the two mentions of `is_admin()` for uploads.

## Result
Built as planned on 2026-12-17, branch `feat/admin-dashboard-design`.
Migration 0014 and the `media-upload-url` function went live on 2026-12-17.
The website is not deployed yet.

Differences from the plan:
- `audit_events` has `worker_id`, `profile_id`, `payment_id`, `category_id`
  and `amount_santim` columns instead of one `subject_id`. Reason: names and
  links come from plain joins.
- An admin without a permission is sent to `/admin/no-access`, so pages,
  reads and Server Actions all behave the same.
- The audit log has Newer and Older buttons, not numbered pages, because it
  can reach hundreds of pages. Its count stops at 10,000.
- The preview for each role is at `/design-system/admin/<role>`, a page of its
  own, because it shows the whole frame.
- Finance Admin sees Contact Purchases as a main card beside revenue.

Differences from the image: initials instead of admin photos, no bell, no
skyline art (placeholder in development), Lucide outline icons, the last
point is ringed and the tooltip appears on hover, touch or keyboard, and the
"Manage Workers" badge shows the verification status.
