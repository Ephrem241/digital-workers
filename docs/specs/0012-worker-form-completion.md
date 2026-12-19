# 0012 · Worker form completion

**Date**: 2026-12-19
**Status**: Accepted

## Goal
Finish the admin Add and Edit Worker form (Task 012) on top of spec 0011. Admins
can record a worker's specialization, sub-city and neighborhood, preview the
profile exactly as customers will see it, cancel safely, and are warned before
losing unsaved changes. Every other part of Task 012 already shipped in spec
0011 (PR #26) and stays as it is.

Design: `design/pc/Digital Workers_ Add New Worker Dashboard.png`.

### Already built (spec 0011), not rebuilt here
Two-column form on `admin-background`. Up to 5 photos with drag and drop,
previews, a main photo, remove, upload progress, retry and validation (JPEG,
PNG or WebP, at most 5 MB, resized to WebP in the browser). Full name, display
name, phone and email. Category from the database, profession and experience.
City and area. Skills, languages, availability, price in ETB and description.
Verification (pending, verified or rejected, with checklist and note) kept
separate from publishing. Server-side validation in `admin_save_worker`,
`workers` permission checks, audit triggers, confirmation dialogs, toasts,
loading skeletons, and focus on the first field with an error. New workers
are never verified automatically: verifying needs "ID seen" and "Phone
confirmed".

## Decisions

User choices (2026-12-19):
- **No date of birth.** Nothing uses it, and it is extra personal data. This
  keeps the spec 0011 decision.
- **Specialization is a new public field.** Optional, at most 60 characters,
  shown under the profession on the worker card and the profile.
- **Sub-city and neighborhood are admin only.** City stays the public
  location. Sub-city is a list of Addis Ababa's 11 sub-cities when the city is
  Addis Ababa, and free text elsewhere. Neighborhood is new free text.
  Reason: together they come close to a home address.
- **Preview shows the saved profile** on an admin-only page that uses the
  public profile layout, with a "Preview, not public" banner and no phone
  number.

Defaults picked:
- **Sub-city reuses `workers.area`.** The label becomes "Sub-city or area". No
  new column and no data move. An Addis Ababa worker whose saved area is not
  one of the 11 keeps it as an extra option until an admin changes it.
- **The sub-city rule lives in Postgres.** `admin_save_worker` refuses a
  sub-city that is not on the list when the city is Addis Ababa (`DW014`). The
  list exists once in SQL (`private.addis_sub_cities()`) and once in
  `lib/constants.ts`, and a unit test reads the migration and compares them.
- **Draft vs Unpublished.** A new `workers.first_published_at` (set by a
  trigger the first time a worker is published, never cleared) tells them
  apart. Not published and never published is **Draft**; not published but
  published before is **Unpublished**; published is **Published**. The
  Drafts tab and card on `/admin/workers` keep counting every worker that is
  not published, and the badge shows which of the two it is.
- **Button labels.** Add page: Save as Draft, Preview Profile (disabled, with
  "Save as a draft first to preview"), Create Worker, Cancel. Edit page: Save
  as Draft, Preview Profile, Update Worker, Cancel. On a published worker,
  "Save as Draft" reads "Save and unpublish" and asks for confirmation first.
- **Preview opens in a new tab**, so the form and anything typed stay. The
  button's hint says it shows the last saved version. The view page
  `/admin/workers/[id]` also gets "Preview Profile".
- **Cancel** goes to the worker's view page (Edit) or the list (Add). When the
  form has changes it asks "Discard changes?" first.
- **Unsaved changes warning.** It covers reloading or closing the tab
  (`beforeunload`) and clicking any link on the page, including the sidebar
  and Back to Workers. It does not stop the browser's Back button, because
  the App Router gives no reliable way to block it. Read
  `node_modules/next/dist/docs/` first, and use a navigation-blocking API
  instead if this version has one.
- **"Changed" means** the form's values differ from the values it opened with,
  or photos wait to be uploaded. Photo changes on the Edit page save at once,
  so they never count.
- **Languages get suggestions:** Amharic, Afaan Oromo, Tigrinya, Somali, Afar,
  Sidama, Wolaytta, Gurage, English and Arabic, picked from a list under the
  chip input or typed freely. Skills stay free text.
- **Description stays plain text** with a character count (spec 0011).
- **Specialization is searchable** in the public search and the admin search.
  The workers table is small, so no new index. Measure first if that changes.
- **No new dependency, table, Edge Function or secret.**

## Out of scope
- Date of birth, a rich text description, managing cities or sub-cities in
  the database.
- Showing sub-city or neighborhood to customers, or filtering by them on
  `/browse`.
- A live preview of values that are not saved yet.
- Blocking the browser's Back button.
- Everything else in spec 0011, and the mobile app.

## Data and security

Migration `supabase/migrations/0016_worker_form_completion.sql`. Never edit
0001 to 0015. Functions whose return type or arguments change are dropped and
recreated with their grants.

### Columns on `public.workers`
- `specialization text null`, trimmed, 1 to 60 characters. **Granted** for
  select to `anon` and `authenticated`, like `profession`.
- `neighborhood text null`, trimmed, 1 to 80 characters. **Not granted**: admin
  only, like `area`.
- `first_published_at timestamptz null`. Not granted. A `before insert or
  update` trigger sets it to `now()` when `is_listed` becomes true and it is
  null. Backfill: `now()` for workers published today.

### Functions
- `private.addis_sub_cities()` returns the 11 names: Addis Ketema, Akaky
  Kaliti, Arada, Bole, Gullele, Kirkos, Kolfe Keranio, Lemi Kura, Lideta,
  Nifas Silk-Lafto, Yeka.
- `admin_save_worker` gains `p_specialization` and `p_neighborhood` (defaults
  null). It checks lengths and the sub-city rule. It still checks
  `has_admin_permission('workers')` first and never changes the verification
  status when editing.
- `admin_get_worker` and `admin_list_workers` return `specialization`,
  `neighborhood` and `first_published_at`. Admin search also matches
  specialization.
- `search_public_workers` and `list_my_saved_workers` return `specialization`,
  and the public search matches it. They are the only reads behind the
  shared worker card. Before writing, search the migrations and
  `lib/services/` for every function or column list behind a public worker
  card or profile, and list any that were missed. `PUBLIC_PROFILE_COLUMNS` in
  `lib/public-workers.ts` gains `specialization`.
- The public rule (published, verified, active category) does not change.

### Audit
The `workers` audit trigger reports `specialization` and `neighborhood` by
field name only, never the value. `first_published_at` is not reported,
because a trigger sets it.

### Phone numbers and purchases
Nothing changes. The preview never reads `worker_contacts` and shows the
contact panel with "Preview: contact unlock is not shown". Purchased access
stays as spec 0011 left it.

### Caching
Admin pages and the preview are never cached. Saving still expires the public
worker tag, so a new specialization shows within the existing staleness (up
to 60 s, 0 s after an admin edit).

## Design
Inside the existing form (spec 0011), same tokens. **No new token.**

- **Section 3, Worker Category:** Category, Experience, Profession, then
  Specialization (optional, "For example Newborn care", count up to 60).
- **Section 4, Location:** City; "Sub-city or area" (a Select of the 11 when the
  city is Addis Ababa, otherwise a text input, optional); Neighborhood
  (optional text). Both carry the existing "Only admins see this" hint. Two
  columns from `sm`, Neighborhood spanning both.
- **Section 5:** Languages shows its suggestions as a list under the input
  (`role="listbox"`, arrow keys and Enter).
- **Section 6:** a publishing badge reads Draft, Unpublished or Published
  beside the switch, as text plus icon (`FileText`, `EyeOff`, `Eye`), never
  colour alone.
- **Section 7, Actions:** two rows. First row: Save as Draft (outline,
  `FileText`) and Create Worker or Update Worker (green, `Check`). Second row:
  Preview Profile (ghost, `Eye`, opens a new tab, `ExternalLink` icon with
  "opens in a new tab" for screen readers) and Cancel (ghost). Each is 44 px or
  taller. One column below `sm`.
- **Discard dialog** (the existing `ConfirmDialog`): "Discard changes?", "You
  have changes that are not saved. They will be lost.", "Discard" (danger) and
  "Keep editing". Escape keeps editing.
- **Preview page `/admin/workers/[id]/preview`:** the public `WorkerProfile`
  layout inside the admin shell, under a banner (`Card`, `green-50`,
  `green-700` text, `Eye` icon): "Preview, not public. This is how customers
  will see the profile once it is published and verified." It shows the
  current verification and publishing badges and "Back to worker". The main
  photo is the private original through `media-view-url`. Unlock, save and
  share are replaced by a note, and no phone number is read.
- **Worker card and profile (public):** specialization in `text-small
  text-muted` under the profession, hidden when empty.
- **Admin table and cards:** specialization after the profession chip.
- **States:** the preview has a skeleton and the existing error and not-found
  states. A worker that is not public shows no public price label change.

Check at 375, 768, 1024 and 1440 px: the form, the preview, and a public card
and profile with and without a specialization.

## Steps

### 1. Migration and database tests
Load `supabase` and `supabase-postgres-best-practices`. Write 0016 as above and
`supabase/tests/admin_workers_0016.sql` in the style of
`admin_workers_0015.sql`. Run every migration and test in PGlite from a
temporary folder. Done when every check is `ok = true`.

### 2. App logic and reads
Read the relevant guides in `node_modules/next/dist/docs/` first. In
`lib/admin.ts` and `lib/admin-workers.ts` (pure, tested): the new fields in
`WorkerFormValues`, validation (lengths, sub-city rule), the
Draft/Unpublished/Published label, and `isFormChanged(start, now)`. Put the
sub-cities, languages and every new string in `lib/constants.ts`. Update
`lib/services/admin.ts`, `admin-actions.ts`, `lib/services/workers.ts`,
`lib/public-workers.ts` and regenerate `types/database.ts`.

### 3. Form
Specialization, the sub-city Select or input, Neighborhood, language
suggestions in `components/forms/chip-input.tsx`, the publishing badge, the
new Actions layout and labels, Cancel, and the unsaved-changes guard
(`useUnsavedChanges` hook in `components/admin/workers/`).

### 4. Preview
`app/admin/workers/[id]/preview/page.tsx`, a preview mode in
`components/workers/worker-profile.tsx` (photo slot and no contact panel),
links from the form and the view page.

### 5. Public card and profile
Show specialization on `components/workers/worker-card.tsx` and
`worker-profile.tsx`, and in the admin table and cards.

### 6. Visual pass and docs
Screenshot the form, preview, card and profile at four widths, compare with
the design, and fix. Add marked demo cases to `/design-system`. Update
`docs/admin.md`.

## Verification
- **SQL, access:** signed out, customer, Finance Admin, Admin and Super Admin.
  Only Admin and Super Admin can save. Customers can select `specialization`
  but never `neighborhood`, `area`, `first_published_at` or a phone number,
  through the table or any function.
- **SQL, rules:** a sub-city that is not on the list with Addis Ababa is
  refused (`DW014`) and allowed elsewhere. Lengths are refused over the limit.
  `first_published_at` is set once and survives unpublishing. Creating as
  verified without the checks is still refused. Saving never changes the
  status. A published worker missing an item is still refused (`DW010`).
- **SQL, audit:** a change logs the field names `specialization` and
  `neighborhood` and never their values.
- **SQL, purchases:** saving, unpublishing and editing a bought worker leave
  the buyer's access alone, and a non-buyer still gets nothing.
- **Unit tests:** validation, the sub-city list matches the migration, the
  publishing label, and `isFormChanged`.
- **Browser** (needs a Super Admin test account): create a draft with photos
  and every new field, preview it, publish and verify it, edit it, save and
  unpublish, cancel with and without changes, reload with changes, click the
  sidebar with changes, and use the language suggestions by keyboard. Then
  confirm the public card and profile show the specialization and no
  sub-city, neighborhood or phone number. At four widths and with reduced
  motion.
- `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build`.

**Going live:** apply 0016, then deploy the website. The function changes add
optional arguments, but the website must not deploy before the migration,
because the public reads select the new column.

## AGENTS.md updates
- Section 6: specialization is public; sub-city (`area`) and neighborhood
  are admin only, and the Addis Ababa sub-city list is enforced in Postgres.
- Section 6: Draft means never published and Unpublished means published
  before (`first_published_at`).
- Section 11 (or 6): the admin worker form warns before leaving with unsaved
  changes, and Preview shows the saved version without a phone number.

## Result
Built on 2026-12-19 on branch `feat/worker-form-completion`. Not yet
committed, and migration 0016 is not applied to the live database.

Checked: 47 new SQL checks in `supabase/tests/admin_workers_0016.sql`, and all
692 SQL checks run in PGlite. 215 unit tests, lint, type check and build. In
the browser, on the `/design-system/admin/worker-new`, `worker-edit` and
`worker-preview` demo pages: the sub-city list, language suggestions by
keyboard, the discard dialog on a sidebar click, the reload prompt, a clean
form leaving freely, "Save and unpublish" asking first, and no sideways
scrolling at 375, 768, 1024 and 1440 px.

Not checked: saving as a signed-in admin (no admin test account), and the
public card and profile showing a specialization with live data.

Differences from the plan:
- The sub-city error code is `DW014`; `DW012` was already taken.
- `types/database.ts` does not exist in this repo, so nothing was regenerated.
- `Select` gained a `hint`, and `ConfirmDialog` a `cancelLabel`.
- `ListingBadge` and `ADMIN_TEXT.listing` were replaced by `PublishBadge`.
- Saved worker cards also show the specialization.
- The worker view page also lists specialization and neighborhood.
