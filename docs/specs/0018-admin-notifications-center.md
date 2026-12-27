# 0018 · Admin Notifications Center

**Date**: 2026-12-27
**Status**: Done

## Goal
Admins see what needs their attention in one place: they can search and filter
notifications, open one, act on it, and mark it read or archive it. New ones arrive
without reloading.

This upgrades the alerts bell from [spec 0016](0016-admin-settings.md). The audit log
([spec 0017](0017-admin-audit-logs.md)) stays the only source of events.

## Decisions

User choices (2026-12-27):
- **In-app now, email later.** No email service is chosen. A delivery table is ready;
  the email switches stay visible, disabled and marked "not available yet".
- **Nobody can turn off security alerts.** The switch is shown locked on, and the
  database refuses the change.
- **Your own actions are hidden, except workers to verify.** Reason: a sole admin adds
  the workers too, and verifying them is still work to do.
- **Notifications are kept 90 days.** The audit log keeps the events forever.

Defaults picked:
- **There is no NestJS in this project.** Permissions are enforced in Postgres, so the
  mobile app gets the same rules.
- **An audit event creates the notification**, through one trigger on
  `private.audit_events`. Reason: every listed event is already recorded there by
  validated triggers, so no second set of hooks is needed.
- **One notification per event, one receipt per admin.** Read and archived belong to
  the receipt, so one admin's reading never changes another's list.
- **A notification stores no text and no names**, only its event. Titles come from
  `lib/constants.ts` and names from the live record. Reason: nothing sensitive is
  copied, a deleted person disappears, and Amharic can be added later.
- **A failed notification never blocks the change behind it.** Reason: a payment must
  not be undone by an alert.
- **One payment gives one notification per admin.** "Payment received" goes to those
  with `finance`; an Admin, who sees no money, gets "New purchase" without an amount.
- **Opening the bell no longer marks everything as seen.** Opening a notification, or
  "Mark as read", does. Reason: read status is now tracked one by one.
- **"Dismiss" in the image becomes "Archive"**, with an archive icon and an Archived
  filter. Reason: a bin icon says the item is deleted, and it is not.
- **The "Today / Last 30 days" card shows today's real count.** Reason: the image
  gives no figure there.
- **System health is a real figure:** checks passed out of checks run (below).
- **A Security tab is added**, as requested; the image has none.
- **Reading and archiving are not audited; changing preferences is.** Reason: the first
  are personal and frequent, and would bury real events.

## Out of scope

| Left out | Reason |
|---|---|
| Sending email, SMS or push | No service chosen |
| "Multiple failed login attempts" | Clerk's webhooks do not report failed sign-ins (spec 0017) |
| Scheduling maintenance for a date | Only on and off exist today; both notify |
| Customer notifications | A separate feature |
| Writing notifications by hand | Not requested |

## Data and security

Migration `supabase/migrations/0022_admin_notifications.sql`. Never edit 0001 to 0021
(all live). Functions are `security definer` with an empty `search_path`, check the
caller first, and are revoked from `public` and `anon`.

### Tables
All in `private`: RLS on, no policies, no grants. Only functions reach them.

- **`notifications`**: `id`, `event_id` (unique, references `audit_events`), `category`,
  `kind`, `priority`, `occurred_at`, `dedupe_key` (unique).
- **`notification_receipts`**: `notification_id` (cascade), `admin_id` (cascade from
  `profiles`), `occurred_at`, `read_at`, `archived_at`. Primary key
  `(notification_id, admin_id)`.
- **`notification_deliveries`**: `id`, `notification_id`, `admin_id` (both to the
  receipt, cascade), `channel` (`email` only), `status` (`pending`, `sent`, `failed`),
  `attempts`, `last_error`, `created_at`, `sent_at`. Unique per notification, admin and
  channel. Stays empty until an email service exists.
- **`notification_preferences`**: `admin_id` (primary key, cascade), `system`,
  `payments`, `workers`, `customers`, all true by default. Security has no column, so
  it cannot be stored as off. Filled from `admin_alert_settings` (`verification` becomes
  `workers`, `purchases` becomes `customers`).

Indexes: `notification_receipts (admin_id, occurred_at desc, notification_id desc)`,
the same columns where `read_at is null and archived_at is null` for the unread count,
and `notifications (occurred_at)` for the clean-up.

### Events

