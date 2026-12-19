# 0011 · Admin worker management

**Date**: 2026-12-19
**Status**: Done

## Goal
An administrator finds, creates, edits, verifies, rejects, suspends, restores,
prices and publishes workers from the approved Worker Management design, one
at a time or in bulk. The database enforces every rule, and a customer who
bought a contact keeps it whatever happens to the profile.

Designs: `design/pc/Digital Workers Management Dashboard.png` (list) and
`design/pc/Digital Workers_ Add New Worker Dashboard.png` (form).

## Decisions

User choices (2026-12-19):
- **Up to 5 photos per worker, one main.** Customers see only the main photo.
  The public profile page gets no gallery.
- **Photos stay private until the worker is public.** Originals live in the
  private R2 bucket. Going public copies the main photo to the public bucket;
  hiding, suspending or rejecting removes the copy. Restoring brings it back.
- **Full name and email are stored, admin only.** No date of birth, because
  nothing uses it. Customers see the separate display name.
- **Verification is a checklist and a note**, saved with each decision. No ID
  copies are stored.

From the task:
- **Only verified workers are public.** Today pending workers are public too
  (spec 0003). The 2 pending demo workers in the live database disappear from
  the site.
- **Supabase, not NestJS** (specs 0009 and 0010). "NestJS endpoints" are
  Postgres functions, RLS and Edge Functions.

Defaults picked:
- **Extend the existing module.** Same tables, routes, `workers` permission
  and audit log. Admin and Super Admin manage workers; Finance Admin cannot.
- **Suspended stays a value of `verification_status`**, and the status before
  it is remembered. Reason: every public rule already reads that column, and
  restore must not turn a rejected worker into a verified one.
- **Draft means not published** (`is_listed = false`). Publishing and
  verification are separate: a published, pending worker goes live the moment
  it is verified.
- **A draft needs** display name, profession, category, city and price.
  **Publishing also needs** a phone number, description, one skill, one
  language and recorded consent. Reason: customers pay for the phone number.
- **Verifying needs "ID seen" and "Phone confirmed" ticked**; "References
  called" is optional. Rejecting and suspending need a note.
- **No bulk verify or reject.** Reason: each worker needs their own checks.
  Bulk actions are publish, unpublish, suspend, restore and set price, at most
  100 workers at once.
- **A phone number with buyers can be changed, not removed.** Reason: today
  clearing the field takes it away from people who paid.
- **Refunds keep their rule**: an admin may still revoke access with a refund.
- **City and area.** City is a list (`LOCATIONS`) and stays the public
  location. Area is free text, optional, admin only. Reason: the two together
  narrow down where a worker lives.
- **Availability keeps its four values**; the design's "Available Anytime" is
  our "Flexible".
- **The description is plain text**, with no formatting toolbar. Reason: the
  site shows plain text, and rich text needs sanitising in two apps.
- **No average rating.** We hold no ratings. The fifth card shows Drafts.
- **Worker IDs like DW00123** come from a new number column, admin only.
- **20 workers per page.** The image shows 5.
- **No notification bell**, as in spec 0010.
- **No new dependency.** Dialogs use the native `<dialog>`; upload progress
  uses `XMLHttpRequest`, because `fetch` reports none.

## Out of scope
- A public photo gallery, ID document upload, CSV import or export, ratings,
  notifications, the mobile app.
- Managing the list of cities in the database.
- Cleaning up a photo uploaded to R2 whose save then failed. It stays in the
  private bucket, unreferenced.

## Data and security

Migration `supabase/migrations/0015_admin_worker_management.sql`. Never edit
0001 to 0014. Functions whose return type or arguments change are dropped and
recreated with their grants.

### Tables
**`public.workers`**, new columns, none granted to `anon` or `authenticated`:
- `worker_number` bigint, generated always as identity, unique.
- `area` text null, at most 80 characters.
- `suspended_from` text null: `pending`, `verified` or `rejected`. A check
  allows a value only while the status is `suspended`.

**`public.worker_private_details`**: `worker_id` (primary key, cascade),
`full_name` (1 to 120) null, `email` (at most 254, simple format check) null,
timestamps. One row per worker at most.

