# 0019 · Admin Support and Customer Complaints Center

**Date**: 2026-12-27
**Status**: Done

## Goal
Customers can ask for help from their account and follow the conversation. Admins see
every request in one place, assign it, answer it, keep private notes, look into payment
problems and close it.

## Decisions

User choices (2026-12-27):
- **Access is split by role.** `customers` (Admin, Super Admin) covers every ticket.
  `finance` covers only the money categories: payment issues, refund requests and
  contact-unlock problems. Payment details always need `finance`.
- **A customer's reply reopens a Resolved ticket for 14 days**, then it closes by itself.
  Only a Super Admin (`roles`) reopens a Closed one.
- **Files are JPEG, PNG, WebP or PDF**, up to 5 MB each and 3 per message. PDFs are only
  downloaded.
- **Closed tickets are deleted 12 months after closing**, with messages, notes and files.
  The audit log keeps that the ticket existed, without its text.

From the task and AGENTS.md:
- **Files go in Cloudflare R2**, in the existing private bucket. Supabase Storage is not
  used in this project (spec 0004).
- **Rules live in Postgres**, so the mobile app gets the same ones.
- **A ticket never refunds.** It links to the payment, where the existing refund form is.

Defaults picked:
- **Customers must be signed in.** Reason: a ticket needs an owner.
- **An admin can open a ticket for a customer**, for example after a phone call.
- **Suspended customers can still write to support.** Reason: they may be asking about
  the suspension.
- **Only customer accounts can open tickets**, and no admin handles a ticket of their own.
- **Customers choose the category; only admins see or change the priority.** It starts as
  High for payment issues and contact-unlock problems, Low for general inquiries and
  Medium for the rest. Reason: someone who may have paid is waiting.
- **An admin can correct the category.** Reason: finance would never see a payment problem
  filed as "Technical".
- **Notes have their own table.** Reason: no customer query can return one by mistake.
- **Messages and notes cannot be edited or deleted.** Reason: a complaint needs a reliable
  record.
- **Customers see "Digital Workers Support"**, not the admin's name, and not the
  assignee, the priority or that notes exist.
- **"Seen" is shown to admins only**, under their own replies.
- **Percentages appear on Total and Resolved only**: the last 30 days against the 30
  before, and only when the earlier period has tickets. Reason: we do not record how many
  tickets were open on a past day.
- **Deleting a customer account deletes its tickets.** Payments stay, as today.

## Out of scope

| Left out | Reason |
|---|---|
| Email, SMS and push | No service chosen. Customers see replies in their account |
| Support Analytics and Export (in the image) | Not requested |
| "Verified Customer" badge (in the image) | We do not verify customers |
| "Usually we respond within 24 hours" (phone image) | A promise you have not made |
| Help topic search and the mobile screens | The app is not built yet |
| Virus scanning | Needs a new service |
| Saved replies, merging tickets, automatic assignment | Not requested |

## Data and security

Migration `0024_support_tickets.sql`. Never edit 0001 to 0023. Functions are
`security definer` with an empty `search_path`, check the caller first, and are revoked
from `public` and `anon`.

### Tables
All in `private`: RLS on, no policies, no grants, as in 0022. Only functions reach them.

- **`support_tickets`**: `id` (bigint, shown as `TK-00142`), `customer_id` (cascade),
  `opened_by` (set null), `category`, `subject` (3 to 120 characters), `priority`,
  `status`, `assignee_id` (set null), `payment_id` and `worker_id` (optional, set null),
  `client_key` (uuid), `created_at`, `last_message_at`, `resolved_at`, `closed_at`,
  `reopened_count`. Unique `(opened_by, client_key)`.
- **`support_messages`**: `id`, `ticket_id` (cascade), `author_id` (set null), `side`
  (`customer` or `support`), `body` (1 to 4,000), `client_key`, `created_at`. Unique
  `(ticket_id, client_key)`, so a double click sends once.
- **`support_notes`**: `id`, `ticket_id` (cascade), `author_id` (set null), `body` (1 to
  2,000), `created_at`.
- **`support_attachments`**: `id` (uuid), `uploaded_by` (cascade), `message_id` (cascade,
  empty until sent), `object_key` (unique), `file_name` (1 to 120), `content_type`,
  `size_bytes`, `status` (`uploading`, `ready`), `created_at`.
- **`support_reads`**: `ticket_id`, `reader_id` (both cascade), `last_message_id`. Primary
  key `(ticket_id, reader_id)`. One row per customer or admin.

