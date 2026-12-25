# 0017 · Admin audit logs and activity monitoring

**Date**: 2026-12-26
**Status**: Done

## Goal
Admins can see who did what, when, from where and whether it worked. They can
search it and open any event, and a Super Admin can export it.

This extends the log from [spec 0010](0010-admin-dashboard-from-design.md)
(`private.audit_events`, written by triggers). It does not add a second log.

## Decisions

User choices (2026-12-26):
- **Every role keeps its own areas.** Only a Super Admin sees sign-ins, security
  events and IP addresses, and only a Super Admin exports.
- **Events are kept forever, IP addresses 90 days.** Events hold ids, not names,
  and price history and payment timelines read them. IPs are personal data.
- **Old and new values only for non-personal fields:** price, status, role,
  category, city, experience, availability and settings. Names, phones, emails
  and free text are logged as "changed" only.
- **Our server signs the IP address**, so an admin cannot fake their own by
  calling the database directly.

Defaults picked:
- **There is no NestJS in this project.** The rules live in Supabase.
- **Sign-ins come from Clerk's session webhooks**, through the existing
  `clerk-webhook` function, and only for people who are admins at that moment.
- **Failures are recorded by a second call.** A refused change rolls back
  everything in its transaction, including its own log row. So the server
  records the failure afterwards. If the database is down, nothing is recorded.
- **Failures have their own kinds** (`action_failed`, `access_denied`). Reason:
  price history, alerts and payment timelines select by kind or record, and must
  never show something that did not happen.
- **IPs live in their own table.** Reason: they can expire while the event itself
  is never touched. Customers' IPs are never stored.
- **The CSV has no IP addresses.** Reason: a downloaded file would outlive the 90
  days.
- **Action search matches the words on the page.** The server turns the text into
  event kinds and sends those, so it also works in Amharic later.
- **The page counts one period**, the last 30 days unless dates are chosen.

## Out of scope

| Left out | Reason |
|---|---|
| Failed sign-ins (wrong password) | Clerk's session webhooks do not include them. The page links to Clerk |
| Refused calls made straight to the database API | They roll back and our server never sees them |
| Form mistakes caught before the database | Not a security event; would bury the real ones |
| Who viewed a page or a phone number | Not requested, and a much larger log |
| "New location" detection, emailed alerts, live updates | Later; no email service is chosen |
| Protection from the project owner | Whoever owns the database can remove a trigger. Only an outside copy prevents that |

## Data and security

Migration `supabase/migrations/0021_admin_audit_logs.sql`. Never edit 0001 to 0020.
Functions are `security definer` with an empty `search_path`, and check the
permission first.

### Tables
- **`private.audit_events`**, new columns:
  - `result` text, not null, default `success`: `success`, `failed` or `denied`.
  - `source_id` text, unique when present: the webhook message id, so a repeated
    Clerk delivery is recorded once.
  - New area `security`.
- **Append-only:** triggers refuse every `UPDATE`, `DELETE` and `TRUNCATE` on it,
  for every role including `service_role` and the table owner.
- **`private.audit_requests`** (new): `event_id` (primary key), `occurred_at`,
  `ip` (inet), `ip_verified` (boolean), `user_agent` (at most 300 characters).
  RLS on, no policies, no grants. Updates are refused; deletes are refused for
  rows younger than 90 days.
- A daily Cron job, `audit-requests-retention`, deletes rows older than 90 days.

Indexes: `audit_events (actor_id, occurred_at desc, id desc)`,
`audit_events (kind, occurred_at desc, id desc)`,
`audit_events (worker_id, occurred_at desc, id desc)` where not null,
`audit_events (occurred_at desc, id desc)` where `result <> 'success'`, and
`audit_requests (occurred_at)`.

### Functions

| Function | Who | Job |
|---|---|---|
| `admin_list_audit_events(p_admin, p_kinds, p_actions, p_area, p_result, p_from, p_to, p_limit, p_offset)` | any admin, own areas | One page, newest first. The count stops at 10,000 |
| `admin_audit_overview(p_from, p_to)` | any admin, own areas | The four figures |
| `admin_get_audit_event(p_id)` | any admin, own areas | One event and up to 10 related ones. Outside the caller's areas it answers "not found", as if it did not exist |
| `admin_export_audit_events(…same filters)` | `roles` | At most 5,000 rows and 10 exports an hour. Writes `audit_exported` with the filters and row count |
| `admin_record_failure(p_action, p_code, p_worker_id, p_profile_id, p_payment_id)` | any admin, also a blocked one | Writes one failure for the caller |
| `record_admin_session(p_source_id, p_event, p_user_id, p_at, p_ip, p_user_agent)` | `service_role` | Writes one sign-in event. Does nothing for a customer |

- IP address and browser come back as null without the `roles` permission.
  Payment ids and amounts stay null without `finance`, as today.