**`public.worker_photos`**: `id` uuid, `worker_id` (cascade), `photo_key`
(unique, same format check as `workers.photo_key`), `is_main`, `created_at`.
A partial unique index allows one main photo per worker.

**`public.worker_status_history`**: `id` bigint identity, `worker_id`
(cascade), `old_status` null, `new_status`, `checks` text[] (subset of
`id_seen`, `phone_confirmed`, `references_called`), `note` (at most 500) null,
`actor_id` text null, `created_at`. Rows are only ever added. No backfill:
past decisions were never recorded.

The three tables have RLS on, no policies and no grants, so only the functions
below reach them. Reason: no client can read an email or fake a history row.

### Closing two gaps in purchased access
- `contact_purchases.worker_id` becomes `on delete restrict` (today cascade).
  A bought worker cannot be deleted by any path.
- A `before delete` trigger on `worker_contacts` refuses while a purchase
  exists for the worker that is not revoked (`DW008`).
- `insert`, `update` and `delete` on `workers` and `worker_contacts` are
  revoked from `authenticated`, and their admin write policies dropped. The
  app already writes only through functions. Reason: a direct API write would
  skip the checklist, the note and the publishing rules.

### Public rule
Public means `is_listed`, status `verified` and an active category. It
replaces `in ('pending', 'verified')` in: the `workers` select policy,
`start_contact_unlock`, `save_worker`, `list_my_saved_workers`,
`get_my_dashboard_summary`, `get_checkout`, `create_contact_payment`. Before
writing, search all migrations for `verification_status` and `is_listed`, and
list any place missed. `record_verified_payment` does not change: a payment
already open when a worker is suspended still gives access once verified.

### Functions
All are `security definer` with an empty `search_path`, check
`has_admin_permission('workers')` first, and are granted to `authenticated`.

| Function | Job |
|---|---|
| `admin_list_workers(p_search, p_category_slug, p_location_slug, p_status, p_sort, p_limit, p_offset)` | One page and the total. Search covers display name, full name, profession, skills and DW number. Status: `verified`, `pending`, `rejected`, `suspended`, `draft`, `published`. Sort: `recent` (default), `oldest`, `name`, `experience`, `price-low`, `price-high`; unknown falls back to `recent` |
| `admin_worker_counts()` | Total, per status, drafts |
| `admin_worker_locations()` | Cities in use, for the filter |
| `admin_get_worker(p_id)` | Everything on one worker, with photos and purchase count |
| `admin_list_worker_history(p_id)` | Newest 50 decisions with the admin's name |
| `admin_save_worker(...)` | Create or edit. Creating may include a first decision with checks and a note; editing never changes the status |
| `admin_review_worker(p_id, p_decision, p_checks, p_note)` | `verified`, `rejected` or `pending` |
| `admin_update_workers(p_ids, p_action, p_note, p_price_santim)` | `publish`, `unpublish`, `suspend`, `restore`, `set_price`. Used for one worker and for bulk |
| `admin_add_worker_photo`, `admin_set_main_photo`, `admin_remove_worker_photo` | Photo rows. The first photo becomes main; removing the main one promotes the oldest left. Replace `admin_set_worker_photo` |
| `admin_delete_worker(p_id)` | Unchanged rule |

- **Status moves:** pending, verified and rejected can each become either of
  the other two through a review. Any of them can be suspended. Suspended can
  only be restored, to `suspended_from`. Anything else is refused (`DW009`).
- **Publishing** checks the missing items and returns them by name (`DW010`),
  both when turning it on and when saving a published worker.
- **Bulk** returns one row per worker: id, ok, error code. One failure does
  not undo the others. Rows are locked in id order, so two admins cannot
  deadlock. More than 100 ids, or none, is refused (`22023`).
- The sixth photo is refused (`DW011`) while the worker row is locked.

### Photos
- All originals go to the private bucket under
  `workers/<worker_id>/<32 hex>.webp`.
- `workers.photo_key` keeps its meaning: the public copy of the main photo, or
  null. Every public page, the mobile app and the cache purge stay as they are.