Categories: `payment`, `worker_complaint`, `account`, `technical`, `contact_unlock`,
`general`, `refund`. Statuses: `open`, `in_progress`, `pending_customer`, `resolved`,
`closed`. Priorities: `low`, `medium`, `high`.

Indexes: tickets by `(created_at desc, id desc)`, `(status, created_at desc)`,
`(customer_id, created_at desc)`, `(category, created_at desc)`,
`(assignee_id, created_at desc)` where assigned, unfinished `high` ones, `closed_at` where
closed, `resolved_at` where resolved, trigram on `subject`, and the foreign keys. Messages
and notes by `(ticket_id, id)`. Attachments by `message_id`, and by `created_at` where not
sent.

### Who may do what

| Action | Customer | Admin | Finance Admin | Super Admin |
|---|---|---|---|---|
| Open a ticket | Their own | For a customer | No | For a customer |
| Read and reply | Their own | All | Money categories | All |
| Notes, assign, priority, status | No | All | Money categories | All |
| Correct the category | No | Yes | No | Yes |
| See and link the payment | Choose their own | Only that one is linked | Yes | Yes |
| Customer's phone, link to their page | No | Yes | No (name and email only) | Yes |
| Reopen a Resolved ticket | By replying, 14 days | Yes | Money categories | Yes |
| Reopen a Closed ticket | No | No | No | Yes |

One function, `private.can_handle_ticket(role, category)`, decides this from
`private.role_has_permission`; there is no new permission. Turned-off admins and those
missing required two-factor are refused, as everywhere. A ticket the caller may not see
answers "not found", like one that does not exist.

A ticket can be assigned only to an active admin who can handle its category. When the
category, a role or an admin's access changes so that this is no longer true, the ticket
becomes unassigned.

### Status changes

| From | To | How |
|---|---|---|
| Open | In Progress | An admin, or the first admin reply |
| Open, In Progress | Pending Customer | An admin |
| Pending Customer | In Progress (Open when unassigned) | A customer reply, or an admin |
| Any unfinished | Resolved, Closed | An admin |
| Resolved | In Progress (Open when unassigned) | A customer reply within 14 days, or an admin |
| Resolved | Closed | An admin, or automatically after 14 days |
| Closed | Open | A Super Admin |

Anything else is refused. A Closed ticket is read-only for everyone. Every change locks the
ticket row; setting the value it already has does nothing.

### Functions

Customer (own tickets only, no customer id argument):

| Function | Job |
|---|---|
| `create_my_ticket(category, subject, body, payment_id, worker_id, attachment_ids, client_key)` | The payment must be theirs, the worker one whose contact they bought |
| `list_my_tickets(limit, offset)`, `my_unread_ticket_count()` | List, and replies not yet read |
| `get_my_ticket(id)` | Ticket, messages and files. Never notes, priority, assignee or an admin's name |
| `reply_to_my_ticket(id, body, attachment_ids, client_key)` | Reply, and reopen when allowed |
| `mark_my_ticket_read(id, upto)` | Read up to the newest message shown |

Admin:

| Function | Job |
|---|---|
| `admin_support_overview()` | Figures and tab counts for the tickets the caller may see |
| `admin_list_tickets(search, state, category, priority, assignee, sort, limit, offset)` | One page and its total (counts stop at 10,000) |
| `admin_get_ticket(id)` | Everything on the ticket. Phone needs `customers`, payment facts need `finance` |
| `admin_list_ticket_handlers(id)` | Admins it can be assigned to |
| `admin_create_ticket(customer_id, category, subject, body, priority, attachment_ids, client_key)` | Needs `customers`; the first message is from support |
| `admin_reply_to_ticket(...)`, `admin_add_ticket_note(id, body)` | Reply; private note |
| `admin_assign_ticket`, `admin_set_ticket_priority`, `admin_set_ticket_category`, `admin_set_ticket_status` | One change each |
| `admin_link_ticket_payment(id, payment_id)` | Needs `finance`; the payment must belong to the ticket's customer |
| `admin_mark_ticket_read(id, upto)` | For the calling admin only |

- **Search** covers the ticket number (`TK-00142`, `142`), subject, and customer name and
  email. Not message text. At most 80 characters, wildcards escaped.
- **Limits per account** (existing `consume_rate_limit`): 5 new tickets a day, 10
  unfinished at once, 30 replies and 30 uploads an hour. Admins: 120 replies an hour.