- `admin_record_failure` accepts only a fixed list of actions and a short error
  code, never a message. The database takes the person, role and time itself and
  picks the area from the action. At most 60 an hour per admin, and the same
  refusal within 10 minutes is recorded once. An admin can therefore only add
  failures about themselves.

### Existing functions that change
- `private.log_event`: also saves the request's IP and browser when the actor is
  an admin. Any problem doing so is ignored, so it can never block a change.
- `private.audit_workers`, `audit_categories`, `audit_subcategories`,
  `audit_payment_providers`, `platform_settings_after_update`: add
  `changes: {field: {from, to}}` for the allowed fields. Start from each one's
  latest version, and keep today's keys, because price history reads them.
- `admin_list_activity` (dashboard), and the customer and payment timelines from
  0017 and 0018: only `result = 'success'`. Signatures stay the same, so the
  website that is live now keeps working after the migration.

### The signed IP address
- For admin requests, `lib/supabase/server.ts` adds a header `x-dw-client`: the
  time, IP and browser, with an HMAC-SHA256 signature that also covers the user id.
- The IP comes from Vercel's `x-forwarded-for`, which Vercel overwrites so that
  visitors cannot set it.
- The database checks the signature against a Vault secret, that the user matches
  the session, and that it is under 5 minutes old. Only then is `ip_verified` true.
- Without the header (a direct call, the mobile app later) it keeps the address
  Supabase reports, shown as "Not verified". With an invalid header, or no secret
  set, everything still works but no address is stored, because the one Supabase
  sees would be our own server's.

### Events added

| Kind | Area | When |
|---|---|---|
| `admin_session_started` | security | `session.created` |
| `admin_session_left` | security | `session.removed` |
| `admin_session_ended` | security | `session.ended` |
| `admin_session_revoked` | security | `session.revoked` |
| `access_denied` | security | An admin opened a page or tried an action their role does not allow |
| `audit_exported` | security | The log was exported |
| `action_failed` | the action's own area | The database refused or failed an admin action |

The SDK types confirm the four Clerk events and that they carry an IP address and
browser. Clerk's public docs do not say exactly when each one is sent, so step 2
checks this with a test session before the labels are final.

### Figures
- **Total activities:** every event in the period that the role may see.
- **Active administrators:** different people who acted as an admin.
- **Successful actions:** events by admins with result `success`; the number that
  failed is shown under it.
- **Security alerts** (Super Admin): `access_denied`, `role_changed`,
  `admin_turned_on`, `admin_session_revoked` and `two_factor_optional`. Other
  roles see "Failed actions" instead.

### Never logged
Passwords, tokens, keys, phone numbers, emails, names, notes, refund reasons,
webhook bodies and database error messages.

### Caching, queue and secrets
- Nothing is cached. Nothing goes to the outbox.
- One new secret, `AUDIT_SIGNING_SECRET`: a server-only Vercel variable, and the
  same value in Supabase Vault as `audit_signing_secret`. No new package.

## Design
No image was supplied, so this follows the design system and the Transactions
page. Navy, green, `admin-background`, white 16 px cards and Manrope are existing
tokens. **No new token is needed.**

### `/admin/audit-log`
- Heading "Audit Logs" (`text-h2`), one line of text, and for a Super Admin an
  "Export CSV" button (disabled when nothing matches).
- Four `StatCard`s: 4 columns from 1280 px, 2 from 640 px, 1 below.
- Filter card, a plain GET form with its state in the URL: administrator, action
  (text), module, action type (Created, Updated, Deleted, Status, Access, Sign-in,
  Money, Export), result, from, to. Apply and Clear.
- Table from 1280 px: Event ID (`EV-000123`), Date and time, Administrator with
  role, Action, Module, Affected resource, IP address (Super Admin), Result and
  Details. Below 1280 px each event is a card with the same facts.
- Result is a badge with an icon and a word: Success, Failed, Denied.
- Newer and Older buttons, 20 per page, as today.
- A short note: "IP addresses are deleted after 90 days", and a link to Clerk for
  failed sign-ins (Super Admin).

### `/admin/audit-log/[id]`
- Back link, event ID, title and result badge.
- Cards: **Event** (id, time, module, action), **Administrator** (name, role at
  the time, IP address, browser), **Affected resource** (link when it still
  exists), **Changes** (a Field, Before, After table; fields without stored
  values say "Changed, value not kept"), **Result** (a plain sentence for the
  error code) and **Related events** (a timeline).
- Related: same worker, customer, payment or category, else the same admin within
  an hour.

### Shared pieces and states
- `components/ui/timeline.tsx` for related events; `components/admin/audit/` for
  the table, filters, figures and details. The current `audit-log.tsx` moves there.
- Loading skeletons, an error card, "No entries yet", "No entries match" and a
  not-found page. One failed part does not hide the others.
- Check at 375, 768, 1024 and 1440 px.

## Steps
Each step leaves the app working, with lint, type check and tests passing.

