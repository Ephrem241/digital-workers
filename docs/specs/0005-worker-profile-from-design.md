# 0005 · Worker profile page from the desktop design

**Date**: 2026-12-16
**Status**: Done

## Goal
`/workers/[id]` matches `design/pc/Digital Workers Profile Marketplace.png`
(the "(1)" file is the same image) from header to footer, using only data
we really hold and only design system tokens and components. Customers see
a large photo, the worker's key facts at a glance, a simpler Unlock Contact
card, a Share This Profile card, an About + Key Information card, and four
Similar Professionals in a row.

The page already exists and works (data, contact unlock states, similar
workers, not-found, loading). This spec changes its layout and look. It
changes no data access, no database and no unlock logic.

## Decisions
- **No ratings, review counts or Reviews tab** (user choice). There is no
  review data, and AGENTS.md forbids invented ratings. Applies to the
  profile header and to the Similar Professionals cards.
- **No tab bar** (user choice). Experience, Reviews and Location have no
  data. About / Key Information and Similar Professionals are plain sections.
- **Share card has WhatsApp, Telegram and Copy link only** (user choice).
  Add to Favorites is left out until `/saved-workers` builds saved workers
  (no placeholder controls, same rule as spec 0003).
- **No "View More Photos (4)" button.** A worker has one photo (`photo_key`).
- **"Available Now" becomes the real availability type** ("Full-time",
  "Part-time", "Live-in", "Flexible hours", from `PROFILE_TEXT.availability`).
  We do not track live availability, so "Available Now" would be untrue.
- **"Addis Ababa, Bole" / "Bole Area" become the stored location only**
  ("Addis Ababa"). We store no area.
- **"6+ Years Experience" uses the real number** ("6 years experience",
  "1 year experience", and "New to the platform" is not used: 0 shows
  "Less than 1 year experience").
- **The "Verified Professional by Digital Workers" highlight follows the
  real status.** Verified: green shield, "Verified Professional / by Digital
  Workers". Pending: clock icon, "Verification in progress". Rejected or
  suspended: the highlight is left out (the status badge still shows). The
  green check after the name appears only when verified, with an accessible
  label "Verified".
- **The photo's "Verified" pill** is the existing `VerificationBadge`
  (`appearance="outline"`) for every status, so status is never colour only.
- **Unlock card copy:** title "Unlock Contact", line "Get {first name}'s
  phone number and contact directly.", price in green as drawn, then the
  existing action for each access state (signed out, locked, unlocked,
  payments not available, rate limited, error). The design's footer line
  "Secure & Instant Access" is reworded to the true "Shown only after
  confirmed payment", because unlocking is not instant while payments are
  unavailable. The "How unlocking works" list is removed to match the
  design; the footer line keeps the key promise.
- **Unlocked state keeps today's behaviour:** "Unlocked" badge, the phone
  number and the Call button replace the price and Unlock button.
- **Similar Professionals shows 4 workers** (was 3), as drawn, in a new
  side-photo card layout. "View All" links to the worker's category in
  `/browse`, as today. No heart on these cards (see Share card decision).
- **Breadcrumb as drawn:** home icon + "Browse Workers" > name. The "Home"
  crumb is replaced by the house icon on the Browse Workers link, as in the
  design.
- **Share links use the current page address** read in the browser
  (`window.location`), so no new environment variable is needed. WhatsApp:
  `https://wa.me/?text=<text + url>`; Telegram:
  `https://t.me/share/url?url=<url>&text=<text>`. Both open in a new tab
  with `rel="noopener noreferrer"`. Copy link uses the Clipboard API and
  announces "Link copied" in a polite live region; if the Clipboard API
  fails it announces "Couldn't copy the link".
- **Footer and header unchanged.** The design's phone, email and social
  icons stay out until the user provides real ones (AGENTS.md §11).
- **Demo note and demo badge stay** on demo profiles, as today.