| Event (`audit_events.kind`) | Category | Priority | Permission needed |
|---|---|---|---|
| `worker_created` as pending, `worker_status_changed` to pending | Workers | High | `workers` |
| `worker_rejected`, `worker_suspended` | Workers | Normal | `workers` |
| `worker_verified`, `worker_restored` | Workers | Informational | `workers` |
| `payment_failed`, `payment_needs_review` | Payments | High | `finance` |
| `payment_provider_changed` | Payments | High | `finance` |
| `refund_recorded` | Payments | Normal | `finance` |
| `payment_confirmed` | Payments | Informational | `finance` |
| `contact_purchased` | Customers | Informational | `customers`, and not `finance` |
| `customer_registered` | Customers | Informational | `customers` |
| `job_failed`, `maintenance_on` | System | High | `settings` |
| `settings_changed`, `price_rules_changed`, `two_factor_required` | System | Normal | `settings` |
| `maintenance_off` | System | Informational | `settings` |
| `access_denied`, `role_changed`, `admin_turned_on`, `admin_session_revoked`, `two_factor_optional` | Security | Critical | `roles` |
| `admin_turned_off` | Security | High | `roles` |

- "Refund initiated" is `refund_recorded`: admins record refunds by hand, so there is no
  earlier moment. A payment in test mode is labelled "Test".
- This map is one SQL function, `private.notification_rule(kind, details)`. A unit test
  compares it with the TypeScript labels.
- Events marked `backfilled` create nothing.

### Creating them
The trigger works out the rule, inserts the notification, adds a receipt for each active
admin whose role has the permission and whose preference is on, then sends the live
signal. Role checks use `private.role_has_permission`, never a second role map. Any
error is caught and written as a database warning.

**Duplicates:** `event_id` is unique. `dedupe_key` also merges repeats: kind and payment
for payment events; kind, job and hour for `job_failed`; kind, person and hour for
`access_denied`. Everything else uses the event id.

**First run:** the migration creates notifications for the last 30 days by the same
rules. Those the admin had already seen in the bell start as read.

### Functions

| Function | Job |
|---|---|
| `admin_list_notifications(p_category, p_priority, p_state, p_search, p_kinds, p_from, p_to, p_sort, p_limit, p_offset)` | One page of the caller's own. State: inbox, unread, read, archived. Sort: newest, oldest, priority |
| `admin_get_notification(p_id)` | One of the caller's own, with the record it is about |
| `admin_notification_overview()` | Unread, total, today, per category, and system health |
| `admin_mark_notifications_read(p_ids, p_read)` | Marks 1 to 100 as read or unread |
| `admin_mark_all_notifications_read(p_category, p_upto)` | Up to the newest one shown, so later arrivals stay unread |
| `admin_archive_notification(p_id, p_archived)` | Archives (also marks read) or restores |
| `admin_get_notification_preferences()`, `admin_save_notification_preferences(...)` | The caller's own four switches; a change is written to the audit log |

- **Ownership:** every function uses the caller's id from the session and takes no admin
  id. Someone else's notification answers "not found", the same as one that does not
  exist.
- **The role is checked again on every read.** An admin who loses `finance` stops seeing
  payment notifications at once, old ones included.
- **Content:** ids, names, amounts and statuses only. Never phone numbers, emails, notes,
  refund reasons or error messages. Amounts and payment ids need `finance`; customer
  names need `customers`.
- **Search** covers worker and customer names the caller may see, and the words on the
  page: the server turns text into kinds, as the audit log does. At most 100 characters.
- **Counts** stop at 10,000. Days are Ethiopian days.
- **System health** checks: the database answers, no failed job, no job waiting over 10
  minutes, and scheduled jobs active with a good last run. The figure is passed out of
  run. If the schedules cannot be read, that check is left out and the card says so.
  Every admin sees the figure; only `settings` sees which check failed.

### Live updates
- Supabase Realtime Broadcast on a private channel, one per admin:
  `admin-notifications:<user id>`. The message is empty; the page then reads its data
  again through the functions above. Reason: nothing private crosses the channel.
- One policy on `realtime.messages`, `select` for `authenticated`: the topic must match
  `public.current_user_id()`, the caller must pass `is_admin()`, and `extension` must be
  `broadcast`. There is no insert policy, so browsers cannot send.
- The browser signs in to Realtime with its Clerk token, using the public Supabase
  address and key already in the environment and the installed `@supabase/supabase-js`,
  loaded only on admin pages after the page is ready.
- If the connection fails, the list and the count refresh when the tab gets focus.
  Nothing depends on Realtime being up.
- Limits: one connection per open admin tab, against 200 on the free plan.

