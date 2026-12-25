# 0016 · Admin settings and system configuration

**Date**: 2026-12-25
**Status**: Done

## Goal
A Super Admin runs the platform from one place: name and logo, admins and
roles, categories, prices, payment providers, notifications, security and
system health. Other admins see only the parts their role allows.

Design: `design/pc/Digital Workers Admin Settings Dashboard.png`.

## Decisions

User choices (2026-12-25):
- **A Super Admin manages admins in Settings.** This replaces the "only with
  SQL" rule. The person must already have an account. Nobody can change their
  own role, and the last active Super Admin cannot be removed.
- **Maintenance mode stops new purchases and shows a banner.** Browsing works.
  Bought contacts, sign in, admins and payments already started keep working.
- **In-app alerts now, email later.** Admins get a working bell. Email switches
  are disabled and say "Not available yet".
- **One level of subcategories, for admins and the worker form only.** The
  public site, its filters and `specialization` do not change.

From AGENTS.md, where the task asked for something else:
- **Supabase enforces every rule.** There is no NestJS in this project.
- **No credential can be typed, stored or shown in Settings.** Provider keys are
  Edge Function secrets. Settings shows only each secret's name and "Set" or
  "Missing". Reason: a key that never enters the page or database cannot leak.
- **No provider is added.** The Payments tab starts empty, because none is
  integrated. Telebirr, CBE Birr, Chapa and ArifPay in the image are examples.
- **Clerk owns passwords, sign-in limits and session length.** Settings
  explains where to change them and shows no copy that could be wrong.

Defaults picked:
- **New permission `settings`**, held by Super Admin only.
- **Language (English), currency (ETB) and timezone (Africa/Addis_Ababa) are
  shown, not editable.** Reason: the site has one language, every amount is
  stored in santim and the reports use that timezone. A selector would do nothing.
- **Price limits apply when a price is set or changed.** Existing prices outside
  new limits stay until edited. Payments and purchases keep their own price.
- **Price history comes from the audit log**, which already records it.
- **The bell reads the audit log** instead of a second list of events. Each admin
  chooses their own alerts and never sees an area their role cannot.
- **Uploaded images are PNG, JPEG or WebP, never SVG** (SVG can hold scripts).
- **A turned-off admin loses access at the next request**, because the database
  checks on every call.

## Out of scope, and what the image shows instead

| Asked for or in the image | What we do | Reason |
|---|---|---|
| Backup history, Backup Database | Link to Supabase's backup page | Reading it needs an account-wide Supabase key |
| Restart Services | Left out | There are no servers to restart |
| Uptime 99.9% | Left out | Nothing measures it |
| IP Access Control | Left out | Not in the written request; can lock admins out |
| Failed sign-in list | Link to Clerk | Clerk holds it, not our database |
| Sending email | Disabled switches | No email service is chosen |
| Subcategory filters on the public site | Later | User choice |

Also out: any provider integration, custom roles, live-updating bell, the
mobile app.

## Who sees which tab

| Tab | Super Admin | Admin | Finance Admin |
|---|---|---|---|
| General, Admins & Roles, Security, System | Yes | – | – |
| Categories | Yes | Yes | – |
| Pricing | Yes | – | – |
| Payments | Yes | – | Read only |
| Notifications (their own) | Yes | Yes | Yes |

The database applies the same table. A hidden tab is only tidiness.

## Data and security

Migration `supabase/migrations/0020_admin_settings.sql`. Never edit 0001 to 0019.
New tables have RLS on. Functions are `security definer`, with an empty
`search_path`, and check the permission first.

### Tables
- **`private.platform_settings`**: exactly one row. `name` (1 to 60),
  `description` (up to 200), `support_email`, `support_phone`, `logo_key`,
  `logo_dark_key`, `favicon_key`, `maintenance_on`, `maintenance_message` (up to
  200), `default_price_santim`, `min_price_santim`, `max_price_santim`,
  `require_admin_2fa`, `general_version`, `price_version`, `updated_at`, `updated_by`.
  - Starts with today's name and description, no contacts, limits 100 to
    100,000,000 santim, no default price and everything off, so applying it
    changes nothing visible.
  - Checks: min ≤ default ≤ max, inside the existing 100 to 100,000,000 range.
  - No policies and no grants; only the functions below reach it.
- **`private.admin_alert_settings`**: `admin_id` (primary key), `purchases`,
  `payments`, `verification`, `system` (all default true), `last_seen_at`.
- **`public.subcategories`**: `id`, `category_id`, `name` (1 to 60),
  `sort_order`, `is_active`, timestamps. Unique by category and lowercase name.
  Read and written with the `workers` permission through RLS, like categories.