## Out of scope
- Reviews and ratings, a photo gallery, work history, maps or areas.
- Saved workers / Add to Favorites (`/saved-workers`).
- Any change to data, RLS, caching, the unlock flow or Server Actions.
- The mobile app.

## Data and security
No data or access change. The page reads the same `getWorkerProfile`,
`getSimilarWorkers` (limit raised from 3 to 4, same cached query and cache
tag) and `getContactAccess` (per customer, never cached, inside its own
`<Suspense>`). No phone number appears anywhere except in the unlocked
state, exactly as today. Share links contain only the public profile URL.

## Design
Page background `background`; content inside `Container` (16 / 24 / 40 px
padding, 1280 px max). All cards: `Card` (surface, `border-border`,
16 px radius, `shadow-card`).

**Grid (lg and up):** two columns, main `1fr` and a sidebar `22rem` with
a 32 px gap. The sidebar holds the Unlock card and the Share card stacked
(24 px gap), and the Unlock card is sticky (`top-24`) as today. Below `lg`
the order is: breadcrumb, header block, Unlock card, Share card, About card,
Similar Professionals.

**1. Breadcrumb** (`text-small`): `House` icon (Lucide, 16 px, green-700)
+ "Browse Workers" link (navy, hover green-700 underline), `ChevronRight`
(muted), current name (navy, semibold, `aria-current="page"`).

**2. Header block** (no card, on the page background), three parts side by
side from `xl`; photo + details side by side from `sm`, highlights below
them until `xl`:
- **Photo:** 4:5 portrait, about 330 × 330 px at 1440 (width `w-full`
  max 20.5rem on sm+, full width on phones capped at 24rem), radius
  `rounded-card`, `shadow-card`, `object-cover`, `next/image` with
  `preload` and `sizes="(min-width: 640px) 330px, 100vw"` (served from the
  fixed width list). No photo: `green-50` square with initials in green, as
  today. `VerificationBadge appearance="outline"` at top-right, 12 px inset.
- **Details** (`flex-col gap-3`):
  - `h1` name: `text-h1` (40 / 30 px) bold navy; when verified, a
    `BadgeCheck` icon (24 px, `green`) after it with `aria-label="Verified"`
    (`role="img"`).
  - Profession pill: `green-50` background, `green-700` text, small
    semibold, category icon (from `CategoryIcon`) 16 px, `rounded-full`,
    `px-3.5 py-1.5`.
  - Facts list (`dl`, `text-body`, text colour `text`), each with a 20 px
    green icon: `Clock` "{n} years exp."; `MapPin` location;
    `CalendarCheck` availability. Demo badge here on demo profiles.
  - Short bio: the first paragraph of `bio`, `text-body` muted, clamped to
    3 lines (`line-clamp-3`). The full bio is in the About card.
  - "Skills & Languages" `text-h4`-weight label (`text-body` bold navy),
    then one wrap of `Chip`-style static pills (`green-50` background,
    `green-700` text, `text-small` semibold, 32 px tall, no hit area since
    they are not interactive): skills first, then languages. Rendered as a
    `ul`. Left out when both are empty.
- **Highlights** (`ul`, `gap-3`, 1 column at `xl` beside the details,
  2 columns from `sm` below `xl`, 1 column on phones): each item is a
  `surface` tile, `rounded-card`, `border-border`, `shadow-card`,
  `px-5 py-4`, a 32 px green icon (`ShieldCheck` / `Clock` for pending,
  `Users` experience, `MapPin` location, `Clock` availability) and
  `text-body` navy text on up to two lines. Items: verification (see
  Decisions), "{n} years experience", location, availability.