### Clean-up, caching, secrets
- Daily Cron job `notifications-retention` deletes notifications older than 90 days, with
  their receipts and deliveries.
- Nothing is cached. No new package, service or secret.
- The live site keeps using `admin_list_alerts` and the other alert functions until the
  new site is deployed, so 0022 leaves them alone. Migration
  `0023_remove_admin_alerts.sql` drops them, `admin_alert_settings` and their index
  afterwards.

## Design
Source: `design/pc/Digital Workers Notifications Center.png`. Every colour is an existing
token; **no new token is needed**. Sizes are estimated from the image. Text on tints uses
`text` or `green-700`, not the image's lighter colours, to keep contrast.

### `/admin/notifications`
- **Sidebar and drawer:** "Notifications" with a bell, after Audit Logs.
- **Heading:** a green bell, "Notifications Center" (`text-h2`), "Stay updated with
  important platform activities and alerts." On the right, "Mark All as Read" (white,
  green check; disabled when nothing is unread) and a round gear button to the
  preferences.
- **Four figures:** white 16 px cards, icon on the left, bold number and label: Unread
  (bell, `info`), Total Notifications (check, `green`), Today (calendar, `navy`), System
  Healthy (shield, `green`; `warning` when under 100%, with "3 of 4 checks passed"). Four
  columns from 1280 px, two from 640 px, one below.
- **Two columns from 1280 px**, about 56% list and 44% details.

**List card**
- Tabs with counts: All, System, Payments, Workers, Customers, Security. Only categories
  the role can receive. The current one is a green pill; the row scrolls on phones.
- Search field and an "All Time" select (Today, Last 7 days, Last 30 days). A "Filters"
  button opens priority, status and sort. All of it lives in the URL.
- Rows: status dot, 60 px tinted round icon, bold title, one-line description, time
  ("2m ago", full date on hover), priority badge, arrow. Unread rows also have a bolder
  title and hidden "Unread" text, so colour is never the only sign. The open row has a
  `green-50` background and a green edge.
- Priority badges, icon and word: Critical (`error-50`), High (`warning-50`), Normal
  (`info-50`), Info (`surface-muted`). The image's "Success" and "Warning" badges become
  these four levels.
- Footer: "Showing 1–7 of 24 notifications" and the existing `Pagination`. Seven a page.

**Details card**
- "Notification Details", a close button, a large icon, title, description, time and
  priority, a "Details" paragraph, then a card for the record: worker (photo, name,
  profession, location, submitted), payment (amount, worker, reference, status),
  customer (name, joined) or the setting that changed.
- Main button by type:

| Type | Button | Goes to |
|---|---|---|
| Worker to verify, still pending | Review Worker | the worker's review section |
| Other worker events | View Worker | the worker |
| Payments and refunds | View Transaction | the payment |
| Customers | View Customer | the customer |
| Security | View Security Event | the audit event |
| System and settings | Open Settings | the matching Settings tab |

- Second button: Archive, or Restore. Also "Mark as unread". A record that no longer
  exists says so and has no main button.
- Opening one marks it read. Nothing open: "Choose a notification to see its details."

**Preferences card**, under the details: Email Notifications (off, disabled, "Not
available yet"), In-App Notifications (always on), Security Alerts (locked on, with the
reason) and "Manage Preferences", which opens `/admin/settings/notifications`.

**Below 1280 px** an open notification takes the list's place with a "Back to
notifications" link. Focus moves to its heading, and returns to the row on closing.

### Bell and Settings
- **Bell:** same menu, now with unread notifications from the new functions, each linking
  to its details. The link at the bottom reads "View all notifications".
- **Settings, Notifications tab:** rows become Workers, Customers, Payments, System and
  Security (locked). A role sees only its own categories.

### States and widths
Loading skeletons, error card with retry, "No notifications yet", "No notifications
match" with Clear filters, not found, and nothing left after archiving. The figures, list
and details load apart, so one can fail alone. New arrivals update the count and list
without moving focus, and are announced politely to screen readers. Check at 375, 768,
1024 and 1440 px.

## Steps
Each step leaves the app working, with lint, type check and tests passing.

### 1. Database
Write migration 0022 and `supabase/tests/admin_notifications_0022.sql`. Run every
migration and test in a local PGlite, with a stand-in for `realtime.send` and
`realtime.messages`. Add the new writes to `private.audit_action_area`. Done: the new
checks pass and the older ones give the same results as before.