- A trigger on `workers` and `worker_photos` compares what should be public
  with what is. Going public or changing the main photo queues
  `r2_publish_photo` with the source key and a new public key. Leaving public
  clears `photo_key` and queues `r2_delete_public`, in the same transaction.
- The outbox worker copies the object between buckets, then calls
  `finish_photo_publish` (service role only). That function sets `photo_key`
  only if the worker is still public and the photo still main; otherwise it
  queues the new copy for deletion.
- Removing a photo or deleting a worker queues `r2_delete_private`.
- The check `workers_hidden_has_no_photo` becomes "a worker that is not
  published and verified has no `photo_key`".
- **Delay:** a photo appears publicly within about a minute, when the cron job
  runs, plus up to 60 s of cache. The public page shows initials until then.
  Removal from the database is immediate.

### Edge Functions
- `media-upload-url` signs for the private bucket and no longer refuses hidden
  workers. It refuses at 5 photos and for a worker without recorded consent.
- `media-view-url` (new): body is up to 100 photo ids. Checks the `workers`
  permission, reads the keys through a function that checks it again, and
  returns GET URLs that expire in 5 minutes. Answers `Cache-Control: no-store`.
- `outbox-worker` learns the two new job kinds.

### Audit
Events hold ids only, as today.
- New kinds: `worker_rejected`, `worker_restored`, `worker_photo_added`,
  `worker_photo_removed`, `worker_main_photo_changed`, and
  `worker_private_details_changed` (field names only).
- The trigger on `workers` stops reporting `photo_key`. Reason: the outbox now
  sets it, and the log would blame "System" for an admin's change.
- A bulk action writes one event per worker. Notes stay in the history table,
  never in the log.

### Indexes
- `workers (verification_status, created_at desc, id)`
- `workers (location_slug, created_at desc, id)`
- Trigram indexes on skills (through an immutable helper) and on
  `worker_private_details.full_name`.
- `worker_photos (worker_id, created_at)`
- `worker_status_history (worker_id, id desc)`

### Caching, secrets
- Admin pages are never cached. Every write expires the public worker tag, as
  today.
- Uses the existing secret name `R2_PRIVATE_BUCKET`. No new secret.

## Design
Both pages sit in the existing admin shell (spec 0010), on
`admin-background`. Colours, radii and shadows come from section 4 of
AGENTS.md. **No new token is expected.** Sizes are estimates from the images.

### List, `/admin/workers`
1. **Heading:** `UsersRound` in green, "Worker Management" (`text-h1`), "Manage
   worker profiles, verify information and keep the marketplace quality high."
   Right: "Add New Worker" (green, `Plus`), and "Manage categories" as outline.
2. **Five cards** (5, 3, then 2 columns): Total Workers (`UsersRound`, navy),
   Verified (`ShieldCheck`, green), Pending Review (`Clock`, accent),
   Suspended (`CirclePause`, error), Drafts (`FileText`, muted).
3. **Tabs with counts:** All Workers, Verified, Pending, Suspended, Rejected,
   Drafts. The current one is green with white text. They scroll sideways
   inside their own row on phones.
4. **Right of the tabs:** "Sort by" select, and the grid and list switch
   (`LayoutGrid`, `List`) with the current one green.
5. **Filter row:** search ("Search workers by name, profession or skills…"),
   All Categories, All Locations, Clear Filters (`RotateCw`, green outline).
   Selects apply at once; search applies on Enter or the button. It also works
   as a plain GET form without JavaScript.
6. **Table from 1024 px:** checkbox, photo (64 px), name with a tick only when
   verified and the DW number below, profession chip, city, experience, status
   badge, price, actions.
7. **Row actions:** View, then the most useful next step (Verify when pending,
   Restore when suspended, otherwise Edit), then a `…` menu with the rest:
   Edit, Publish or Unpublish, Set price, Suspend.
8. **Cards** below 1024 px and in grid view (3, 2, then 1 column), with the
   same data and actions.
9. **Bulk bar** when something is ticked: "3 selected", the five actions, and
   Clear. Selection covers the current page only. After a bulk action, the
   result names each worker that failed and why.
