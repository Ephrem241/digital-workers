# 0013 · Admin customer management

**Date**: 2026-12-19
**Status**: Accepted

## Goal
An administrator finds, views, edits, suspends, restores, notes, messages and
exports customer accounts from the approved Customer Management design. The
database enforces every rule, and no action removes a purchase or a payment.

Design: `design/pc/Digital Workers Customer Dashboard.png`.

## Decisions

User choices (2026-12-19):
- **Phone is optional and typed in**, by the customer on their Profile page or
  by an admin. It is not verified. Without one, pages say "Not provided".
- **Suspending blocks new activity only**: unlocks, payments, new favourites
  and profile edits. The customer can sign in, sees a notice, and still reads
  the contacts they bought.
- **Messages are in-account**, from approved templates. No email or SMS.
- **Private admin notes are built**, as the design's "Add Note" shows.

From the task and AGENTS.md:
- **Extend the existing module.** `/admin/customers`, its functions, the
  `customers` permission and the audit log stay.
- **Supabase is the backend.** Rules are Postgres functions and RLS.
- **"Frequent" replaces the design's "VIP".** Reason: the task names it so.

Defaults picked:
- **Frequent means three or more contacts bought**, not counting removed
  access. One constant in Postgres holds the number.
- **Active means not suspended and not deleted**, the same as the Status
  column. It does not mean "recently signed in", which we do not record.
- **Spending is for the `finance` permission** (spec 0010), so in practice
  only a Super Admin sees it on these pages. The Admin role sees purchase
  counts and no amounts, sort or export column for money.
- **Spending counts `succeeded`, `live` payments.** Today's customer total
  also counts test payments; this fixes it.
- **Editable: name and phone.** Email belongs to Clerk, and roles are SQL only.
- **Suspending needs a reason**, seen by admins only. Today it is optional.
- **The database keeps the names `disabled_at` and `disabled_reason`**; the
  screens say "Suspended". Reason: payment functions already read them.
- **Customer IDs like CU00123** come from a new number column, admin only.
- **Profile images come from Clerk** through the webhook, as a URL. Others
  show initials. An existing customer's image appears after their next change
  in Clerk. Reason: a copy in R2 would be a second place to delete it from.
- **Export is CSV**, at most 5,000 rows, for the `customers` permission. Each
  export is logged with its row count and limited to 10 an hour per admin.
- **Row checkboxes choose what to export.** No bulk suspend: each suspension
  needs its own reason.
- **Trends:** only New Registrations shows a percentage. Past totals of active
  and frequent customers were never recorded, so a trend would be invented.
- **20 customers per page**, as on the other admin lists. The image shows 6.
- **No notification bell and no "Account login" activity.** We hold neither.
- **No new dependency or service.**

## Out of scope
- Email, SMS, push, free-text messages and customer replies.
- Verifying phone numbers, blocking sign-in in Clerk, ending sessions.
- Creating or deleting customer accounts, bulk suspend, giving roles.
- Reports, Settings, payment provider work and the mobile app.

## Data and security

Migration `supabase/migrations/0017_admin_customer_management.sql`, applied
after 0016. Never edit 0001 to 0016. Functions whose arguments or return type
change are dropped and recreated with their grants.

### Tables
**`public.profiles`**, new columns:
- `customer_number` bigint identity, unique. Not granted to customers.
- `phone_e164` text null, same format check as `worker_contacts`. The owner
  may read it; writes go through functions only.
- `image_url` text null, at most 500 characters, must start with
  `https://img.clerk.com/`.

**`public.customer_notes`**: `id` bigint identity, `customer_id` (cascade),
`body` (1 to 1,000), `author_id` (set null), `created_at`.

**`public.message_templates`**: `key` (primary key), `title`, `body`,
`is_active`, `sort_order`. Seeded by the migration; changed only with SQL.

**`public.customer_messages`**: `id` uuid, `customer_id` (cascade),
`template_key`, `title`, `body` (copied, so history keeps what was sent),
`sent_by` (set null), `created_at`, `read_at` null.