### 2. Data layer
`lib/admin-notifications.ts` (pure: filters, URLs, row mapping, wording, links, kinds from
search text) with tests, `lib/services/admin-notifications.ts` (reads) and
`lib/services/admin-notification-actions.ts` (writes, input checks). Reuse
`describeActivity` and `relativeTime`. Update `lib/audit-actions.ts`. Text goes in
`lib/constants.ts`.

### 3. Notifications page
`app/admin/notifications/page.tsx` and `components/admin/notifications/`: figures, tabs,
filters, list, details, preferences card. Add the menu item and the route.

### 4. Bell and preferences
Move the bell and the Settings tab, including the General tab summary, to the new
functions. Remove the website's use of the old alert functions.

### 5. Live updates
One small client component in the admin layout that joins the channel, refreshes on a
signal (at most once a second) and falls back to refreshing on focus.

### 6. Close out
Previews in `/design-system/admin/` with demo data for every state, screenshots at the
four widths compared with the image, and updates to `docs/admin.md` and
`docs/architecture.md`. Write migration 0023, to apply only after the new site is live.

## Verification
Database checks, signed out and as customer, Admin, Finance Admin, Super Admin, a
turned-off admin and one missing required two-factor:
- **Creation:** each event in the table gives the right category, priority and people; an
  event outside it gives none; a forced error still lets the payment through.
- **Duplicates:** the same payment confirmed twice, a job failing twice in an hour and
  repeated refusals each give one.
- **Delivery by role:** no money for an Admin, no customers or security for a Finance
  Admin; changing a role changes the list at once.
- **Own actions:** hidden, except a worker to verify.
- **Ownership:** reading, marking or archiving someone else's notification by id answers
  "not found" and changes nothing.
- **Unread counts:** after reading, unreading, mark all, archive, restore, and an arrival
  during "mark all".
- **Preferences:** each switch stops new ones only; security cannot be turned off, also
  by calling the database directly.
- **Filters, search, sort, paging:** alone and together, and page edges.
- **Content:** no phone number, email, note or refund reason in any answer.
- **Clean-up:** 89 days stays, 91 days goes, and the audit event stays.
- **Realtime policy:** own topic allowed; another admin's, a customer's and sending
  refused.

Then unit tests, lint, type check, tests and build; the browser at 375, 768, 1024 and
1440 px and with the keyboard only.

End to end: with two admins signed in, one adds a worker, the other's bell goes up without
a reload, they open it, review the worker, and the unread count drops. This needs the
migration on a real Supabase project.

## What only the owner can do
1. Approve applying migration 0022 to the live database.
2. In Supabase, Realtime Settings, turn off "Allow public access". Nothing else here uses
   public channels.
3. Merge and deploy the site, then approve migration 0023.

## AGENTS.md updates
- Section 8: an admin notification is created only by the trigger on `audit_events`; a new
  event kind that needs one is added to `private.notification_rule`. It stores no names or
  text.
- Section 6: security notifications cannot be turned off, and the role is checked on every
  read.
- Section 8: Realtime carries only an empty signal on a private channel per admin, and the
  page reads the data again.

## Result
Built and deployed on 2026-12-27 (pull request 35). Migrations 0022 and 0023 are applied
to the live database. Not yet tested signed in on the live site, nor live updates in a browser.

Differences from the plan:
- A live signal refreshes the whole page only on Notifications. Other admin
  pages reload only the bell, through `/admin/notifications/unread`. Reason: a
  full refresh could reset a form being filled in.
- "Mark all as read" sends the newest notification's id, not a time. Reason: one
  that arrives meanwhile stays unread.
- The figures are two a row on phones, not one, and the columns are 60/40, so
  all six tabs fit at 1440 px.
- Removing an admin also deletes their notifications and choices.
- Icons are outlined (Lucide) and the pager is round, as in the rest of the
  dashboard; the image has filled icons and square page buttons.
- The old alert checks were removed from `admin_settings_0020.sql` and
  `admin_audit_0021.sql`, because migration 0023 removes those functions.

Checked: 1,786 database checks (90 new), with 0022 and 0023 together (the 0020
and 0022 suites also with 0022 alone), unit tests, lint, types, the build, and
the previews at 375, 768, 1024 and 1440 px and with the keyboard.

**Not checked:** signed in against a database with 0022, and Supabase Realtime
itself: the local database has a stand-in for it. `access_0009`,
`media_outbox_0010` and `saved_workers_0011` stop with an error in the local
setup, also without these migrations.
