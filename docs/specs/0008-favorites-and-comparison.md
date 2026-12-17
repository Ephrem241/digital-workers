# 0008 · Favorites and comparison

**Date**: 2026-12-17
**Status**: Done

## Goal
On `/account/favorites` a signed-in customer can search, sort and remove
their saved workers, pick up to three, and compare them side by side using
real worker data, then open a profile or go to contact unlocking. Design:
`design/pc/Digital Workers Favorites Dashboard.png`.

## Decisions
- **Reuse spec 0007.** Same route, sidebar shell, `saved_workers` table,
  `save_worker` / `unsave_worker`, `toggleSavedWorker` action and
  `/workers/[id]#contact` unlock panel. No new table, route or dependency.
  Duplicate saves are already impossible (primary key on both ids), and
  removing a favourite deletes only its `saved_workers` row, never a purchase.
- **Extend `list_my_saved_workers` instead of adding a compare endpoint.** It
  gains search, sort and an optional list of worker ids, and returns the
  fields the comparison needs. The same function serves the list, the
  comparison and later the mobile app.
- **Only public workers count as saved.** Today the list checks `is_listed`
  only, so a suspended or rejected worker, or one in an inactive category,
  would show with a profile link that 404s. The list, the dashboard count and
  `save_worker` will use the same rule as the public `workers` policy. (No
  worker is in that state today.)
- **The selection lives in the URL**: `?compare=<id>,<id>,<id>`. It survives
  reload, search, sort and paging, needs no server state, and works without
  JavaScript. It holds public worker ids only. The database returns only ids
  the caller has saved, so an edited or old link shows nothing extra.
- **Up to three is enforced twice:** the page stops offering Compare at three,
  and the database refuses more than three ids.
- **Compare Now opens the table** (`&show=1`) and needs at least two workers.
  Once open, the table follows the selection. Below two it closes.
- **Contact link:** each saved card and each comparison column links to the
  worker's contact panel: "Unlock Contact", or "View Contact" when already
  purchased. No phone number is read or returned on this page.
- **Clear All** removes every saved worker after an inline "Remove all N?"
  confirmation, through a new `clear_my_saved_workers()`. It is separate from
  **Clear Selection**, which only empties the comparison.
- **Sort options:** Most Recent (default), Name A–Z, Most Experience, Price
  low to high, Price high to low.
- **Search** matches name, profession and category, using the existing
  `worker_search_patterns` / `worker_matches_patterns` (as `/browse` does).

### Differences from the design
- **No ratings or reviews**: no such data exists (spec 0005). Experience
  takes that line on the card.
- **Comparison columns corrected.** The image puts the row labels under the
  first worker, so Selam's values are missing. Built as a label column plus
  one column per worker, with Profession and Availability rows added.
- **Search field added** to the saved workers header (requested, not drawn).
- **Heart on the card is a badge, not a second button.** The image has a heart
  and an X that do the same thing; the X is the one control.
- **No notification bell; sidebar unchanged** (spec 0007).
- **"Learn More"** goes to `/faqs`, where one true question about saving and
  comparing workers is added so the link has an answer behind it.

## Out of scope
Hearts on browse and home cards, sharing a comparison, notes on saved
workers, notifications, ratings, payment integration, mobile app screens.

## Data and security
Migration `supabase/migrations/0012_favorites_search_and_compare.sql`. No
table or column changes.

- **`list_my_saved_workers`**: drop the `(integer, integer)` version and
  create `(p_limit default 20, p_offset default 0, p_query text default '',
  p_sort text default 'recent', p_worker_ids uuid[] default null)`.
  - Existing callers passing only limit and offset keep working, so the
    migration can go live before the website.
  - Adds return columns `years_experience, skills, languages, availability,
    has_contact`. `has_contact` is true when the caller has a non-revoked
    `contact_purchases` row. No phone column.
  - Unknown sort becomes `recent`. More than three ids raises `22023`. Order
    always ends in `w.id` so pages are stable.
  - Same rules as now: `security definer`, `search_path = ''`, filters on
    `current_user_id()`, `42501` when signed out, execute for
    `authenticated` only.
- **`clear_my_saved_workers() returns integer`**: deletes the caller's rows
  and returns how many. One use of the existing `save_worker` rate limit.
  Same guards and grants.
- **`create or replace`** `save_worker` and `get_my_dashboard_summary` with
  the public worker rule above; signatures unchanged.
- **RLS:** unchanged (select own rows, no direct writes).
- **Indexes:** none new. `saved_workers_customer_created_idx` narrows to one
  customer's rows, at most 200, before search and sort.
- **Caching:** none. Everything here is per customer, read live in `<Suspense>`.
- **Outbox, secrets, env:** none.

## Design
Existing tokens only. Values from the image are estimates.