- **`public.workers.subcategory_id`**: null allowed. A foreign key on
  (`subcategory_id`, `category_id`) makes sure it belongs to the worker's
  category. A used subcategory cannot be deleted.
- **`public.categories.icon_key`**: null means the built-in icon.
- **`public.payment_providers.ready_at`**: when real test payments passed. Set
  only with SQL, by the spec that integrates the provider.

Indexes: `workers (subcategory_id, category_id)`,
`subcategories (category_id, sort_order)`, and
`audit_events (occurred_at desc, id desc) where kind = 'worker_price_changed'`.

### Functions

| Function | Permission | Job |
|---|---|---|
| `get_public_settings()` | anyone | Name, description, support contacts, image keys, maintenance state and message. Nothing else |
| `admin_get_settings()` | `settings` | The whole row |
| `admin_save_general(…, p_version)`, `admin_set_maintenance(p_on, p_message)`, `admin_set_brand_image(p_slot, p_key)` | `settings` | Save. An old version answers `DW021`, so two admins cannot overwrite each other |
| `admin_get_price_rules()` | `workers` | Default, minimum and maximum, for the worker form |
| `admin_save_price_rules(…, p_version)`, `admin_list_price_history(…)` | `settings` | Limits, and who changed which price, from, to and when |
| `admin_list_admins()` | `roles` | Name, email, role, state, since when |
| `admin_grant_role(p_email, p_role)` | `roles` | Exact email of one active customer account. No match, a suspended account and an existing admin each get a clear answer |
| `admin_update_admin(p_id, p_name, p_role)`, `admin_remove_admin(p_id)`, `admin_set_admin_active(p_id, p_active)` | `roles` | Change, take away the role, turn off or on |
| `admin_set_require_2fa(p_on)` | `roles` | See Security |
| `admin_reorder_categories(p_ids)`, `admin_reorder_subcategories(p_category, p_ids)` | `workers` | Save the whole order in one step |
| `admin_category_usage()` | `workers` | How many workers use each category and subcategory |
| `admin_role_permissions()` | `roles` | What each role may do, for the read-only list |
| `admin_record_sign_out(p_id)` | `roles` | Logs "Sign out everywhere" |
| `admin_provider_status()` | `finance` | Name, mode, on or off, ready or not, last event, errors in 7 days, open payments |
| `admin_set_payment_provider(p_code, p_enabled, p_mode)` | `settings` | See Payments |
| `admin_list_alerts(p_limit)`, `admin_mark_alerts_seen(p_upto)`, `admin_get_alert_settings()`, `admin_save_alert_settings(…)` | any admin | The caller's own alerts, unread count and switches |
| `admin_system_status()` | `settings` | Database time and size, jobs by state, oldest waiting job, last run of each scheduled job |
| `admin_retry_job(p_id)` | `settings` | Puts one failed job back in the queue |

### Existing functions that change
- `private.role_has_permission`: adds `settings` for `super_admin`.
- `has_admin_permission`, `is_admin`, `get_my_admin_access`: also refuse a
  turned-off admin (`disabled_at`), and a session without a second factor when
  that rule is on. `get_my_admin_access` says which, so the page can explain.
- `create_contact_payment`, `get_checkout`, `start_contact_unlock`: new status
  `maintenance`. It comes **after** "already bought" and "payment in progress".
- `admin_save_worker`: optional `p_subcategory_id` at the end.
- Workers trigger: refuses a new or changed price outside the limits (`DW022`),
  so the form, bulk price changes and the mobile app follow one rule.
- `admin_list_activity`: areas `settings` and `system`, for Super Admin.

**Not touched:** `record_verified_payment`, `get_worker_contact`,
`has_contact_access`, `contact_purchases` and `payments`. That keeps bought
contacts permanent and lets a started payment finish in maintenance mode.

### Admin safety
- Role changes take one lock, then count the active Super Admins, so two people
  cannot remove each other at the same moment.
- Nobody can change, turn off or remove themselves (`DW024`).
- Removing an admin makes them a customer. Their bought contacts stay.
- After turning off or removing an admin, the website also ends their Clerk
  sessions. If Clerk is down, database access is already gone and the page says
  the sign-out failed.

### Security: two-factor
- Clerk's session token says whether a second factor was used (`fva`). When
  "Require two-factor for admins" is on, the database refuses admin sessions
  without it. This also covers the mobile app.
- It can be turned on only from a session that used two-factor, so a Super Admin
  cannot lock everyone out (`DW025`). An admin without it goes to a page that
  links to `/account/security`. SQL can always turn it off.
- The page shows who has two-factor and each admin's open sessions, with "Sign
  out everywhere". Both come live from Clerk on the server.
