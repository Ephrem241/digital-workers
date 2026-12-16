# 0007 · Customer dashboard from the design

**Date**: 2026-12-16
**Status**: Accepted

## Goal
A signed-in customer lands on `/account` and sees the approved "Dashboard
Interface" design (`design/pc/Digital Workers Dashboard Interface.png`):
a navy sidebar, a "Welcome back" greeting, four real stat tiles, a browse
banner, their newest unlocked contacts (Call and Copy), their saved
(favourite) workers, their recent purchases and a help card. Customers can
save and remove favourite workers from a worker's profile and from the
dashboard, on any device. Every account page uses the same sidebar shell.

## Decisions
- **Favourites are built in this spec** (user choice). They use a private
  `saved_workers` table, a heart on the worker profile, a dashboard panel and
  `/account/favorites`. Reason: the design depends on them and the login page
  already promises "Save Favorite Workers". This replaces spec 0005's "Add
  to Favorites is left out until `/saved-workers`".
- **Signed-in only, no local storage.** Saving while signed out sends the
  visitor to log in, then back to the same worker
  (`ROUTES.loginThen(ROUTES.worker(id))`). Reason: one source of truth that
  the mobile app shares; no merge logic.
- **Sidebar shell on every account page** (user choice), in a shared
  `app/account/layout.tsx`. The site header and footer are not shown on
  account pages, as in the design.
- **Routes:** `/account` becomes the overview. Contacts move to
  `/account/contacts`; new `/account/favorites` and
  `/account/purchases/[id]`. `/account/purchases`, `/account/profile` and
  `/account/security` stay. Old `/account?page=N` links redirect to
  `/account/contacts?page=N`.