10. **Footer:** "Showing 1–20 of 1,248 workers" and pages as
    `1 2 3 … 63`. The shared `Pagination` gains the ellipsis above 7 pages;
    shorter lists look the same.

All state (search, filters, tab, sort, view, page) lives in the URL. Changing
any filter returns to page 1.

### Add, `/admin/workers/new`
"Back to Workers", a green `Plus` circle, "Add New Worker", "Create a new
professional profile for the Digital Workers directory.", and a green note:
"Only approved workers will be visible to customers." Two columns from
1024 px, one below, with numbered cards:

1. **Profile Photos:** dashed drop zone (`CloudUpload`, also a button), JPG,
   PNG or WebP. Previews with a tick on the main one, "Make main" and remove
   on the others, and "3 photos added". Each shows its upload progress. A hint
   says photos need the worker's consent.
2. **Personal Information:** Full Name (private), Display Name (public),
   Phone Number, Email (optional).
3. **Worker Category:** Category, Profession, Experience.
4. **Location:** City, Area (optional, private).
5. **Professional Details:** Skills and Languages as chips you type and remove,
   Availability, Contact Unlock Price (with "ETB", not "$"), Description with
   a character count.
6. **Verification & Status:** Pending, Verified or Rejected. Verified shows the
   checklist, Rejected shows a required note. Consent checkbox. "Publish
   Profile" switch, with "Goes live once verified" while pending.
7. **Actions:** "Save as Draft" (saves unpublished) and "Create Worker".

Private fields carry a "Only admins see this" hint. Saving creates the worker
first, then uploads the photos. If a photo fails, the worker is kept and the
page offers a retry; a second click never creates a second worker.

### View, `/admin/workers/[id]`
Photos, details, private details, phone, price, badges and purchase count on
the left. On the right: a review panel (decision, checklist, note), Suspend or
Restore, Publish or Unpublish, price, verification history, and delete. Says
"Customers who bought this contact keep it" beside Suspend.

### Edit, `/admin/workers/[id]/edit`
The same form with the saved values. Section 6 shows the status and links to
the review panel instead of changing it. Photo changes save at once.

### States
- **Loading:** skeletons shaped like the cards, table and form.
- **Empty:** "No workers yet" with Add New Worker; "No workers match these
  filters" with Clear Filters.
- **Error:** the existing "Could not load this page"; per field messages with
  focus on the first one.
- **Confirmation dialogs:** suspend, unpublish, reject, remove photo, delete,
  and every bulk action with its count. Focus is trapped and returns to the
  button; Escape cancels.
- **Success:** a toast with `role="status"` that stays 6 seconds, pauses on
  hover and focus, and can be closed.
- **No permission:** the existing `/admin/no-access`.

### Customer pages, only what the public rule forces
- The "Verified only" filter on `/browse` is removed, because every result is
  verified. An old `?verified=1` link still works.
- Copy that says pending workers are listed is corrected.

Check at 375, 768, 1024 and 1440 px.

## Steps

### 1. Migration and database tests
Load the `supabase` and `supabase-postgres-best-practices` skills. Write 0015
as above and `supabase/tests/admin_workers_0015.sql` in the style of
`admin_0014.sql`: one transaction that rolls back. Update older test files
where this plan changes a rule, and list each change. Run all migrations and
tests in PGlite from a temporary folder, with no project dependency. Done:
every check is `ok = true`.

### 2. Edge Functions
Update `_shared/media-rules.ts` and `_shared/r2.ts` (presigned GET, copy
between buckets) with unit tests, then `media-upload-url` and
`outbox-worker`, and add `media-view-url`.

### 3. App logic and reads
`lib/admin-workers.ts` (pure, tested): list parameters, URLs, row mappers,
publish requirements, allowed status moves, page window. Extend the form
validation in `lib/admin.ts`. Update `lib/services/admin.ts`,
`admin-actions.ts` and `types/`. All text goes in `lib/constants.ts`. Read the
Next.js guides in `node_modules/next/dist/docs/` first.

### 4. Shared pieces
Confirm dialog, toast, chip input, row menu, and the ellipsis in `Pagination`.
Show them on `/design-system`.