1. **Heading row.** Filled `Heart` 56 px `text-green`, `h1` "My Favorites &
   Comparison", text "Your saved professionals and compare them to find the
   best match." reworded to "Compare your saved professionals to find the
   best match." Right (below the heading under 1024 px): `bg-green-50
   rounded-card` link to `/browse`: `Star` in `text-accent`, "{n} Favorite
   Workers", "Save more professionals for later", `ChevronRight`.
2. **My Saved Workers (n)**: panel `bg-surface rounded-card shadow-card`.
   Header: heart and `h2`; search pill, "Sort by" `Select` (star icon, as on
   `/browse`), "Clear All" outline button with `Trash2`. The controls wrap
   under the title below 1280 px and stack at 375 px.
   Card: photo left (130 px, `rounded-xl`, initials when none) with the green
   heart badge; name with `BadgeCheck`, profession chip `bg-green-50
   text-green-700`, `MapPin` location, `BriefcaseBusiness` experience, price
   `text-h4 font-bold text-green`, `Lock` contact link; X top right (44 px
   target). Footer: "Compare" outline (`Scale`) and "View Profile" primary
   (`ArrowRight`). Selected: Compare reads "Selected" with `Check`, on
   `bg-green-50`, `aria-pressed`-equivalent label "Remove {name} from
   comparison". At three selected, other cards' Compare is disabled with
   "You can compare up to 3 workers".
   Columns: 1 / 2 / 3 / 4 at 375 / 768 / 1280 / 1536 px. 20 per page.
3. **Compare Workers**: panel with `Scale` icon, `h2`, "Select up to 3 workers
   to compare their details side by side.", "Clear Selection" outline button.
   - Left (280 px; on top below 1280 px): `bg-green-50` "Selected Workers
     (n/3)", rows of 36 px photo, "Name – Profession", X. Full-width "Compare
     Now" (`ChartColumn`), disabled below two with "Select at least 2
     workers".
   - Right: one real `<table>` with a caption. Column header per worker:
     photo, name, "Verified" badge when true, profession, remove X. Rows with
     icons: Profession, Experience, Location, Skills, Languages,
     Availability, Contact price, then View Profile and Unlock / View Contact.
     Empty skills or languages read "Not listed".
   - Below 768 px the label column is visually hidden and each cell shows its
     label above the value, so three columns fit 375 px with no sideways
     scrolling.
4. **Tip bar** `bg-green-50 rounded-card`, `Lightbulb` in `text-accent`, "Tip:
   Save your favorite workers to easily find them later, or compare them to
   make the best choice.", "Learn More" in `text-green-700`.

**States.** Loading: skeletons for the saved list and comparison. Error:
`ListError`. No favourites: existing `EmptyList`, comparison hidden. Search
without matches: "No saved workers match" with "Clear search". Nothing
selected: "Pick two or three saved workers to compare." Failed remove or
clear: message in a `role="status"` region, nothing disappears.

**Accessibility.** After a removal, focus goes to the saved workers heading
and the change is announced. Photos are decorative beside names. Selected
and verified always have text, never colour alone.

Check at 375, 768, 1024 and 1440 px.

## Steps
### 1. Migration and access tests
Write 0012 as above in the style of 0011, plus
`supabase/tests/favorites_compare_0012.sql` (one transaction that rolls back,
style of `saved_workers_0011.sql`). Done: every check returns `ok = true` and
0011's still do.

### 2. Pure logic and services
`lib/favorites.ts` (no Supabase or Next imports) with tests: parse
`q`, `sort`, `page`, `compare`, `show` (valid UUIDs, no duplicates, max 3);
build links; toggle an id. Extend `SavedWorker` and `savedWorkerFromRow` in
`lib/account.ts`. Extend `listMySavedWorkers`; add `getMyComparison(ids)` on
the same RPC, returned in the order selected; add `clearSavedWorkers` and its
Server Action beside `toggleSavedWorker`. The dashboard preview keeps working.

### 3. Saved workers section
`saved-workers-toolbar.tsx`, `saved-worker-card.tsx`,
`remove-favorite-button.tsx`, `clear-favorites-button.tsx` in
`components/account/`. Text in `ACCOUNT_TEXT`. Search and sort are GET forms
that keep the selection.

### 4. Comparison section
`compare-panel.tsx`, `compare-table.tsx`, the tip bar and the FAQ entry.

### 5. Visual pass and docs
Screenshots at the four widths against the design; update `docs/account.md`.

## Verification
- SQL: signed out gets `42501`; A never sees or clears B's rows; passing B's
  saved id as A returns nothing; four ids refused; search, each sort and
  paging; suspended worker not listed, counted or saveable; removing or
  clearing favourites leaves `contact_purchases` and contact access intact;
  saving twice keeps one row; `has_contact` false when unpaid, revoked or
  bought by someone else; no phone column in the result.
- Signed out: `/account/favorites` redirects to log in. An admin sees only
  their own saved workers.
- Browser, as a test customer: save four, search, sort, select three, fourth
  refused, compare, remove one from the table, clear selection, remove a
  favourite that is selected, Clear All, reload keeps the selection, an
  edited `compare=` value is harmless.
- Page HTML and responses contain no phone number.
- Keyboard only; no horizontal overflow at 375 px.
- `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build`.

## AGENTS.md updates
- Section 6: saved workers are compared through `list_my_saved_workers`
  (public workers only, at most three ids, never a phone number), with the
  selection in the URL. Reason: one function for web and mobile, no server
  state.

## Result
Shipped 2026-12-17 as planned. Migration 0012 is applied to the live project
and all 31 access checks in `favorites_compare_0012.sql` pass.

Differences from the plan:
- On phones the label column is left out of the table (not only visually
  hidden) and each cell carries its label, because a visually hidden header
  cell still took a column.
- A lost connection while saving, removing or clearing now shows the normal
  error message. Before, it crashed the page, on the existing heart too
  (`components/account/saved-action.ts`).

Left for later: the live workers have no photos yet, so cards show initials.