- **Clerk's free plan has no two-factor in production.** Until the plan is Pro,
  the switch stays off and the page says why.

### Payments
- Turning a provider **on** needs `ready_at` and live mode (`DW026`). Its mode
  changes only while it is off. Turning **off** always works, and open payments
  can still finish. All three need a confirmation.
- Edge Function `settings-status` checks what only the server knows: whether the
  provider's code exists, which secrets are set (names, never values), and the
  webhook address. Needs `finance`.

### Images
- `media-upload-url` accepts a `purpose`: worker photo (today), brand image
  (`settings`) or category icon (`workers`). The server still makes the key:
  `brand/<uuid>.<ext>` or `categories/<id>/<uuid>.<ext>`.
- They go straight to the public bucket, because they are public by nature. At
  most 1 MB, resized in the browser (logo 640 px, icon 256 px, favicon 96 px).
- A replaced image is deleted and purged by the existing outbox job. The key
  checks in the database, Edge Functions and `lib/media.ts` accept the new forms.

### Audit
Triggers record each change in area `settings`: field names only, plus the
values for prices, maintenance and two-factor. Contact details are never logged.
Turning an admin off or on is a `role` event. A job that finally fails is a
`system` event, which is also what the System alert shows.

### Caching
- Public settings: cached with tag `public-settings`, up to 5 minutes stale, 0 s
  after an admin edit. The banner can lag; the purchase block never does,
  because the database reads it live.
- Everything else on these pages is never cached.
- If public settings cannot be read, the site uses today's name and logo.

### Secrets and packages
No new secret, environment variable or package.

## Design
In the admin shell, on `admin-background`, with white 16 px cards. Inputs, pills
and colours follow section 4 of AGENTS.md where the image differs (it has square
inputs). **No new token is expected.** Sizes are estimates from the image.

### Frame, on every tab
- `Settings` icon in green, "Admin Settings & System Configuration" (`text-h1`),
  "Manage platform settings, payment providers, and system preferences."
- Right: a status pill for Super Admin. Green "All systems working" only if every
  check passed; otherwise the number of problems. It links to System.
- Tabs as links with icons, active one green: General, Admins & Roles,
  Categories, Pricing, Payments, Notifications, Security, System. They scroll
  sideways inside their own bar on phones.
- Routes: `/admin/settings` and `/admin/settings/<tab>`. `/admin/settings` opens
  the first tab the role may use. `/admin/categories` redirects to its tab.
- The bell sits beside the user menu on every admin page, with an unread count
  and the last 10 alerts.

### Tabs
- **General** (the image): from 1280 px, two thirds main and two narrow columns;
  one column below 1024 px.
  - Main: General Settings (name, description with a counter, support email and
    phone, fixed language, currency and timezone), Maintenance Mode with its
    message, then a provider summary.
  - Side: Platform Logo (light, dark, favicon; Change and Remove), Notification
    and Security summaries, System Information (version, build date, database,
    environment), and Quick Actions (View Audit Logs, Open Backups, Refresh
    Public Pages). "Need Help?" is left out until there is a real support contact.
- **Admins & Roles:** table (cards on phones) with name, email, role, state,
  two-factor and a menu; "Add Admin" dialog; a read-only list of what each role
  may do, taken from the database.
- **Categories:** icon, name, link name, order (up and down buttons), active
  switch, worker count; opening one shows its subcategories.
- **Pricing:** default, minimum and maximum in ETB, the number of workers outside
  the limits, a link to Workers for individual prices, and the history table.
- **Payments:** a row per provider with state, mode, switch and details. Empty:
  "No payment provider is set up yet", and what is needed first.
- **Notifications:** In-app column with four switches, Email column disabled.
- **Security:** the two-factor switch, admins' two-factor and sessions, "Managed
  in Clerk" links, and the last role and settings changes.
- **System:** a card each for database, storage, Edge Functions and jobs, with
  the time checked; failed jobs with Retry; Refresh Public Pages; backups link.

### States and shared pieces
- Each tab has loading, error and empty states. One failed check shows "Could not
  check" on its own card, never "OK".
- Shared: `SettingsSection`, `SettingRow`, `SaveBar` (only with unsaved changes:
  Discard and Save). `useUnsavedChanges` warns before leaving, as on the worker form.
- Confirmation needed: maintenance on, any admin role or access change, provider
  changes, removing an image, deleting a category or subcategory, two-factor.
- `/admin/no-access` gains the two-factor and turned-off messages.

### On the public site
- Header, footer and page titles use the saved name, description and logo.
- The Contact page and footer show support contacts only when they are filled in.
- The maintenance banner is an `Alert` under the header (warning tint, navy text).
  Checkout says purchases are paused and offers no pay button.