**3. Unlock Contact card** (`Card elevated`, `p-6`, `flex-col gap-4`):
`h2` "Unlock Contact" `text-h3` bold navy; line `text-body` muted; price
`text-h1` bold `green` (40 / 30 px is large text, so 4.48:1 on white
passes the 3:1 rule; `tabular-nums`); existing state
actions (`PanelAction`), full width, standard 48 px button with the lock
icon; a `border-t border-border pt-4` footer with a `ShieldCheck` (green,
20 px) and the footer line in `text-small` navy semibold, centred. Phone
row and "Unlocked" badge as today in the unlocked state.

**4. Share This Profile card** (`Card`, `p-6`, `gap-4`): `h2` `text-h4`
bold navy; a row of three 48 px round links/buttons (`IconLink` /
`IconButton` size `md`): WhatsApp (`green` background, white icon; icon
from Lucide `MessageCircle`, as Lucide has no WhatsApp logo), Telegram
(`info` background is for icons only, so use `navy` background with a
white `Send` icon), Copy link (`surface` with `border-border`, navy
`Link` icon; turns to `Check` for 2 s after copying). Each has a visible
tooltip-free accessible label ("Share on WhatsApp", "Share on Telegram",
"Copy link"). Until the page has hydrated, the WhatsApp and Telegram links
are not rendered (no broken absolute URL); the row keeps its height.

**5. About card** (`Card`, `p-6 lg:p-8`, two columns from `md`: text
`1fr`, key info `20rem`, 32 px gap):
- `h2` "About {first name}" `text-h3` bold navy; full `bio` in `text-body`
  colour `text`, paragraphs kept.
- Key Information box: `green-50` background, `rounded-control` (12 px),
  `p-5`; `h3` "Key Information" `text-body` bold navy; `ul` of rows with a
  20 px `CircleCheck` (`green`) and `text-body` colour `text` (not muted:
  muted on a tint fails, AGENTS.md §4): "Experience: {n} years",
  "Languages: {list}" (left out when empty), "Availability: {type}",
  "Location: {location}".

**6. Similar Professionals** (`section`, `gap-5`): heading row with a 4 px
`green` bar before `h2` "Similar Professionals" (`text-h3` bold navy) and a
"View All" outline pill link (`ButtonLink variant="outline" size="md"`,
`ArrowRight`). Grid: 1 column on phones, 2 from `sm`, 4 from `xl`, 16 px
gap. Card = new `WorkerCard layout="side"`: photo on the left (~ 7.5 rem
wide, full card height, `rounded-card` inner radius), right side: name
(`text-body` bold navy) + verified check icon, profession (small muted),
location with `MapPin` (caption muted), then a bottom row with the price
(`PriceLabel`, green, bold) and a small "Unlock Contact" pill
(`green-50` background, `green-700` text, `Lock` icon, caption semibold,
44 px touch target) linking to that worker's `#contact`. The whole card
links to the profile (existing stretched-link pattern), hover
`shadow-card-hover`.

**States:**
- Loading: `WorkerProfileSkeleton` reshaped to the new layout (photo block,
  details lines, highlight tiles, sidebar card), `aria-busy` + sr-only
  status text, as today.
- Contact panel loading: the panel with `access={null}` ("Checking…"), as
  today.
- Not found: unchanged `not-found.tsx`.
- No similar workers: the section is left out, as today.
- No photo, no skills, no languages, empty bio: each element is left out
  or falls back (initials) without leaving gaps.

**Motion:** none added. Hover transitions only (`duration-150`), so nothing
to gate on `prefers-reduced-motion`.

**New tokens:** none. Every value maps to existing tokens.

**Assets:** none. The design's photo is not used; workers show their own
photo (R2) or demo stock photos already in `public/demo/`.

**Breakpoints to check:** 375, 768, 1024, 1440 px. No horizontal overflow;
every interactive control at least 44 × 44 px on touch.