The three new tables have RLS on, no policies and no grants. Reason: only the
functions below reach them, so no client can read a note or fake a message.

**Approved templates** (approving this spec approves the text):

| Key | Title | Body |
|---|---|---|
| `check_details` | Please check your details | Please open your Profile page and check that your name and phone number are correct. |
| `payment_review` | We are checking a payment | We are checking one of your payments. You don't need to do anything. Your purchase history shows its current status. |
| `refund_recorded` | A refund was recorded | We recorded a refund for one of your purchases. See your purchase history for details. |
| `account_restored` | Your account is active again | You can unlock contacts and save workers again. |

### What suspension blocks
- Already blocked: `start_contact_unlock`, `create_contact_payment`.
- Added: `save_worker`, `set_my_phone`, and the "update own name" policy on
  `profiles`. Functions refuse with `DW015`.
- Still allowed: reading bought contacts, purchases, favourites and messages,
  and removing a favourite.
- `record_verified_payment` does not change. A payment already open when the
  account is suspended still gives access once verified, because they paid.

### Admin functions
All are `security definer` with an empty `search_path`, check
`has_admin_permission('customers')` first, act only on `role = 'customer'`
(`DW004`), and are granted to `authenticated`.

| Function | Job |
|---|---|
| `admin_list_customers(p_search, p_status, p_joined_from, p_joined_to, p_activity, p_sort, p_limit, p_offset)` | One page and the total |
| `admin_customer_stats(p_from, p_to)` | Total, active, frequent, new in the period and in the one before |
| `admin_get_customer(p_id)` | Account, counts, spending (null without `finance`) |
| `admin_list_customer_contacts(p_id, p_limit, p_offset)` | Contacts bought: worker, date, access kept or removed. Price only with `finance` |
| `admin_list_customer_favorites(p_id, p_limit, p_offset)` | Saved workers |
| `admin_list_customer_activity(p_id, p_limit, p_offset)` | Audit events about this customer, joined with current favourites by date |
| `admin_update_customer(p_id, p_full_name, p_phone)` | Name (1 to 80) and phone (empty clears it) |
| `admin_set_customer_disabled(p_id, p_disabled, p_reason)` | Suspend (reason required, `DW012`) or restore |
| `admin_list_customer_notes`, `admin_add_customer_note`, `admin_delete_customer_note` | Only the author or a Super Admin deletes |
| `admin_list_message_templates`, `admin_list_customer_messages`, `admin_send_customer_message(p_id, p_template_key)` | At most 5 messages to one customer a day (`PT429`) |
| `admin_export_customers(<list filters>, p_ids)` | All matches or the chosen ids, as one JSON value |

- `admin_list_customer_payments` is unchanged and needs `finance`.
- **No function here returns a worker's phone number.**
- **Search** covers name, email, customer phone and CU number. "0911…" also
  matches "+251911…".
- **Status:** `active`, `suspended`, `deleted`. The old `disabled` value stays
  valid. **Activity:** `none`, `bought`, `frequent`.
- **Sort:** `recent` (default), `oldest`, `name`, `purchases`, `spent`.
  `spent` without `finance` falls back to `recent`, so the order reveals
  nothing. Unknown values also fall back.
- **Export returns JSON, not rows.** Reason: the API cuts row results at its
  own limit, which would silently shorten the file.
- A deleted account can be viewed, but not edited, suspended or messaged.

### Customer functions
- `set_my_phone(p_phone)`: 20 changes an hour.
- `list_my_messages()` (newest 20) and `mark_my_message_read(p_id)`: the
  caller's own only. Someone else's id answers "not found".

### Clerk webhook
- `sync_clerk_user` gains `p_image_url text default null`, so the webhook that
  is live today keeps working between the migration and its redeploy.
- `clerk-user.ts` sends the URL only when Clerk says the user has an image and
  the host is `img.clerk.com`.