### 1. Database
Write migration 0021 and `supabase/tests/admin_audit_0021.sql`. Copy the latest
version of every changed function and change only what is listed. Run all
migrations and tests in PGlite from a temporary folder. Done: new and older
checks pass.

### 2. Sign-ins
Extend `clerk-webhook` and `_shared/` with a pure, tested function that reads
session events. Pass the `svix-id` as `source_id`. Existing user events must
behave exactly as before. Done: a repeated delivery makes one event, and a
customer's session makes none.

### 3. Signed IP address and failures
Add `lib/audit-client.ts` (signing, pure, tested) and use it in the Supabase
server client for admins only. Add one helper that runs an admin database call
and records a refusal after the response, and use it in `admin-actions.ts`,
`admin-settings-actions.ts` and the export routes. `requireAdmin` records a denied
page. Done: a refused refund appears as Failed, with no other change.

### 4. Audit Logs page
Filters, figures, table and cards in `lib/admin-activity.ts`,
`lib/services/admin-audit.ts` and `components/admin/audit/`. All text goes in
`lib/constants.ts`. A test fails if any kind lacks a label or an action type.

### 5. Event details and export
The details page, the timeline and `POST /admin/audit-log/export` with the
same-origin check, using `lib/csv.ts`.

### 6. Close out
Previews in `/design-system/admin/` (list, empty, loading, details, failed) with
demo data, screenshots at the four widths, then update `docs/admin.md`,
`docs/auth.md`, `docs/architecture.md` and `.env.example`.

## Verification
Database tests, as signed out, customer, Admin, Finance Admin, Super Admin and a
turned-off admin:
- **Creation:** one event per change, with the right person, role and time.
- **Integrity:** update, delete and truncate refused for every role, including
  `service_role` and the owner. A request row can be deleted only after 90 days.
- **Permissions:** each role reads only its areas, also by guessing an event id;
  no IP without `roles`; export refused for the other roles.
- **Failures:** a refused change leaves no success event; unknown actions refused;
  the hourly limit works; nobody can record for someone else.
- **Timelines:** price history, payment and customer timelines, the dashboard and
  the bell never show a failure.
- **Before and after:** correct for each allowed field. For names, phones, emails
  and free text the values appear nowhere in the row.
- **IP address:** valid, forged, expired and another user's signature; no secret
  set; a broken header never blocks a change.
- **Sign-ins:** repeated, unknown user, customer.
- **Filters, paging and export:** each filter alone and together, page edges, the
  5,000 limit, a formula in a name made safe, and one `audit_exported` event.

Then:
- Unit tests for filters, labels, action types, changes, signing and CSV cells.
- Lint, type check, tests and build.
- Browser at 375, 768, 1024 and 1440 px, keyboard only, and every state.
- End to end: sign in as an admin, change a price, try a refused action, find all
  three with their IP address, open one and export.

## What only the owner can do
1. Approve applying migration 0021 to the live database.
2. Create one long random value; add it as `AUDIT_SIGNING_SECRET` in Vercel and as
   `audit_signing_secret` in Supabase Vault.
3. Deploy the `clerk-webhook` Edge Function.
4. In Clerk, add `session.created`, `session.ended`, `session.removed` and
   `session.revoked` to the existing webhook endpoint.

Release order: migration, secret, Edge Function, website, then the Clerk events.

## AGENTS.md updates
- Section 6: sign-ins, security events, IP addresses and the audit export need
  `roles`.
- Section 8: `audit_events` is append-only and kept forever; admin IP addresses
  live in `audit_requests` for 90 days; old and new values only for non-personal
  fields; a new admin action uses the helper that records failures.
- Section 8, secrets: `AUDIT_SIGNING_SECRET` is server-only.

## Result
Built on 2026-12-26 as planned. Nothing is applied to the live database or
deployed yet.

Differences from the plan:
- The failure helper is part of the admin Supabase client
  (`lib/supabase/admin.ts`), not a function each action calls. Reason: no action
  can forget it.
- The new page's logic is in `lib/admin-audit.ts`; `lib/admin-activity.ts` keeps
  what the dashboard shares.
- The list takes `p_actions` as well as `p_kinds`, so a refused action can be
  found by its own name.
- Five customer events from migration 0017 had no label and showed their code.
  They have labels now.
- One check in `admin_settings_0020.sql` was narrowed: the platform's old and new
  name are now kept.

Checked: 1,735 database checks (119 new), 305 unit tests, lint, types, the build,
a header signed by the website read by the database function, and the previews at
375, 768, 1024 and 1440 px and with the keyboard.

**Not checked:** signed in against a database with 0021, the real Vault, Cron and
request headers of Supabase, and Clerk's real session events. When Clerk sends
`session.removed` or `session.ended` still needs a test session; the labels may
need changing after it. Three older database tests (`access_0009`,
`media_outbox_0010`, `saved_workers_0011`) stop with an error in the local test
setup, as they did before this work.