### Attachments
One new Edge Function, `support-files`, deployed with `verify_jwt = false` like the media
functions. It passes the caller's Clerk token to Postgres, which decides.

1. **Start.** The browser re-encodes images to WebP (longest side 2,000 px so receipts stay
   readable; this also removes location data). The function checks type and size, Postgres
   creates the row, and the function returns a presigned PUT URL (5 minutes) for a temporary
   key, `support-uploads/<attachment id>/<random>`. Type and length are signed.
2. **Check.** The function copies the file to its final key,
   `support/<attachment id>/<random>.<ext>`, then reads the copy's size and first bytes. A
   file that is not what it claims is deleted. Only the service role can mark one `ready`.
   Reason for the copy: the upload URL stays valid for minutes, so checking the uploaded
   object itself would let someone swap it afterwards.
3. **Send.** The message accepts only files that are `ready`, not used yet and uploaded by
   the same person.
4. **Open.** Postgres returns the key only to the ticket's customer or an admin who may see
   it. The link lasts 5 minutes, is never cached or stored, and PDFs carry
   `Content-Disposition: attachment`.

File names are display text only: control characters and paths are removed, and they never
become part of a key. Deleting a row queues `r2_delete_private`. The outbox worker must
accept `support/` and `support-uploads/` keys, and only for the private bucket.

### Audit log and notifications
- New audit area `support`, read with `customers`. Kinds: `ticket_created`,
  `ticket_customer_replied`, `ticket_replied`, `ticket_note_added`, `ticket_assigned`,
  `ticket_priority_changed`, `ticket_category_changed`, `ticket_status_changed`,
  `ticket_reopened`, `ticket_payment_linked`. They hold the ticket number, ids and old and new
  values. **Never the subject, a message, a note or a file name.** The new writes join
  `private.audit_action_area` and `lib/audit-actions.ts`.
- New notification category `support`, with its own switch:

| Event | Priority | Who |
|---|---|---|
| `ticket_created` | High when the ticket is, else Normal | Admins who can handle it |
| `ticket_customer_replied` (once an hour per ticket) | Normal | The assignee; everyone who can handle it when unassigned |
| `ticket_assigned` | Normal | The new assignee |
| `ticket_reopened` | High | As for a reply |

- Both the list and the bell check again that the admin may still see the ticket.
- `admin_save_notification_preferences` gains an optional `p_support`, so the live site keeps
  working until the new one is deployed.

### Live updates
Empty signals only, through `realtime.send`; the page then reads its data again.
- `support-admin`: any ticket change. Joined by admins with `customers` or `finance`.
- `support-customer:<user id>`: new replies and status changes, for that customer only.
  **A note, assignment or priority change sends nothing here**, so its timing gives nothing
  away.
- Two `select` policies on `realtime.messages`; no insert policy. Without a connection, the
  page refreshes when the tab gets focus. A half-written reply is kept.
- Customers connect only while the Support pages are open. The free plan allows 200
  connections; an admin tab reuses the one it has.

### Clean-up, caching, secrets
- Daily Cron job `support-housekeeping`: closes tickets resolved over 14 days ago, deletes
  tickets closed over 12 months ago, and deletes files never sent after 24 hours.
- `sync_clerk_user` also deletes a deleted customer's tickets and unsent files.
- Nothing is cached. No new package, service, secret or environment variable.

## Design
Source: `design/pc/Digital Workers Support Center.png`. The customer pages use the existing
account design, with the form from `design/phone/Digital Workers Support Screens.png`. Sizes
are estimated from the images. **No new colour token is needed**; text on tints uses `text`
or `green-700` for contrast. The page background is the existing `admin-background`.

### `/admin/support`
- **Sidebar and drawer:** "Support" with a headset, after Audit Logs.
- **Heading:** green headset, "Support & Complaints Center" (`text-h2`), "Manage customer
  support requests, complaints and inquiries." On the right, "New Ticket" (with
  `customers`).
- **Four figures**, white 16 px cards. Each opens the list with the same number of tickets:
  - Total Tickets (ticket icon, `info`).
  - Resolved (check, `success`): Resolved and Closed.
  - Open (clock, `warning`): status Open.
  - High Priority (exclamation mark, `error`): unfinished ones.
- **Two columns from 1280 px**, about 62% list and 38% details, the same workspace as
  Notifications.