- A deleted account also loses its phone, image, suspension reason, notes and
  messages. Purchases and payments stay.

### Audit
Ids and field names only, never a name, phone, note or reason.
- New kinds: `customer_details_changed`, `customer_note_added`,
  `customer_note_deleted`, `customer_message_sent` (template key),
  `customers_exported` (row count).
- `customer_details_changed` is written only when a signed-in person made the
  change. Reason: webhook updates would fill the log.

### Indexes
- Trigram: `profiles.full_name`, `profiles.phone_e164` (email has one).
- `private.audit_events (profile_id, occurred_at desc, id desc)`.
- `customer_notes (customer_id, id desc)`.
- `customer_messages (customer_id, created_at desc)`.

### Caching, queue, secrets
- Nothing is cached, nothing goes to the outbox, and no new secret is needed.

## Design
Inside the existing admin shell, on `admin-background`. Colours, radii and
shadows come from section 4 of AGENTS.md. **No new token is expected.** Sizes
are estimates from the image.

### List, `/admin/customers`
1. **Heading:** `UsersRound` in green, "Customer Management" (`text-h1`),
   "Manage customer accounts, view activity and monitor platform usage."
   Right: the existing period picker, default last 30 days. It sets the New
   Registrations card only, and its label says so.
2. **Four cards** (4, then 2 columns): Total Customers (`UsersRound`, navy),
   Active Customers (`ShoppingCart`, green), New Registrations
   (`UserRoundPlus`, accent, with the percentage), Frequent Customers
   (`Crown`, info, "3 or more contacts").
3. **Toolbar:** search ("Search customers by name, email or phone…"), Account
   Status, Purchases, Joined from and to, Sort by, Clear Filters. On the
   right, Export (outline, `Download`) and Add Note (green, `Plus`), which
   acts on the customer in the side panel.
4. **Table from 1024 px:** checkbox, avatar with name and CU number, email
   over phone, status, purchases, spent (`finance` only), joined, actions.
5. **Row actions:** View (`Eye`), Edit (`Pencil`), and a `…` menu with Send
   message, Add note, and Suspend or Restore.
6. **Cards** below 1024 px, with the same data and actions.
7. **Side panel from 1280 px:** "Customer Details" for the chosen customer,
   or the first row. Avatar, contact details, status; Account Information;
   three recent activities with "View All"; Send Message and Suspend Account.
   Below 1280 px, View opens the full page.
8. **Footer:** "Showing 1–20 of 24,560 customers" and the shared pagination.

Search, filters, sort, period, page and chosen customer live in the URL.
Changing a filter returns to page 1. The filters work as a plain GET form.

### Details, `/admin/customers/[id]`
"Back to customers", then the profile header with Edit, Send Message, and
Suspend or Restore. Below, two columns from 1024 px:
- **Left:** Purchased Contacts, Purchase History (payments, `finance` only),
  Favorites.
- **Right:** Account Information, with who suspended the account, when and
  why; Notes; Messages sent, with read or unread; Recent Activity.

The long lists page on their own URL parameters.

### Dialogs
Edit, suspend, restore, add note, delete note, send message (choose a
template and see its exact text) and export (states the row count and that
the file holds personal data). They use the existing `Dialog` and
`ConfirmDialog`. Suspend says "Contacts this customer bought stay available
to them."

### Customer side
- `/account/profile`: an optional phone field with its own Save, and the hint
  "Only our team can see this."
- `/account`: unread messages above the overview, each with "Mark as read",
  and a "Messages" list of the newest 20.
- All account pages: a suspended notice with a link to Contact.
- Saving a worker while suspended explains why it did not work.

### States
- **Loading:** skeletons shaped like the cards, table, panel and details.
- **Empty:** "No customers yet"; "No customers match these filters" with Clear
  Filters; one line for each empty section of the details page.
- **Error:** the existing "Could not load this page". A failed panel or
  section shows its own error and leaves the rest usable.
- **Success:** the existing toast. **No permission:** `/admin/no-access`.

