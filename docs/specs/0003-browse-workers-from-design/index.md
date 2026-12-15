# 0003 · Browse Workers page from the desktop design

**Date**: 2026-12-15
**Status**: Accepted

## Goal
`/browse` matches `design/pc/Digital Workers Marketplace Dashboard.png`
from header to footer, built only from design system components and tokens.
Customers can filter by several professions at once (each with a live count),
by minimum experience and by availability, sort the results, and switch
between a grid and a list of workers.

## Decisions
- **Category filter is multi-select with live counts** (user choice). The
  URL repeats the parameter (`?category=nannies&category=drivers`), which is
  what a GET form of checkboxes produces. Old single-category links
  (landing-page cards, header menu) keep working unchanged.
- **Counts are facet counts:** each category's count applies every other
  active filter (search, location, experience, availability, verified) but
  not the category filter itself, so ticking a box never hides the others'
  numbers. A category with 0 matches stays listed with "(0)".
- **Experience and Availability filters are added** (user choice).
  Experience: Any / 1+ / 3+ / 5+ / 10+ years (`?exp=3`, minimum years).
  Availability: Any / Full-time / Part-time / Live-in / Flexible hours
  (`?availability=live-in`), using the existing `workers.availability` values.
- **"Select Area" is left out.** We store no areas, and a dropdown with no
  real options would be a placeholder control.
- **The heart (save) button is left out** (user choice). It is added by the
  `/saved-workers` command later. No placeholder controls.
- **Grid / list toggle is built** (user choice), kept in the URL
  (`?view=list`), so it works without JavaScript and survives sharing.
  Grid is the default. The toggle is shown from `sm` up; phones always get
  the approved mobile card.
- **No per-page selector** (user choice): 12 per page as now.
- **Sort keeps our real orders.** The design's "Most Popular" needs
  popularity data we don't have, so the default reads "Recommended"
  (verified first, then experience), with the design's star icon. The other
  options are Most experienced, Price: low to high and Price: high to low.