- **Sidebar links:** Dashboard → `/account`, My Favorites →
  `/account/favorites`, My Contacts → `/account/contacts`, Purchase History →
  `/account/purchases`, My Profile → `/account/profile`, Settings →
  `/account/security` (Clerk's `<UserProfile>`: password, email, sessions),
  Logout → the existing sign-out action.
- **Handwritten tagline in Caveat** (user choice): "Trusted Professionals.
  A Better Life." at the bottom of the sidebar. AGENTS.md changes to allow
  Caveat on the auth pages and the account sidebar only.
- **Skyline illustration:** the asset does not exist. The existing marked
  `SkylinePlaceholder` shows in development only; in production nothing is
  shown there until the art is supplied.
- **"View Details" opens a new purchase detail page** (user choice),
  `/account/purchases/[id]`, read through a new `get_my_purchase` function.
- **Stat tiles show real figures from one Postgres function**
  (`get_my_dashboard_summary`):
  - Purchased Contacts: contacts the customer still has access to
    (`contact_purchases` with `revoked_at is null`).
  - Saved Workers: saved workers that are still listed.
  - Total Purchases: payments with status `succeeded`.
  - Total Spent: sum of `succeeded` payments, in ETB (refunded payments have
    status `refunded`, so they are not counted).
  Today, with payments switched off, three of the four tiles read 0. That is
  true and stays.
- **No ratings** on favourite cards (spec 0005 rule: no ratings until the
  data exists). The rating line is replaced by the worker's location.
- **No notification bell.** There are no notifications yet; a badge with a
  number would be invented. The top bar keeps only the account menu.
- **Account menu** (top right): initials avatar (we store no customer photo)
  with the first name and last initial ("Daniel M."), opening a menu with My
  Profile, Settings and Logout. A plain disclosure menu, keyboard operable,
  closes on Escape and outside click.
- **"Need Help?" card** says "Questions about a purchase? We're here to
  help." and links "Contact Us" to `/contact`. Reason: spec 0006 dropped
  "Dedicated Support" because no support channel exists; the Contact page is
  real today.
- **Contact rows:** green verified tick when the worker is verified (icon
  plus `sr-only` "Verified"), unlock date, "Call" (`tel:` link) and "Copy"
  (copies the number, announces "Number copied" in a live region). The "⋮"
  menu holds "View profile" (only when the profile is still listed) and
  "Copy number". When an admin removed the number, Call and Copy are replaced
  by the existing "number not available" note.
- **Purchase table date header** shows "Date" with no sort control. The list
  is always newest first; a sort arrow that does nothing would be a fake
  control.
- **Previews:** 3 newest contacts, 3 newest favourites, 5 newest
  purchases, as in the design. "View All" links go to the full pages.
- **Saving a worker** is a Server Action calling `save_worker` /
  `unsave_worker`; the heart updates at once with `useOptimistic` and rolls
  back with an error message if the database refuses. Per Next.js 16 docs
  (`node_modules/next/dist/docs/01-app/02-guides/forms.md`, "useOptimistic";
  `03-api-reference/04-functions/refresh.md`), the action calls `refresh()`
  so counts on the page re-read from the database.
- **Limits in the database:** at most 200 saved workers per customer, and
  120 save/unsave calls per hour (`private.consume_rate_limit`). Reason:
  stops a script filling the table.
- **Hidden or deleted workers:** a deleted worker's saved row is removed by
  `on delete cascade`. A hidden worker's row is kept but not listed or
  counted, and reappears if the admin lists the worker again.
- **Mobile and tablet (<1024 px):** the sidebar is replaced by a top bar
  (logo, account menu, a "Menu" button that opens the same links in a
  drawer). The bottom `MobileTabBar` is not shown on account pages; its
  "Contacts" tab now points to `/account/contacts`.
- All new text goes in `ACCOUNT_TEXT` in `lib/constants.ts`.
- No new dependencies. Framer Motion is not installed; the drawer and menu
  use CSS transitions with `motion-reduce:` variants.

## Out of scope
- Hearts on browse and home worker cards (a later small change, using the
  same `save_worker` action).
- Notifications, ratings and reviews, customer profile photos.
- Sorting or filtering the purchase table.
- Payment provider integration; purchases stay empty until it exists.
- The mobile app screens (the new functions are ready for it).
- Restyling Clerk's `<UserProfile>` on `/account/security` beyond placing it
  in the new shell.

## Data and security
Migration `supabase/migrations/0011_saved_workers_and_dashboard.sql`:

- **Table `public.saved_workers`**
  - `customer_id text not null references public.profiles(id) on delete cascade`
  - `worker_id uuid not null references public.workers(id) on delete cascade`
  - `created_at timestamptz not null default now()`
  - primary key `(customer_id, worker_id)` (no duplicate saves)
  - index `saved_workers_customer_created_idx (customer_id, created_at desc)`
  - index `saved_workers_worker_idx (worker_id)` (cascade deletes)
- **RLS on `saved_workers`:** enabled. One `select` policy: `customer_id =
  (select public.current_user_id())`. No insert, update or delete policies,
  and `insert, update, delete` revoked from `anon` and `authenticated`:
  writes go only through the functions below. Admins get no policy (they do
  not need customers' shortlists).
- **Functions** (all `security definer`, `set search_path = ''`, raise
  `42501` when signed out, execute granted to `authenticated` only):
  - `save_worker(p_worker_id uuid) returns boolean`: rate limit
    `save_worker` 120/hour (`PT429`); worker must exist and be listed
    (else `P0002`); at most 200 saved (`PT400` "saved list full");
    `insert ... on conflict do nothing`; returns true.
  - `unsave_worker(p_worker_id uuid) returns boolean`: same rate limit;
    deletes the caller's row; returns whether a row was removed.
  - `is_worker_saved(p_worker_id uuid) returns boolean`: false when
    signed out (no error), for the profile heart.
  - `list_my_saved_workers(p_limit, p_offset)`: listed workers only, newest
    save first, columns `worker_id, display_name, profession, location,
    photo_key, verification_status, unlock_price_santim, saved_at,
    total_count`. No phone numbers.
  - `get_my_dashboard_summary()`: one row `contacts_count, saved_count,
    succeeded_payments_count, total_spent_santim (bigint)`.
  - `get_my_purchase(p_payment_id uuid)`: the caller's own payment only
    (`where p.customer_id = current_user_id()`); zero rows for anyone
    else's, which the page shows as 404. Columns as `list_my_purchases`
    plus `photo_key`, `has_contact` (a non-revoked `contact_purchases` row
    exists for that payment). No phone number.
  - `list_my_contacts` and `list_my_purchases` are dropped and recreated to
    also return `photo_key` and `verification_status` (return types change,
    so `create or replace` is not enough). Same rules, same `contact_read`
    rate limit on contacts. Grants re-applied.
- **Caching:** nothing in this spec is cached. Every account read is per
  customer and goes through the Clerk-token client inside `<Suspense>`. The
  worker profile's public part stays cached; the heart state is read live in
  its own `<Suspense>` boundary, like the contact panel.
- **Photos:** worker photos come from `photo_key` through `next/image` and
  the global loader at the existing widths (96 for avatars, 256/384 for
  favourite cards). No new width.
- **Outbox:** nothing; no slow work.
- **Secrets / env:** none new.
- **Types:** regenerate `types/database.ts` after the migration.

## Design
Values estimated from the image are marked (est.).

**Shell (≥1024 px)**
- Sidebar: fixed left column, 260 px (est.), full height, `bg-navy`, white
  text. Top: `<Logo theme="dark" size="lg">`. Nav list, 8 px gaps (est.):
  each link 48 px tall, pill `rounded-xl`, Lucide icon 22 px + `text-body
  font-medium`. Current link: `bg-green text-white shadow-glow-green`,
  `aria-current="page"`. Others: `text-white/90 hover:bg-white/10`.
  Icons: `LayoutGrid` Dashboard, `Heart` My Favorites, `Lock` My Contacts,
  `History` Purchase History, `User` My Profile, `Settings` Settings. A
  `border-white/15` divider, then `LogOut` Logout (a form button calling
  the sign-out action). Bottom: skyline (see Decisions), then the tagline in
  `font-script text-h3 text-white` with a `<Swoosh>` in `text-accent`
  under it, rotated −6° (est.), then a green curve at the bottom edge
  (CSS shape with `bg-green`, decorative).
- Main area: `bg-background`, padding 40 px desktop; content max 1280 px.
- Top bar (right aligned): account menu button: 44 px initials circle
  (`bg-green-50 text-green-700 font-bold`), "Daniel M." `font-semibold
  text-navy`, `ChevronDown`.

**Overview (`/account`)**
1. Greeting: `<h1 className="text-h1">` "Welcome back, {firstName}!" with
   the 👋 emoji (`aria-hidden`), then `text-body text-text` "Manage your
   workers, contacts and account all in one place." When the name is empty:
   "Welcome back!".
2. Stat tiles: 4 columns at ≥1024, 2 at 768, 1 below. Each `rounded-card
   shadow-card p-6`, icon left (40 px, decorative), value `text-h2
   font-extrabold text-navy tabular-nums`, label `text-body text-text`.
   Tints: Purchased Contacts `bg-info-50` + `Users` in `text-info`; Saved
   Workers `bg-green-50` + filled `Heart` in `text-green`; Total Purchases
   `bg-warning-50` + `ShoppingCart` in `text-accent`; Total Spent
   `bg-green-50` + `Wallet` in `text-green`. Value "ETB 100" uses
   `formatEtb`. Loading: skeleton bars. Error: tiles show "—" and one
   `ListError` under the row.
3. Banner: `rounded-panel`, `bg-linear-to-r from-green-50 to-surface`, left
   text block (`CircleCheck` 56 px in a `bg-green` circle with white tick,
   `text-h2 font-bold text-navy` "Find the Right Professional for Your
   Needs", `text-body` "Browse our verified workers and unlock their contact
   easily.", `ButtonLink` "Browse Workers" + `ArrowRight` → `/browse`),
   right: `AUTH_PHOTO` (AI-generated, team-supplied, not a worker; credit
   already recorded) with a `bg-green` curved edge on the far right. Photo
   hidden below 768 px.
4. Two cards side by side at ≥1280 (contacts 55%, favourites 45%), stacked
   below. Card header: icon (`Lock` / filled `Heart`, `text-green`),
   `text-h4 font-bold text-navy` title, "View All →" link
   `text-small font-semibold text-green` (green on white passes).
   - **My Purchased Contacts**: rows divided by `border-border`. 56 px round
     photo (initials when none), name `font-bold text-navy` + verified tick
     (`BadgeCheck`, `text-green`), "Profession • Location" `text-small
     text-muted`; date with `CalendarDays` `text-small text-muted`; "Call"
     pill (outline green, `Phone`), "Copy" pill (outline green, `Copy`);
     `EllipsisVertical` icon button (44 px target). Below 768 px the date,
     Call and Copy wrap under the name.
     Empty: `Lock` icon, "No unlocked contacts yet", "Workers whose contacts
     you unlock appear here and stay in your account." + "Browse Workers".
   - **My Favorite Workers**: 3 cards in a row (1 column below 640, 3 from
     640 within the card). Photo top `aspect-[4/3] rounded-xl`, filled heart
     toggle top right (white 36 px circle, 44 px target, `aria-pressed`,
     label "Remove {name} from favorites"), name `font-bold text-navy`,
     profession `text-small`, location with `MapPin` `text-small
     text-muted`, "View Profile" outline green pill full width.
     Empty: `Heart` icon, "No favorite workers yet", "Tap the heart on a
     worker's profile to save them here." + "Browse Workers".
5. Bottom row: Recent Purchase History (wide) + Need Help card (narrow) at
   ≥1280; stacked below.
   - Table ≥768 px: header row `bg-surface-muted rounded-lg text-small
     font-semibold text-navy`: Date, Worker, Profession, Amount, Status,
     Action. Rows: date `formatAccountDate`, worker 32 px photo + name,
     amount `formatEtb`, status `Badge` with icon and text (existing
     `STATUS_STYLE`), "View Details →" `text-green font-semibold`. Below 768
     px: the existing stacked purchase cards with a "View Details" link.
     "View All History →" header link. Empty: `History` icon, "No purchases
     yet", "Your payments will show here once contact unlocking opens."
   - Need Help: `bg-green-50 rounded-card`, `Headset` 40 px `text-green`,
     "Need Help?" `text-h4 font-bold text-navy`, text in `text-text`
     (Muted fails on tints), full-width `ButtonLink` "Contact Us →" →
     `/contact`.

**Other pages in the shell**
- `/account/contacts`: today's contacts list (photo added), paginated.
- `/account/favorites`: grid of favourite cards (1 / 2 / 3 / 4 columns at
  375 / 768 / 1024 / 1440), paginated 20 per page, empty state as above.
- `/account/purchases`: today's list, each row gains "View Details".
- `/account/purchases/[id]`: `Card` with worker photo, name (link when
  listed), profession, date, amount, status badge, payment reference
  (`break-all`, with a Copy button), and when `has_contact` a "Go to My
  Contacts" link. Back link "← Purchase History". 404 page for unknown or
  someone else's id (same response for both).
- `/account/profile` and `/account/security`: unchanged content, new shell.

**Worker profile heart:** an `IconButton` (existing) beside the name in
`WorkerProfileHeader`: outline `Heart` "Save {name} to favorites", filled
`Heart` `text-green` with `aria-pressed="true"` "Remove {name} from
favorites". Streams in its own `<Suspense>`; fallback is the outline heart
(a link to log in when signed out).

**States:** every section has loading (skeleton), error (`ListError`, no
database detail) and empty states. Rate-limited contacts use the existing
message.

**Accessibility:** one `h1` per page; section titles `h2`; nav landmark
"Account sections"; status never by colour alone; focus rings via
`shadow-focus`; all touch targets ≥44 px; drawer traps focus and returns
it to the Menu button; Copy announces through `role="status"`.

**Breakpoints to check:** 375, 768, 1024, 1440 px. No horizontal overflow.

**Assets:** skyline illustration missing (development placeholder only).
No other new assets.

**Tokens:** no new tokens. Every colour above exists in `globals.css`.

## Steps
### 1. Migration and types
Write `supabase/migrations/0011_saved_workers_and_dashboard.sql` exactly as
in "Data and security" (load the `supabase` and
`supabase-postgres-best-practices` skills first). Follow the style of
`0009_clerk_identity.sql` (`current_user_id()`, `consume_rate_limit`, error
codes, grants). Run `npx supabase db reset`, then regenerate
`types/database.ts`. Add SQL checks (in the style the repo already uses for
RLS tests, or a `supabase/tests/` script) proving: signed out gets `42501`;
customer A cannot see or delete B's saved rows; saving a hidden worker
fails; saving twice keeps one row; the 201st save fails; `get_my_purchase`
returns nothing for another customer's payment; summary counts match.
Done: reset succeeds, checks pass.

### 2. Pure helpers and services
In `lib/account.ts`: add `photoKey` and `verified` to `UnlockedContact` and
`PurchaseRecord` mappers; add `SavedWorker` type and `savedWorkerFromRow`;
`DashboardSummary` type and `summaryFromRow` (bigint as number or string,
negative or bad values become 0); `shortName(fullName)` → "Daniel M.";
`firstNameOf(fullName)`. Tests in `lib/account.test.ts`.
In `lib/services/account.ts`: `getMyDashboardSummary`,
`listMySavedWorkers(page, limit?)`, `getMyPurchase(id)`, and a `limit`
option on `listMyContacts` / `listMyPurchases`. New
`lib/services/saved-workers.ts` (`isWorkerSaved`) and
`lib/services/saved-worker-actions.ts` (`"use server"`, `toggleSavedWorker`
taking only the worker id and the wanted state; signed out redirects to
log in then the worker; calls `refresh()`). Map `PT429` / `PT400` /
`P0002` to friendly messages in `ACCOUNT_TEXT`. Done: lint, types, tests
pass.

### 3. Account shell
`app/account/layout.tsx` (static shell), `components/account/account-sidebar.tsx`,
`account-nav-links.tsx` (client, `usePathname` for `aria-current`),
`account-topbar.tsx`, `account-menu.tsx` (client disclosure),
`account-drawer.tsx` (client, <1024 px). Remove `AccountFrame` and
`AccountNav` usage from pages; delete them once unused. Hide
`MobileTabBar` on account pages and point its Contacts tab to
`/account/contacts`. Update `ROUTES` (`accountContacts`,
`accountFavorites`, `accountPurchase(id)`) and every link that meant
"contacts" (grep `ROUTES.account`). Allow Caveat in the sidebar. Read the
Next.js 16 layout and Cache Components docs in
`node_modules/next/dist/docs/` first: anything reading the user sits in
`<Suspense>`. Done: all existing account pages render in the shell.

### 4. Routes
Move today's contacts page to `app/account/contacts/page.tsx`; `/account`
redirects `?page=N` there. Add `app/account/favorites/page.tsx`,
`app/account/purchases/[id]/page.tsx` (+ `not-found.tsx`). Add "View
Details" to `purchase-history.tsx`. Done: every sidebar link works.

### 5. Overview page
`app/account/page.tsx` with components in `components/account/`:
`dashboard-greeting.tsx`, `dashboard-stats.tsx`, `browse-banner.tsx`,
`contacts-preview.tsx` (+ client `copy-phone-button.tsx`,
`contact-row-menu.tsx`), `favorites-preview.tsx`, `favorite-card.tsx`,
`save-worker-button.tsx` (client, `useOptimistic`),
`recent-purchases.tsx`, `help-card.tsx`. Each data section in its own
`<Suspense>` with skeleton, error and empty states. Done: matches the
design at 1440 px.

### 6. Worker profile heart
Add the save button to `WorkerProfileHeader` via a slot, streamed in its
own `<Suspense>` on `app/workers/[id]/page.tsx`; the cached public profile
is untouched. Done: save on the profile, see it on `/account`, remove it
on `/account`, the profile heart is empty again.

### 7. Docs and visual pass
Update `docs/account.md` (routes, functions, limits). Screenshot 375, 768,
1024 and 1440 px, compare with the design, list and fix differences.

## Verification
- Signed out: every `/account/*` URL redirects to `/login?next=…` and back
  after sign in. Profile heart sends to log in, then back to the worker.
- Customer: save, unsave, save twice (one row), reload on another browser
  (still saved). Hidden worker disappears from favourites and the count.
  201st save shows the "list full" message; rapid toggling hits the rate
  limit with a friendly message.
- Someone else's data: customer B opening A's `/account/purchases/<id>`
  gets 404; B's lists never show A's rows (SQL checks in step 1).
- Admin signed in as a customer-less admin: dashboard loads with zeros and
  empty states; no admin data appears.
- Contacts: no phone number appears anywhere except for purchased,
  non-revoked contacts (same as today); revoked contact disappears from the
  preview and the count. Paid twice: one purchase row, counts once.
- Empty account (today's normal case): all four tiles correct (0 / n / 0 /
  ETB 0), three empty states, no fake rows.
- Copy button copies and announces; Call opens `tel:`; menus and drawer work
  by keyboard and close on Escape.
- `/account?page=2` → `/account/contacts?page=2`.
- Contrast test still passes; no horizontal overflow at 375 px.
- `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build` pass.
- End to end: sign up as a new customer, save two workers from their
  profiles, open `/account`, see "2 Saved Workers" and both cards, remove
  one there, see "1".

## AGENTS.md updates
- Section 4 Typography: Caveat allowed "only for the brand tagline on the
  auth pages and the account sidebar" (replaces "only for the handwritten
  tagline on the auth pages").
- Section 6 / 8: "Saved workers live in `saved_workers` (private, RLS
  select-own, writes only via `save_worker` / `unsave_worker`, 200 per
  customer, 120 changes per hour); signed-in only, never cached."
- Section 5 (worker profile line): "Add to Favorites" now exists; ratings
  rule unchanged.
- Section 8 Code structure: `/account` is the overview; contacts at
  `/account/contacts`; account pages share the sidebar layout without the
  site header and footer.
- "No notification bell until notifications exist" next to the ratings
  rule.

## Result
Added at close-out.