### Differences from the image
VIP is "Frequent"; no bell; no invented percentages; pill buttons (section 4);
"Add Note" and "Export" share the toolbar row; more filters, as the task asks.

Check at 375, 768, 1024, 1280 and 1440 px.

## Steps

### 1. Migration and database tests
Load the `supabase` and `supabase-postgres-best-practices` skills. Write 0017
as above and `supabase/tests/admin_customers_0017.sql` in the style of
`admin_workers_0016.sql`: one transaction that rolls back. Start each changed
function from its latest version (`save_worker` is in 0015; `sync_clerk_user`
in 0009). Update older tests only where this plan changes a rule, and list each
change. Run every migration and test in PGlite from a temporary folder. Done:
every check is `ok = true`.

### 2. Clerk webhook
Extend `_shared/clerk-user.ts` and its tests, and pass the image URL on.

### 3. App logic and reads
`lib/admin-customers.ts` (pure, tested): filters, URLs, row mappers, forms,
CU numbers and CSV building. CSV cells that start with `=`, `+`, `-`, `@`, a
tab or a line break are prefixed, so a spreadsheet never runs a customer's
name as a formula. Update `lib/services/admin.ts`, `admin-actions.ts` and
`lib/admin-activity.ts`. `lib/media.ts` lets `https://img.clerk.com/` images
through the loader with a width. All text goes in `lib/constants.ts`. Read the
Next.js guides in `node_modules/next/dist/docs/` first.

### 4. List page
Cards, period picker, toolbar, table, cards, side panel, pagination, dialogs
and export. Export is a `POST` route that checks the permission and answers
`Cache-Control: no-store`.

### 5. Details page
All sections with their own paging, states and actions.

### 6. Customer side
Phone field, messages and the suspended notice.

### 7. Docs and checks
Update `docs/admin.md` and `docs/auth.md`. Add demo versions of both admin
pages under `/design-system/admin`, with marked demo data and no phone
numbers. Run the verification.

## Verification
- **SQL, access:** each admin function as signed out, customer, Admin, Super
  Admin and Finance Admin. Finance Admin and customers are refused. Direct
  reads and writes of the three new tables are refused for everyone.
- **SQL, isolation:** customer A cannot read B's profile, phone, messages,
  notes, favourites, purchases or payments, nor mark B's message as read.
- **SQL, suspension:** unlock, payment, new favourite, name and phone are
  refused. Bought contacts are still readable, while an unbought one is not.
  Purchase and payment rows are identical before and after suspend and
  restore. A payment opened before the suspension still gives access, and
  recording it twice gives one purchase. Restoring allows everything again.
  Admin accounts cannot be suspended.
- **SQL, money:** the Admin role gets null for every amount, and `spent` sort
  changes nothing. Test and refunded payments are not counted.
- **SQL, lists:** each filter, sort and page; phone search in both formats;
  `%` and `_` as literal text; statistics against known fixtures.
- **SQL, records:** one audit event per action with no personal text, the
  export limit, the daily message limit, note deletion rules, and the clean-up
  when Clerk deletes an account.
- **Unit tests:** filters, URLs, mappers, forms, CSV escaping, image URLs.
- **Browser:** both demo pages and all dialogs by keyboard, at every width,
  with reduced motion and no sideways scrolling. Then, with test accounts:
  edit, note, message, suspend, sign in as that customer, restore, export.
- `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build`.

**Going live:** apply 0016 if it is not applied yet, then 0017, then redeploy
`clerk-webhook`, then deploy the website.

## AGENTS.md updates
- Section 6: suspending a customer blocks new activity, never access to bought
  contacts, and needs a reason.
- Section 6: customer phone numbers are optional, unverified, and seen only by
  their owner and the `customers` permission.
- Section 6: messages to customers use approved templates from
  `message_templates`.
- Section 3: the Clerk webhook also syncs the profile image URL.
- Section 8: exports of personal data are permission checked, limited and
  logged in Postgres.

## Result
Added at close-out.