## Steps
### 1. Text and data limit
Add the new strings to `PROFILE_TEXT` in `lib/constants.ts` (breadcrumb,
highlights, unlock card line and footer, share card labels and copy
messages, key information labels, "View All", experience wording for 0 / 1
/ n years). Remove `contact.points` / `pointsLabel` once unused. Raise the
similar workers limit to 4 in `app/workers/[id]/page.tsx`. Add pure helpers
to `lib/worker-profile.ts` with tests in `lib/worker-profile.test.ts`:
`shareLinks(url, text)` (returns encoded WhatsApp and Telegram URLs),
`experienceLabel(years)`, `firstParagraph(bio)`. Done: lint, type check and
tests pass.

### 2. Profile header block
Rewrite `WorkerProfileHeader` in `components/workers/worker-profile.tsx` as
the photo + details + highlights block described in Design §2, with a new
`ProfileHighlights` component. Done: page renders with real and demo data,
verified / pending / no-photo cases look right.

### 3. Unlock card and Share card
Restyle `ContactUnlockPanel` per Design §3, keeping every access state and
`PanelAction` unchanged in behaviour. Add `components/workers/share-profile.tsx`
(client component) per Design §4. Put both in the sidebar column.

### 4. About card and Similar Professionals
Rewrite `WorkerProfileDetails` as the About + Key Information card (§5).
Add `layout="side"` to `WorkerCard` (§6) and use it in the page's
`SimilarWorkers`. Update the breadcrumb (§1) and the skeleton.

### 5. Design system page
Add the side-photo worker card and the profile highlight tile to
`/design-system`, next to the existing worker cards.

### 6. Compare with the design
Open `/workers/<demo id>` at 375, 768, 1024 and 1440 px, screenshot, compare
with the design, list differences, fix, repeat.

## Verification
- Signed out: Unlock Contact goes to log in and returns to `#contact`.
- Signed in, not purchased: Unlock Contact ends at "Payments are not
  available yet"; no phone number in the HTML or network responses.
- Signed in with a purchased contact: "Unlocked" badge, phone number and
  Call button shown; someone else's purchase does not unlock it.
- Admin: same as customer view (admin rights do not change the public page
  beyond what the database already allows).
- Demo profile: demo note and badge shown, `noindex`, unlock shows the demo
  message.
- Worker with no photo, no skills, no languages, pending and rejected
  status, 0 and 1 year experience.
- Share: WhatsApp and Telegram links open with the encoded profile URL;
  Copy link copies and announces "Link copied".
- Keyboard: every control reachable with a visible focus ring; one `h1`;
  headings in order.
- Screenshots at 375, 768, 1024, 1440 px; no horizontal overflow.
- `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build`.

## AGENTS.md updates
- §5 (Featured Worker Cards) or §7: "The worker profile shows only data we
  hold: no ratings, reviews, photo galleries or live availability until
  they exist ([spec 0005](docs/specs/0005-worker-profile-from-design.md))."
- §11: "Share links are built in the browser from the current URL; no site
  URL variable ([spec 0005](docs/specs/0005-worker-profile-from-design.md))."

## Result
Shipped as planned: photo + details + highlights header, Unlock Contact and
Share cards in a sticky sidebar, About + Key Information card, and four
side-photo Similar Professionals cards (`WorkerCard layout="side"`).
Checked at 375, 768, 1024 and 1440 px with no horizontal overflow; lint,
type check, 148 tests and the production build pass.

Differences from the plan:
- The About card is one column between `lg` and `xl` (two columns at `md`
  and from `xl`): beside the sidebar at 1024 px the bio column was too narrow.
- The Unlock card's footer line is `text-caption` so it stays on one line
  next to its icon.
- Unlocked, the card's title reads "Contact details" (`unlockedTitle`),
  since "Unlock Contact" no longer fits that state.
- `PROFILE_TEXT.verificationNote` and the "How unlocking works" list were
  removed (no longer shown).

Not checked: signed-in and purchased states in the browser (the unlock logic
and its components did not change; their tests pass), and Copy link in a
real browser (needs clipboard permission).