Check at 375, 768, 1024 and 1440 px.

## Steps
Each step leaves the app working, with lint, type check and tests passing.

### 1. Database
Write migration 0020 and `supabase/tests/admin_settings_0020.sql`. Copy the latest
version of each changed function (0014, 0015, 0016 or 0018) and change only what
is listed. Run every migration and test in PGlite from a temporary folder. Done:
new and older checks all pass.

### 2. Settings frame, General and maintenance
Permission `settings`, routes, tabs, shared pieces, General tab, cached public
settings, the public banner and the checkout state. Pure logic goes in
`lib/admin-settings.ts` with tests. Done: a saved name shows on the site, and
purchases stop in maintenance mode.

### 3. Images
Extend `media-upload-url`, the key rules and the outbox purge, then logo and
favicon. Done: rules tested; the built-in logo returns after Remove.

### 4. Admins & Roles, and Security
Both tabs, Clerk reads and sign-out, two-factor rule and the no-access messages.

### 5. Categories and Pricing
Move the category page, add order, icons and subcategories, the worker form field
(cleared when the category changes), price rules and history. The new-worker form
starts with the default price.

### 6. Payments, Notifications and System
`settings-status`, the three tabs, the bell and job retry.

### 7. Close out
Previews in `/design-system/admin/` for each tab, screenshots against the image,
then update `docs/admin.md`, `docs/auth.md` and `docs/architecture.md`.

## Verification
Database tests, as signed out, customer, Admin, Finance Admin and Super Admin:
- Every function refuses each role that should not use it; a customer cannot
  read a setting that is not public.
- **Admins:** own role, last Super Admin, two at once, unknown email, turned-off
  admin refused at once.
- **Two-factor:** cannot be turned on without it; on, a session without it is
  refused and one with it works.
- **Maintenance:** a new payment is refused; a payment already open is recorded
  and unlocks; a bought contact opens.
- **Pricing:** outside the limits refused one by one and in bulk; old prices,
  payments and purchases unchanged.
- **Payments:** cannot turn on without `ready_at` or in test mode; can always
  turn off; no function returns a secret.
- **Categories:** order, icon keys, wrong-category subcategory, delete in use.
- **Alerts:** only the role's own areas, only chosen kinds, correct unread count.
- **Audit:** one event per change, with no contact details in it.

Then:
- Unit tests for validation, tab access, status and key rules.
- Lint, type check, tests and build.
- Browser at 375, 768, 1024 and 1440 px: unsaved-changes warning, keyboard only,
  each loading, error and empty state.
- End to end: change the name, turn maintenance on, see the banner, be refused at
  checkout, open a bought contact, turn it off, find both changes in Audit Logs.

## What only the owner can do
1. Approve applying migration 0020 to the live database.
2. Deploy `media-upload-url`, `outbox-worker` and the new `settings-status`.
3. Allow uploads (`PUT`) from the site in the **public** R2 bucket's CORS rules.
4. For two-factor: move Clerk to Pro, turn on multi-factor, and set it up on
   your own account before turning on the rule.

## AGENTS.md updates
- Section 6: roles are given by a Super Admin in Settings (replaces "only with
  SQL by the owner"); add `settings` to the permission list; the two-factor rule.
- Section 7: maintenance blocks only new payments; a provider needs `ready_at`.
- Section 8: brand images and category icons go straight to the public bucket
  (changes "only copies of the main photo"); public settings caching.
- Section 11: support contacts come from Settings.

## Result
Built on 2026-12-25 on `feat/admin-settings`. Migration 0020 is live since
2026-12-25 (history version `20261225203854`). The site and the three Edge
Functions are **not deployed yet**.

What differs from the plan:
- Error codes: `DW021` changed since opened, `DW022` price limits, `DW023`
  already an admin, `DW024` own access, `DW025` no two-factor, `DW026` provider
  change refused, `DW027` suspended account, `DW028` wrong subcategory.
- The last Super Admin is protected by `DW024`: only a Super Admin changes
  access, and never their own.
- General and price settings have separate version numbers, so saving one does
  not block the other.
- A category's icon is saved through the `categories` table, like its name.
- On the General tab, Notification and Security summaries sit under the logo,
  as in the image.
- Uploaded category icons show on the home page cards and in the Browse menu.
- If the settings cannot be read, the built-in values are used for up to a
  minute, instead of failing the page.

Checked: 312 database checks for this migration, 284 unit tests, lint, types,
and the previews at 375, 768, 1024 and 1440 px. **Not checked:** signed in
against a database with 0020, Clerk calls, real uploads, and the Edge Functions
on Deno.

**Release order:** 0020 had to come before the site, because the build reads
`categories.icon_key`. The build against the live database now passes.