### 5. List page
Cards, tabs, filters, sort, table, grid, row actions and bulk bar.

### 6. Add, view and edit pages
The form with photos and upload progress, the view page with the review panel
and history, and the edit page. Links that opened the edit page at
`/admin/workers/[id]` now open the view page.

### 7. Customer pages
Apply the public rule's effects. Purchased contacts of suspended and hidden
workers still show in the account area, with initials for the photo.

### 8. Visual pass and docs
Preview list, grid, empty, add and view on `/design-system` (development only)
with marked demo data and no phone numbers. Screenshot at four widths, compare
with the designs and fix. Update `docs/admin.md` and `docs/architecture.md`.

## Verification
- **SQL, access:** signed out, customer, Finance Admin, Admin, Super Admin and
  a deleted admin, each against every function and table here. Nobody writes
  `workers`, `worker_contacts`, photos or history directly. Full name, email,
  area, DW number and phone number never reach a customer by any path.
- **SQL, workflow:** create as draft and as published; every allowed and
  refused status move; verify without the checks; reject and suspend without a
  note; restore to each previous status; publish with each item missing.
- **SQL, public rule:** only published and verified workers appear in search,
  profile, counts, saved list, comparison and checkout.
- **SQL, purchases:** a buyer still reads the number after the worker is
  suspended, unpublished, rejected, repriced or moved to an inactive category.
  Deleting the worker or clearing the phone is refused, also as the table
  owner. A non-buyer and another buyer's customer get nothing. A price change
  leaves past purchases and open payments alone.
- **SQL, bulk:** mixed success and failure, 0 and 101 ids, repeated ids.
- **SQL, photos:** main photo rules, the sixth refused, another worker's key
  refused, jobs queued on each change, and a worker suspended during the copy.
- **SQL, audit and history:** one event and one history row per change, the
  right actor, no names, emails, phone numbers or notes in the log.
- **Unit tests** for steps 2 and 3.
- **Browser:** list, filters, add, edit, review, suspend, restore, bulk, upload
  progress and a failed upload, at four widths, by keyboard, and with reduced
  motion. Signed-in flows need a Super Admin test account.
- `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build`.

**Going live needs the user's go-ahead and this order:**
1. The private bucket exists, `R2_PRIVATE_BUCKET` is set, the R2 token covers
   both buckets, and the private bucket's CORS allows PUT and GET from the
   site's origins.
2. Deploy `outbox-worker`. It still handles the old job kind.
3. Apply migration 0015.
4. Deploy `media-upload-url` and `media-view-url`, then the website.

The live database holds 8 demo workers, no photos and no purchases, so no data
needs moving.

## AGENTS.md updates
- Section 5 or 6: only published, verified workers are public. Suspending
  remembers the status to restore.
- Section 7: a bought worker cannot be deleted and its phone number cannot be
  removed, only changed.
- Section 8, Media storage: originals are private and the public bucket holds
  only copies of the main photo of public workers. Replaces "a hidden worker
  never keeps a photo", the public bucket upload steps and
  `admin_set_worker_photo`.
- Section 8: workers are written only through functions; direct table writes
  are revoked.
- Section 6: verification decisions are kept in `worker_status_history`, whose
  notes never go in the audit log.

## Result
Built on 2026-12-19 and merged in PR #26. The website, migration 0015 and the
three Edge Functions went live the same day. The merge deployed the website
before the migration, because Vercel deploys `main` automatically.

Not tested: the signed-in admin pages in a browser (no admin account exists)
and uploads to real R2. The SQL tests ran in PGlite; on Supabase only
read-only checks were made.

Differences from the plan:
- Table or cards depends on the space beside the sidebar, so 1024 px shows
  cards. The form has two columns from 1280 px.
- Every photo has a remove button, also the main one.
- If a photo upload fails, the photos after it wait for a retry, so their
  order stays.
- Withdrawing consent deletes the worker's photos.
- Dialogs render at the end of the page, because a form inside the worker form
  submitted nothing.

Differences from the images: a Drafts card instead of Avg Rating, no date of
birth, no rich text toolbar, and outline icons.