**List card**
- Tabs with counts: All Tickets, Open, In Progress, Pending, Resolved, Complaints (worker
  complaints; hidden from finance). The current one is a green pill; the row scrolls on
  phones.
- Search, and selects for category, priority and assignee (Anyone, Me, Unassigned, each
  admin), then sort (newest, oldest). All in the URL.
- Table: #, Customer (photo or initials), Subject, Category (icon and word), Priority,
  Status, Date and View. Unread rows have a bold subject and hidden "New reply" text. The
  open row is `green-50`.
- When the card is too narrow for the table (container query, about 640 px), each ticket is
  a card with the same facts.
- Badges always have a word. Priority: High `error-50`, Medium `warning-50`, Low `info-50`.
  Status: Open `info-50`, In Progress `green-50`, Pending `warning-50`, Resolved `green-50`
  with a check, Closed `surface-muted`.
- "Showing 1–7 of 142 tickets" and the existing `Pagination`. Seven a page.

**Details card**
- "Ticket #TK-00142", priority badge, close button. Customer photo, name, email and phone
  (by permission), created date, and "Opened by <admin>" when an admin did.
- Subject, then Category, Status, Priority and Assigned to. The ones the role may change are
  selects.
- **Linked payment** (money categories). With `finance`: amount, worker, status, reference,
  open issue, refund, and "View Transaction", where checks and refunds already are; when none
  is linked, a choice from the customer's payments. Without it: "A payment is linked. A
  finance admin can review it."
- **Conversation**, oldest first: customer on the left (`info-50`), support on the right
  (`green-50`), with name, time and files (name, size, download). "Seen" under a reply the
  customer has read.
- **Reply box** (the image has none): text, attach button, "Send Reply".
- **Internal notes**, apart from the conversation: `warning-50`, a lock and "Only admins see
  this". "Add Note" opens a dialog, so a note is never typed into the reply box.
- Buttons: Assign (navy), Mark Resolved (green), Close Ticket (outline, asks first). On a
  finished ticket: Reopen, when allowed.
- Nothing open: "Choose a ticket to see its details." Below 1280 px the open ticket takes the
  list's place, with "Back to tickets".

`/admin/support/new` finds a customer with the existing customer search, then asks for
category, priority, subject and message. The customer page gets an "Open Ticket" button.

### `/account/support`
- "Support" in the account menu, with a count of unread replies. The "Need Help?" card and the
  Contact page link here.
- **Submit a Support Request:** issue type, subject, message, files, and by category a choice
  of their payment or unlocked worker. A hint asks them not to include card or PIN details.
- **Your Support Tickets:** number, subject, date, status, unread mark, "View Details".
- `/account/support/[id]`: conversation, status in plain words, reply box. Resolved: "Reply
  within 14 days to reopen". Closed: a link to open a new ticket.

### States
Loading skeletons, error card with retry, "No tickets yet", "No tickets match" with Clear
filters, not found, upload progress, file too big or wrong type, too many requests, and a
failed send that keeps the text. Figures, list and details load apart. New messages are
announced politely and never move focus. Check at 375, 768, 1024 and 1440 px.

## Steps
Each step leaves the app working, with lint, type check and tests passing.

### 1. Database
Write migration 0024 and `supabase/tests/support_0024.sql`. Extend the audit areas, action
map, notification rules, recipients, reads and preferences, `sync_clerk_user`, and unassign on
role change. Start each replaced function from its newest version. Run every migration and
test in a local PGlite, as for 0022. Done: the new checks pass and older ones give the same
results as before.

### 2. Files
`support-files`, with its rules in `_shared/support-rules.ts` (types, sizes, first bytes,
names, keys) and unit tests. Extend the outbox worker's key check. Done: a renamed `.exe`, an
SVG and an HTML file called `.pdf` are refused.

### 3. Data layer
`lib/support.ts` (pure: filters, URLs, mapping, allowed status changes, wording) with tests,
and in `lib/services/`: `support.ts`, `support-actions.ts`, `admin-support.ts`,
`admin-support-actions.ts`. Share the upload code in `lib/photo-upload.ts`. Text goes in
`lib/constants.ts`.

### 4. Customer pages
`app/account/support/` and `components/account/support/`, the menu item, and the two links.

### 5. Admin page
`app/admin/support/` and `components/admin/support/`: figures, list, details, conversation,
notes, actions, linked payment, new ticket. Add the menu item, the customer page button and
the audit log and notification wording.