- **Headline is reworded to be true:** "Browse Skilled Professionals". The
  design's "Browse Verified Professionals" is not true while pending
  workers are listed. The green second line ("Find the right worker for your
  needs") and the subtitle ("Search, filter and compare skilled and trusted
  professionals in Ethiopia.") stay as drawn.
- **Banner photo is our existing licensed stock photo**
  (`public/images/hero-caregiver-with-child.jpg`, source already recorded in
  spec 0002). The design's photo is not reused. The hand-written tagline
  ("Trusted Professionals, Better Life") uses the homepage's Manrope
  extrabold-italic style, with no new font.
- **The breadcrumb is removed**, as the design has none. The banner
  headline is the page's `h1`.
- **Results header is "Showing 1–12 of N professionals"**, using the real
  total (singular "professional" for 1, and "No professionals found" for 0).
- **Footer unchanged.** The design's phone, email and social icons stay out
  until the user provides real ones (AGENTS.md §11).
- **Phones:** below `lg` the filter panel is a closed `<details>` disclosure
  ("Filter Results", with the number of active filters) above the results,
  so results come first. No JavaScript is needed to open it.
- **Sort submits itself.** The sort control is a small client component that
  submits its GET form on change. A visible "Apply" button is rendered
  inside `<noscript>`, so sorting still works without JavaScript.
- **One RPC for the website and the future mobile app.** The filter rules
  live in Postgres (`search_public_workers`, `public_worker_category_counts`),
  not in the Next.js page.
- **No new dependencies.**

## Out of scope
- Saved workers (the heart icon): `/saved-workers`.
- Per-page selector, areas or sub-cities, popularity sort.
- Footer contact details.
- Changing the worker profile page or the landing page, beyond the shared
  `WorkerCard` gaining a `list` layout (existing layouts unchanged).
- Phone-specific redesign: phones keep the approved mobile card
  (`layout="row"`) and gain only the collapsible filter panel.

## Data and security
- **Migration `0008_browse_filters.sql`** (0005 has shipped, so it is not
  edited):
  - Drops `search_public_workers(text, text, text, boolean, text, uuid,
    integer, integer)` and creates it again with:
    - `p_categories text[] default null` (null or empty means all) in place
      of `p_category`,
    - `p_min_experience integer default 0` (clamped to 0..60),
    - `p_availability text default null` (ignored unless it is one of the
      four allowed values),
    - `availability` added to the returned columns.
    Same security as before: `security invoker`, `stable`,
    `set search_path = ''`, execute granted to `anon` and `authenticated`
    only. The 0005 RLS policy still decides which workers are public.
  - New `public_worker_category_counts(p_query, p_location, p_verified_only,
    p_min_experience, p_availability)` that returns `(category_slug,
    worker_count)` for every active category, including 0. `security
    invoker`, so it counts only workers RLS shows to the caller. Execute is
    granted to `anon` and `authenticated`. It uses the same text-matching
    rule as the search (shared through one SQL helper, so the two can never
    disagree).
  - Index: `workers (availability, years_experience desc) where is_listed`
    for the new filters. Category and location already have indexes
    (0002).
- **No new tables**, so no new RLS policies. No phone numbers, payments or
  purchases are read. `worker_contacts` is untouched.
- **Caching:** search results and category counts are public, the same for
  every visitor. Both use `"use cache"`, keyed by the filter params, with
  `cacheTag(CACHE_TAGS.workers)` and the existing `WORKERS_CACHE_LIFE`.
  They can be up to 60 s stale, and 0 s after an admin edit (every admin
  worker write already calls `updateTag(CACHE_TAGS.workers)`). Counts also
  change when a category is edited, so they also use
  `cacheTag(CACHE_TAGS.categories)`. Both reads run inside the page's
  `<Suspense>`, so the 300 s App Shell rule does not apply.
- **Demo mode** (no Supabase): the same filters run in
  `filterAndSortWorkers` over `DEMO_WORKERS`, and the counts come from a
  pure `countByCategory` helper. Demo data still never reaches production.
- `WorkerSummary` gains `availability`, a public field already shown on
  profiles. Demo summaries move their availability from the profile
  records into `DEMO_WORKERS`.
- No outbox jobs, secrets or environment variables.

## Design
Measured from the 1536 px-wide image; sizes are approximate and listed as
estimates in the close-out report. Content stays inside `Container`
(max 1280 px, padding 16/24/40 px).

**Banner** (below the existing `SiteHeader`, with `currentHref` browse):
- A rounded panel (`rounded-card`, about 24 px at `lg`, using `rounded-3xl`
  if that matches the design's radius better: proposed token
  `--radius-panel: 24px`), about 175 px tall at desktop, with a horizontal
  fade from `green-50` (left) to `surface`.
- Left: `h1` in `text-h1` navy bold, "Browse Skilled Professionals"; a
  second line in green (`text-green`, large text, so 4.48:1 passes the
  3:1 large-text rule), "Find the right worker for your needs"; then the
  subtitle in `text-body-lg` `text`.
- Right (from `lg`): the stock photo, `object-cover`, fading into the panel
  on its left edge (CSS mask, no extra image). The tagline in white
  extrabold italic, with a decorative `accent` swoosh (existing `Swoosh`
  component) under it, on a navy gradient for contrast. The photo has
  `alt=""` because it is decorative, and the tagline is `aria-hidden`
  (marketing flourish; the `h1` says the same thing).
- Below `lg`: the text only, with no photo, at the mobile type sizes
  (H1 30px).

**Layout:** `lg` and up has a 300 px sidebar and the results beside it, with
a 24 px gap. Below `lg`, the filters disclosure sits above the results.

**Filter panel** (`components/search/browse-filters.tsx`, rebuilt):
- `Card` with no padding. Header bar `bg-navy`, rounded top corners: Lucide
  `Filter` icon (white) and "Filter Results" in `text-h4` white semibold. On
  the right, "Clear All" (white, `text-small` semibold, underline on hover,
  44 px touch target) is shown only when a filter is active.
- Body with 20 px padding, sections separated by 20 px:
  1. Search: `Input`, pill, `Search` icon, placeholder "Search by name or
     profession…". The design says "skill", but search does not match
     skills (as decided in spec 0002).
  2. **Profession Category**: heading `text-body` navy bold with a green
     `BriefcaseBusiness` icon. A `fieldset`/`legend` of checkboxes (native,
     `accent-green`, 20 px, rows at least 44 px tall on touch). Each row:
     the category name (`text-small` `text`) and the count right-aligned
     (`text-small` `muted`, "(142)"). Every active category is listed, in
     admin order.
  3. **Location**: green `MapPin` heading; `Select` with the existing
     `LOCATIONS` and "All locations" as the empty option. The design's
     default of "Addis Ababa" is not used (spec 0002 decision).
  4. **Experience**: green `Star` heading; `Select` with "Any experience",
     1+ / 3+ / 5+ / 10+ years.
  5. **Availability**: green `CalendarDays` heading; `Select` with "Any
     time" plus the four values (labels from `PROFILE_TEXT.availability`).
  6. **Verification**: green `ShieldCheck` heading; checkbox "Verified
     only".
  7. "Apply Filters": `Button` primary green, full width, `Search` icon.
- Hidden inputs keep `sort` and `view` when filters are applied.
- Below `lg`: the same panel inside `<details>`. The `<summary>` is the navy
  header bar, with a chevron and an "(n active)" count.

**Results header** (one row at `md`+, wrapping on phones):
- Left: "Showing 1–12 of 485 professionals" in `text-body` `text`
  semibold, as the results `h2`. Below it, the existing `ActiveFilters`
  chips, now with one chip per ticked category and chips for experience and
  availability.
- Right: "Sort by:" label, then a `Select` (white, 12 px radius, `Star`
  icon in `accent`). Then from `sm` up, the view toggle: two 44 px square
  links (`LayoutGrid`, `List`) joined in a bordered group. The current one
  is `bg-green` white with `shadow-glow-green` and `aria-current="true"`.
  Each has an accessible name ("Grid view", "List view").

**Grid** (`view=grid`): 1 column on phones (mobile row card), 2 from `sm`,
3 from `lg`, 4 from `xl`, with a 16 px gap (24 px from `xl`). At 4 columns
it uses `WorkerCard` `compact` so the price and "Unlock Contact" fit on one
line. Each card has a 4:3 photo with the "Verified" outline badge
top-right (Demo badge top-left in development); the name in bold navy; the
`BriefcaseBusiness` icon with "Nanny · 4 years exp."; `MapPin` with the
location; "ETB 50" in green bold; and an "Unlock Contact" secondary pill
with a `Lock` icon. These are all existing.

**List** (`view=list`, `sm` and up): one card per row. New
`WorkerCard` `layout="list"`: the photo on the left (about 200 px wide,
4:3, rounded left corners), then the name, profession, experience,
location and availability, then the price and "Unlock Contact" on the
right. Below `sm` it falls back to the mobile row card.

**Pagination:** the existing `Pagination` component, centred under the
results (circle buttons, current page green with a glow).

**States:**
- Loading: the existing skeleton, updated to the new sidebar (with a navy
  bar) and a 4-column grid.
- Empty: the existing empty state ("No workers match your filters" with a
  Clear all button, or "No worker profiles yet").
- Error: if the counts fail, the categories still show without counts and
  the search still works. If the search itself fails, the existing route
  error boundary is used (no change).
- Demo: the existing `DemoNote` above the grid.

**Tokens:** all from AGENTS.md §4. Proposed new token: `--radius-panel`
(24 px) for the banner, only if `rounded-card` (16 px) visibly differs from
the design. Otherwise, none.

**Breakpoints to check:** 375, 768, 1024 and 1440 px.

## Steps
### 1. Database: migration 0008
Create `supabase/migrations/0008_browse_filters.sql` as described under
"Data and security": recreate `search_public_workers` with
`p_categories text[]`, `p_min_experience`, `p_availability` and the
`availability` column. Add a private SQL helper for the text match, the new
`public_worker_category_counts` function, the index, and the
grants/revokes. Run `npx supabase db reset`, then call both functions as
`anon` with each filter. Regenerate `types/database.ts` if the project
uses it. Done when both functions return correct rows locally and the
landing page and the profile's similar workers still load.

### 2. Pure logic and types
- `types/index.ts`: add `availability: Availability` to `WorkerSummary`.
- `lib/worker-search.ts`: `WorkerSearchParams` gets `categories: string[]`
  (replacing `category`), `minExperience: 0 | 1 | 3 | 5 | 10`,
  `availability: Availability | null` and `view: "grid" | "list"`.
  Update `parseWorkerSearchParams` (repeated `category` params, unknown
  values dropped, deduplicated, at most one of each),
  `hasActiveFilters`, `activeFilterCount`, `browseHref` (repeats
  `category`, writes `exp`, `availability` and `view` only when not the
  default; changing `view` keeps the page), and `filterAndSortWorkers`.
  Add `countByCategory(workers, params)` for demo facet counts, and
  `resultRange(page)` for "1–12".
- `lib/public-workers.ts`: `searchRpcArgs` sends the new args, and the
  row mapper reads `availability`. Add a `categoryCountArgs` builder.
- `lib/demo-data.ts`: move availability onto `DEMO_WORKERS`.
- Update existing tests and add new ones in `worker-search.test.ts`,
  `public-workers.test.ts` and `demo-data.test.ts`.
Done when lint, type check and tests pass.

### 3. Services
`lib/services/workers.ts`: `searchWorkers` passes the new params.
`getSimilarWorkers` uses `p_categories: [slug]`. Add
`getCategoryCounts(params)`: cached as described, demo via
`countByCategory`, and on database error it returns `null` (log it, never
cache the failure). Update the cache-policy comment and
`docs/public-data.md`.

### 4. Text
Move all new UI text into `BROWSE_TEXT` in `lib/constants.ts`: banner
lines, tagline, filter headings and options, sort labels, view toggle
labels, "Showing a–b of n professionals", the new chip labels and the
"(n active)" summary.

### 5. UI
- `components/search/browse-banner.tsx` (new, server component).
- `components/search/browse-filters.tsx`: rebuilt as in Design, including
  the `<details>` wrapper below `lg`.
- `components/search/sort-select.tsx` (new, client component: submits on
  change, with a `<noscript>` button).
- `components/search/view-toggle.tsx` (new, server component, links).
- `components/search/active-filters.tsx`: a chip per category, plus
  experience and availability chips.
- `components/workers/worker-card.tsx`: add `layout="list"`. Existing
  layouts are unchanged.
- `components/workers/worker-results.tsx`: the new header, the grid/list
  switch, 4 columns at `xl`, and the updated skeleton.
- `app/browse/page.tsx`: banner instead of the breadcrumb block. Fetch
  the counts alongside the search (`Promise.all`).
Respect `prefers-reduced-motion` (no new animation is planned beyond
existing hover transitions).

### 6. Compare with the design
Run the app. Screenshot `/browse` at 375, 768, 1024 and 1440 px, with
filters, in list view, on an empty result and in demo mode. Compare with
the design, list every difference, fix, and repeat.

## Verification
- `/browse` with no params shows every public worker, 12 per page, and the
  counts add up to the total.
- Tick two categories and apply. The URL has both, the results are the
  union, the chips show both, and removing one chip keeps the other.
- Experience 5+ shows only workers with at least 5 years. Live-in shows
  only live-in workers. Combined with location, verified-only and search,
  the counts update to match.
- Old links still work: `/browse?category=nannies` from a landing card and
  the header menu.
- Bad params are ignored: `?category=bogus&exp=7&availability=x&view=y`
  gives the default results with no error.
- Sort changes the order, with JavaScript and with JavaScript off (via the
  noscript button). Sort and view are kept when filters are applied.
- The grid/list toggle keeps the filters and the page. List view works at
  `sm`+, and phones show the mobile card.
- Signed out, as a customer and as an admin, the results are the same
  public workers. Hidden, rejected and suspended workers never appear and
  are never counted. No phone number appears in any response (check the
  RPC output and page HTML).
- Keyboard: tab through the filters, checkboxes, sort, toggle, cards and
  pagination, with focus visible. The disclosure opens with Enter/Space.
  axe or the Lighthouse accessibility check passes.
- No horizontal overflow at 375 px. Touch targets are at least 44 px.
- Demo mode (no Supabase): the filters and counts work on the demo data.
- `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build`.

## AGENTS.md updates
- §5 or §8: "Browse filters (categories, experience, availability) and
  category counts are enforced in Postgres (`search_public_workers`,
  `public_worker_category_counts`, migration 0008), so the mobile app uses
  the same rules. Category counts are facet counts."
- §5: "The browse headline says 'Skilled', not 'Verified', while pending
  workers are listed ([spec 0003](docs/specs/0003-browse-workers-from-design/index.md))."
- §5: "No popularity sort until there is popularity data; 'Recommended' is
  the default."

## Result
Added at close-out.