### 6. Live updates
Make `lib/services/notification-signal.ts` accept a topic, sharing one connection per tab, and
use it on the Support pages.

### 7. Close out
Previews in `/design-system/admin/` with demo data for every state, screenshots at the four
widths compared with the image, and updates to `docs/admin.md`, `docs/account.md` and
`docs/architecture.md`. Add support messages, files and the 12 months to the draft Privacy
page, which keeps its "Draft" notice.

## Verification
Database checks, signed out and as two customers, a suspended customer, Admin, Finance Admin,
Super Admin, a turned-off admin and one missing required two-factor:
- **Ticket creation:** every category and its first priority; sent twice gives one ticket;
  someone else's payment, or a worker not bought, is refused; each limit holds.
- **Ownership:** customer B reading, replying to, marking or opening a file of customer A's
  ticket gets "not found".
- **Roles:** finance sees only money categories in the list, figures, search, files, bell and
  by direct call; an Admin never receives an amount or reference.
- **Notes:** no customer function returns one, its count, author or time; a note sends no
  customer signal.
- **Assignment:** only to someone who can handle it; category and role changes unassign.
- **Statuses:** every allowed change, every refused one, day 13 and day 15 after resolving, and
  reopening Closed as Admin and Super Admin.
- **Messages and reading:** order, double send, unread for each person apart, "Seen".
- **Files:** wrong type, size or first bytes; a file still uploading, used already or uploaded
  by someone else; a fourth file; an upload replaced after its check.
- **Payment disputes:** someone else's payment cannot be linked; no ticket function changes a
  payment, refund or purchase. Not paid, paid twice and refunded each show correctly.
- **Notifications and audit log:** right people and priority; none of the ticket's text in
  either.
- **Clean-up:** 14 days, 12 months, 24 hours, account deletion, and the file deletes queued.
- **Realtime policies:** own topic allowed; another customer's, the admin topic as a customer,
  and sending refused.

Then unit tests, lint, type check, tests and build; the browser at 375, 768, 1024 and 1440 px
and with the keyboard only.

End to end, on the real project: a customer reports a payment problem with a PDF; the bell goes
up without a reload; a finance admin opens the linked payment, adds a note and replies; the
customer sees the reply but no note, answers, and the ticket is resolved.

**Measures**, readable from these tables with SQL: time to first reply, time to resolve, share
reopened, and tickets per category.

## What only the owner can do
1. Approve deploying `support-files` and the new `outbox-worker`, then applying migration 0024,
   in that order. Reason: the old worker would refuse the new file keys.
2. Check that the private bucket's CORS rules allow uploads from the site's address, as they do
   for worker photos.
3. Merge and deploy the site.
4. Review the new Privacy page text.

## AGENTS.md updates
- Section 6: the `customers` permission covers every ticket and `finance` only the money
  categories; internal notes have their own table and no customer function reads it.
- Section 7: a support ticket never changes a payment; refunds stay on the payment page.
- Section 8, Media storage: support files are private, checked on a copy the uploader cannot
  write to, and opened through 5-minute links. This also changes "Uploads are admin only".
- Section 8: Realtime also has the `support-admin` and `support-customer:<id>` topics, empty
  signals only. Replaces "a private channel per admin".
- Section 8: closed tickets are deleted after 12 months, and the audit log never holds their
  text.

## Result
Built on 2026-12-27. The `support-files` and `outbox-worker` functions and migration 0024 are
live since 2026-12-27; the site follows when this branch is merged. **Not checked:** the
end-to-end check on the real project (sign in, tickets, uploads, live updates).

- 299 database checks pass, and the older suites give the same results as before. The unit
  tests, lint, type check and build pass. Every preview was checked in the browser.
- Added to the plan: small database functions for uploads (`start_support_upload`,
  `claim_my_support_upload`, `finish_support_upload`, `discard_my_support_upload`,
  `support_attachment_keys`) and `admin_list_ticket_payments`. A PDF's download header is set
  on the checked copy.
- Differences from the image: no Export, Support Analytics or "Verified Customer" badge, which
  were not in the request; "All Priorities" instead of "All Priority"; "Resolved" in the tabs
  also counts closed tickets; the narrow table hides photos and category icons so that the
  subject has room; the reply box, notes and ticket fields are additions.
- Not measured yet: whether the browser downloads a PDF with its own name from the real bucket.
