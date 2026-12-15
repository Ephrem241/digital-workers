# 0001 · Design system from the showcase image

**Date**: 2026-12-15
**Status**: Done

## Goal
Developers build every screen from one set of tokens and components that
match `design/pc/Digital Workers Design System Showcase.png`. A
development-only page at `/design-system` shows every token and every
component state, laid out like the image, so it can be compared with the
image at 1440 px and on a phone (375 px).

## Decisions
- **Colours: the image's values, kept AA-safe.** The image's colours become
  the tokens site-wide. The bright Success #22C55E and Error #EF4444 are used
  only for icons, fills and borders. Text keeps the darker shades that pass
  contrast. (User's answer. Reason: match the image without breaking
  section 10.)
- **The text-safe status tokens keep their names; the bright image colours
  get new `-bright` names.** `error` stays #DC2626, `error-bright` is
  #EF4444, `success-bright` is #22C55E. Reason: if `text-error` were silently
  switched to the bright red, every existing error message would fail
  contrast without anyone noticing.
- **Accent becomes orange #F59E0B, as in the image.** The old green accent
  #10B981 is renamed `green-bright`. Its three current uses (two in the logo
  mark, one in the caregivers category icon) move to the new name, so nothing
  changes visually.
- **Background becomes Warm White #FAFBFC.** Measured: muted text 4.59:1,
  navy 15.1:1. Green as small text is 4.48:1, which is the same edge case as
  before (bold or large only, or on white).
- **Light Green #E6F7F1 replaces `green-50`.** Green text on it is only
  4.19:1, so `green-700` changes to #066B3C (5.96:1), and green text on any
  tint uses `green-700`.
- **Type scale: the image's scale plus a Display size.** (User's answer.)
  H1 40, H2 32 and H3 24 px on desktop. The 56 px hero headline moves to
  `text-display`. Existing headings get smaller on purpose, and step 2
  checks each one.
- **Buttons, inputs, the search bar and chips are pills (fully round)**, as
  in the image. The Select keeps a 12 px radius, and cards keep 16 px. This
  replaces "Button radius 12px" and "Input radius 12px" in AGENTS.md
  section 4. Reason: the image clearly shows pill controls, and the site
  header already uses them.
- **Update components in place.** (User's answer.) Every page picks up the
  new look at once. Home, browse, the worker profile, login and the admin
  list are screenshotted to catch regressions.
- **Skyline and store badges are marked placeholders.** (User's answer.) The
  skyline is a labelled empty area. The store badges show text only, "Google
  Play · Coming soon" and "App Store · Coming soon", with no brand logos and
  no links (AGENTS.md section 5).
- **The heart (save) button is not shown on public worker cards yet.**
  Saving isn't built (`/saved-workers`), and AGENTS.md forbids controls that
  look functional but aren't. WorkerCard takes an optional action slot, and
  the showcase shows the heart's states on a demo card only.
- **Status icons in alerts are decorative** (`aria-hidden`). The title text
  carries the meaning, so a white glyph on bright green (2.3:1) is
  acceptable. Every alert has a text title.
- **"10K+ Happy Customers" appears only on the showcase, labelled demo.**
  StatCard takes its number as a prop. The landing page may only pass real
  counts (section 5).
- **Showcase content lives in `lib/demo-data.ts`** (`DEMO_SHOWCASE`, marked
  `isDemo`, no phone numbers). Component labels such as "Dismiss" and
  "Coming soon" go in `UI_TEXT` in `lib/constants.ts`.
- **Worker card photo:** `supabase/seed/worker-photos/seed/selam-a.jpg` is
  copied to `public/images/demo/worker-selam-a.jpg` (Unsplash License; the
  credit already appears in `supabase/seed/README.md` and is added to that
  file's website-images table). The hero photo is the existing
  `public/images/hero-caregiver-with-child.jpg`.
- **The phone layout is a proposal.** No phone version of the showcase
  exists (`design/phone/` holds app screens). Below 768 px the board stacks
  into one column in the image's reading order.
- No new dependencies. Tailwind 4 `@theme`, Lucide, `next/font/local`
  (Manrope is already self-hosted) and `next/image` cover everything.

## Out of scope
- New behaviour: saving workers, a "Browse Workers" dropdown menu, real store
  links, a real stats endpoint. Components only show these states.
- The skyline illustration and official store badge artwork (assets for the
  user to provide).
- The mobile app (Expo). These tokens will be shared with it later.
- Dark mode.

## Design
All sizes are estimated from the image (1536 × 1024 px board), unless the
image labels them.

### Tokens (`app/globals.css`)
Colours: CSS variable `--dw-*`, exposed as a Tailwind colour.

| Token | Value | Use | Source |
|---|---|---|---|
| `navy` | #0B2345 | brand, headings, navy buttons | image label |
| `green` | #07864B | Emerald: primary actions | image label |
| `green-hover` | #066B3C | hover on green | existing |
| `green-700` | **#066B3C** (was #15803D) | green text on tints | proposed (AA) |
| `green-50` | **#E6F7F1** (was #F0FDF4) | Light Green tints | image label |
| `green-100` | #CFEFE2 | tint hover, chip hover | proposed |
| `green-bright` | #10B981 | logo mark, decorative icons | renamed from `accent` |
| `accent` | **#F59E0B** (was #10B981) | highlights, underline swoosh, footer rule | image label |
| `background` | **#FAFBFC** (was #F8FAFC) | Warm White page background | image label |
| `surface` / `surface-muted` | #FFFFFF / #F1F5F9 | cards / chips, feature card | existing |
| `text` / `muted` / `subtle` / `border` | unchanged | | existing |
| `success` | #16A34A | text-safe success (unchanged) | existing |
| `success-bright` | #22C55E | success icons, alert border | image label |
| `warning` / `warning-50` | #F59E0B / **#FFF7E6** | warning icon / alert background | image / proposed |
| `error` | #DC2626 | error text (unchanged) | existing |
| `error-bright` | #EF4444 | error icons, alert border | image label |
| `error-50` | #FEF2F2 | error alert background | existing |
| `info` | **#3B82F6** (was #2563EB) | info icon, alert border | estimated |
| `info-50` | #EEF4FF | info alert background | proposed |

Type (`@utility`, mobile first, desktop from 1024 px). Weights are from the image.

| Utility | Desktop | Mobile | Weight |
|---|---:|---:|---|
| `text-specimen` | 96 | 64 | 800 (the "Aa" on the showcase) |
| `text-display` | 56 | 36 | 800 (hero headline) |
| `text-h1` | 40 | 30 | 700 |
| `text-h2` | 32 | 26 | 600 |
| `text-h3` | 24 | 20 | 600 |
| `text-h4` | 20 | 18 | 600 |
| `text-body` / `text-small` / `text-caption` | 16 / 14 / 12 | same | 400 |

Radius: `--radius-control` 12 px (select, swatch), `--radius-card` 16 px,
`--radius-panel` 24 px (brand panel, banner), `--radius-swatch` 14 px, and
pills via `rounded-full`.

Glow (`--shadow-*`, so `shadow-glow-green` and so on). All values are estimated:
- `glow-green`: `0 8px 20px -6px rgb(7 134 75 / .45)`. Primary buttons,
  current page, switch on, plus button.
- `glow-navy`: `0 8px 20px -6px rgb(11 35 69 / .40)`. Navy buttons, arrow
  button.
- `card`: `0 12px 32px -12px rgb(11 35 69 / .16)`. Cards, swatches, search
  bar, white icon buttons.
- `card-hover`: `0 18px 40px -12px rgb(11 35 69 / .22)`.
- `glow-success` / `glow-info` / `glow-warning` / `glow-error`:
  `0 8px 24px -10px rgb(<colour> / .35)` on alerts.
- `focus`: `0 0 0 4px rgb(7 134 75 / .18)` around focused fields, together
  with the existing 2 px outline on `:focus-visible`.

Icon sizes: `--icon-sm` 16, `--icon-md` 20, `--icon-lg` 24, `--icon-xl` 28 px.
Lucide icons use a 2 px stroke.

### Components and their states
Every interactive component has default, hover, focus-visible and disabled
states, and keeps a touch target of at least 44 × 44 px (smaller visuals get
`pointer-coarse:min-h-11` or a padded hit area).

1. **Button** (`components/ui/button.tsx`, update). Pill, Semibold 16, height
   48 (lg) or 44 (md); sm is 36 with a 44 px touch target. Variants:
   - `primary`: green with glow-green ("Search")
   - `navy`: navy with glow-navy ("Get Started →")
   - `secondary`: green-50 background, green-700 text ("Unlock Contact" on a card)
   - `outline`: white, 1.5 px green border, green text ("Learn More")
   - `ghost` and `danger`, as today
   - Leading and trailing icon slots.

   New `loading` prop: spinner, `aria-busy`, label kept. Hover darkens and
   strengthens the glow. Active moves down 1 px. Disabled drops the glow.
   ButtonLink shares the same classes.
2. **IconButton** (`components/ui/icon-button.tsx`, new). 48 px circle (md)
   or 40 px (sm). Tones: `navy` (→), `surface` (white with card shadow: ♡ and
   share), `primary` (green with glow: +). `label` is required and becomes
   the `aria-label`. An optional `pressed` prop sets `aria-pressed` and fills
   the heart green.
3. **Input** (update). Pill, height 48, white, 1 px border, card shadow,
   leading icon in muted (✉). Focus: green border plus `shadow-focus`. Error:
   error-bright border with error text below. Disabled: surface-muted. The
   hint is linked with `aria-describedby`, as today.
4. **Select** (update). 12 px radius, height 52, green MapPin icon, navy
   Semibold value, chevron on the right. Focus, error and disabled match
   Input.
5. **Switch** (update). Track 44 × 24: green with glow-green when on,
   `border` colour when off. White knob, label to the right in Small text.
   States: on, off, focus, disabled.
6. **SearchBar** (`components/search/search-bar.tsx`, new). A pill field
   with a search icon, placeholder "Search for a profession…" and a primary
   pill "Search" button inside, all on a card shadow. A visually hidden
   label. It submits a GET to `/browse?q=` with no JavaScript, using the same
   parameter as the existing `worker-search-form`. States: empty, focus,
   disabled.
7. **Chip** (`components/ui/chip.tsx`, new). A 32 px pill with a 44 px touch
   target, in Small Semibold. Variants:
   - `default`: surface-muted with navy text
   - `selected`: green with white text, `aria-pressed` or `aria-current`
   - `more`: white with a border ("+ More")

   It renders as a link or a button.
8. **Pagination** (update). 36 px circles with a 44 px touch target. The
   current page is green with glow-green. Pages are plain navy numbers that
   get a green-50 circle on hover. Previous and next are white circles with
   a border. At the first or last page that arrow is shown disabled
   (`aria-disabled`, not a link) instead of hidden, as in the image.
9. **VerificationBadge** (update). Verified: a white pill with a 1.5 px green
   border, a green ShieldCheck and green-700 text ("✓ Verified"). Pending,
   rejected and suspended keep icon plus label.
10. **SectionHeading** (update). New `bar` variant: a 4 px green vertical
    bar before a navy Bold title ("Brand Colors", "Buttons" …).
11. **CategoryTile** (update `components/categories/category-card.tsx`).
    green-50 tile with 16 px radius. The icon sits in a 56 px circle with a
    slightly darker tint, above a navy Semibold label. Hover lifts it 2 px
    and adds a card shadow. A selected state (`aria-current`) gets a green
    border.
12. **WorkerCard** (update). White, 16 px radius, card shadow (card-hover on
    hover):
    - Photo about 4:3 with a VerificationBadge at the top right.
    - Name in H4 Bold navy, with an optional action slot on the right (the
      heart on the showcase only).
    - Two rows with icons: Briefcase "Houseworker • 6 years exp." and MapPin
      "Addis Ababa".
    - Price "ETB 50" in green ExtraBold 24 and a secondary sm "🔒 Unlock
      Contact" pill.

    Other states: pending verification, no photo (neutral avatar), and
    focus on the card link. Phone numbers never appear in props.
13. **FeatureCard** (`components/ui/feature-card.tsx`, new). surface-muted
    card with 16 px radius:
    - a 64 px green shield icon, centred
    - an H4 navy title
    - Small muted body text, centred
    - a green "Learn More →" link (bold, which passes contrast on
      surface-muted)

    The link is optional.
14. **StatCard** (`components/ui/stat-card.tsx`, new). A white-to-info-50
    card with:
    - a green Users icon
    - the value in H1 ExtraBold navy ("10K+")
    - a label in Small
    - a decorative trend line (inline SVG in info at 40 % opacity,
      `aria-hidden`)

    Also a `loading` skeleton state.
15. **Alert** (`components/ui/alert.tsx`, new). Tinted background (green-50,
    info-50, warning-50, error-50) with a 4 px left border and matching glow
    in the bright tone:
    - a 32 px filled circle icon with a white glyph (✓, i, !, ✕),
      decorative
    - a navy Semibold title and Small muted text, so the title, not the
      colour, carries the meaning
    - an optional dismiss IconButton (X, "Dismiss")

    Error alerts use `role="alert"`, the others `role="status"`. A
    dismissible alert is a small client component that hides itself.
    `FormAlert` keeps its API and is rebuilt on Alert.
16. **Navigation** (update `components/navigation/site-header.tsx`).
    - White bar with the logo.
    - Links in Small Semibold navy. The active link is green with a 2 px
      green underline.
    - "Login": an outline pill with a User icon. "Sign Up": a primary pill
      with a glow.
    - "Browse Workers" gets a chevron only if a menu exists (it doesn't), so
      no chevron.
    - The mobile menu is unchanged apart from tokens.
17. **BrandPanel** (`components/layout/brand-panel.tsx`, new). The left
    column of the image:
    - navy panel with 24 px radius, dark logo
    - the headline in Display white, with "Near You." in green-bright and
      an accent swoosh underline
    - "Skilled. Verified. Reliable." in H4 white
    - skyline placeholder
    - the hero photo, bottom-cropped with a green curved edge

    Built for the showcase. AuthShell may adopt it later.
18. **StoreBadge** (`components/ui/store-badge.tsx`, new). Black rounded
    rectangle (8 px radius, white text) with a small caption line and the
    store name. Coming-soon only: not a link, with `aria-label` "<store>,
    coming soon". AppPromo is rebuilt on it.
19. **BrandBanner** (`components/layout/brand-banner.tsx`, new). Navy to
    green-hover gradient with 24 px radius, height about 100 px on desktop:
    - the dark logo, then the tagline "Your trusted partner for professional
      services in Ethiopia." in white H4 Semibold
    - a white/30 vertical divider
    - "Download Our App" with two StoreBadges
    - the skyline placeholder on the right

    It stacks on phones.
20. **Icons sample.** Search, House, UserRound, Heart, Phone, CalendarDays,
    Settings and Bell at 28 px in navy, with UserRound in green as in the
    image.
21. **Colour swatch** and **type specimen**. These are page-local pieces of
    the showcase: a 64 px rounded square with a card shadow, name in Small
    Semibold and hex in Caption.

### Showcase page (`app/design-system/page.tsx`, rewrite)
It calls `notFound()` in production, as today, and sets `robots: noindex`.

**Layout at 1280 px and wider** (as in the image, max width 1536 px, on
background):
- Left column (300 px): BrandPanel.
- Right area:
  - Row 1: Brand Colors (7 swatches) | Typography ("Aa / Manrope" and the
    scale table with labels H1 Bold 40px …) | Buttons (2×2 buttons, then
    4 icon buttons).
  - Row 2: UI Components (SearchBar, Select, Input, Switch, CategoryTile) |
    Worker Card | Feature Card above Stats Card | Alerts & Notifications
    (4 tones).
  - Row 3, across the full width: Navigation | Pagination with Chips |
    Icons.
  - Row 4: BrandBanner.

**Layout at 768–1279 px:** BrandPanel becomes a full-width top block, then a
2-column grid.

**Layout below 768 px:** one column, in this order: panel, colours,
typography, buttons, UI components, worker card, feature, stats, alerts,
navigation, pagination, icons, banner. No horizontal overflow at 375 px.
The navigation sample collapses to the real mobile header.

Below the board, a **"States" section** shows each component's other
states, labelled: hover and focus (forced with a `data-state` prop used only
here), disabled, loading, error, empty, pressed, selected, dismissible,
pending verification, no photo, and the StatCard skeleton.

Breakpoints to check: 375, 768, 1024 and 1440 px.

### Assets
- `public/images/demo/worker-selam-a.jpg`: copied from the seed folder
  (Unsplash, credited).
- `public/images/hero-caregiver-with-child.jpg`: existing.
- **Missing, placeholder:** the skyline illustration (side panel and
  banner), and the official Google Play and App Store badge artwork.

## Steps
### 1. Tokens
In `app/globals.css`, apply the colour, radius, glow and icon-size tables
from Design. Rename `fill-accent` to `fill-green-bright` in
`components/layout/logo.tsx`, and `text-accent` to `text-green-bright` in
`components/categories/category-card.tsx`. Change `bg-warning` to
`bg-accent` in `site-footer.tsx` and `text-warning` to `text-accent` in
`hero-visual.tsx`, because those are decoration, not warnings. Update the
contrast comment at the top of the file.

Add `lib/contrast.ts`, a pure WCAG contrast-ratio function, with
`lib/contrast.test.ts`. The test asserts that every text/background pair
the components use passes 4.5:1, and that the known failures (white on
`success-bright`, `accent` and `warning`) stay below it, so a future token
change that breaks AA fails the test.

Done when lint, type check, tests and build pass, and the home page looks
the same apart from the background and tint shades.

### 2. Type scale
Change the `@utility` text sizes and add `text-specimen`. Grep every
`text-display` and `text-h1`–`text-h4` usage in `app/` and `components/`.
The hero headline (`components/hero/hero.tsx`) moves to `text-display`.
Check every other heading at 375 and 1440 px and list any that now look
wrong.

Done when the checks pass and the screenshots of home, browse and a worker
profile are reviewed.

### 3. Controls
- Update Button (pill, glow, `loading`), Input, Select, Switch, Pagination
  and VerificationBadge.
- Add IconButton and Chip.
- Add new labels to `UI_TEXT`.
- Use Chip in the browse filters only where chips already exist (`active-filters.tsx`).

Done when the existing forms (login, signup, admin worker form) still work
and the checks pass.

### 4. Cards and feedback
- Update SectionHeading (`bar`), CategoryCard → tile look, and WorkerCard
  (optional action slot; no heart on public pages).
- Add FeatureCard, StatCard and Alert, and rebuild FormAlert on Alert with
  the same API.

Done when the home, browse and account pages render with the new cards and
the checks pass.

### 5. Brand pieces
- Restyle SiteHeader.
- Add BrandPanel, StoreBadge and BrandBanner, and rebuild AppPromo's badges
  on StoreBadge (still "Coming soon", no links).
- Copy the worker photo.
- Add `DEMO_SHOWCASE` to `lib/demo-data.ts`.
- Add the photo credit row to `supabase/seed/README.md`.

### 6. Showcase page
Rewrite `app/design-system/page.tsx` with the layout and the "States"
section above, using only the components and tokens from steps 1–5. Keep
the production `notFound()`. Hover and focus are forced through a
`data-state` prop that only the showcase passes.

### 7. Compare and fix
Open `/design-system` at 1440, 1024, 768 and 375 px in the browser, take
screenshots, and compare them with the image. List every difference, fix
it, and repeat until only estimated values and placeholders differ. Then
screenshot `/`, `/browse`, `/workers/demo-selam-a`, `/login` and
`/admin/workers` at 375 and 1440 px for regressions.

## Verification
- `/design-system` at 1440 px matches the image side by side: colours, type,
  radii, glows, icons and copy. Every remaining difference is listed (for
  example estimated values and placeholders).
- At 375 px: one column, no horizontal scroll, and every control at least
  44 px.
- In a production build (`npm run build && npm start`), `/design-system`
  returns 404.
- Keyboard: Tab through the showcase. Every control shows the focus ring,
  the alert dismiss works with Enter and Space, and the switch toggles with
  Space.
- Contrast: `lib/contrast.test.ts` passes. No white text on
  `success-bright`, `accent` or `warning` anywhere (grep).
- No raw hex values or Tailwind palette colours in components (grep for `#`
  and `-(gray|slate|emerald|red|blue)-` in `components/` and `app/`).
- No phone numbers in `DEMO_SHOWCASE` or any props.
- Regression screenshots of home, browse, worker profile, login and admin
  workers look right. The login and signup forms still submit and show
  errors.
- `npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build` pass.

## AGENTS.md updates
In section 4, after approval and at close-out (`/sync`), with a link to
this spec:
- **Brand Colors table:** Accent becomes #F59E0B (orange). Add Light Green
  #E6F7F1, Warm White background #FAFBFC, `success-bright` #22C55E and
  `error-bright` #EF4444, the last two for icons and fills only. The old
  Accent Green #10B981 becomes `green-bright`.
- **Contrast notes:** add white on #22C55E (2.3), white on #EF4444 (3.8),
  and green on Light Green (4.19, use `green-700` #066B3C).
- **Typography Scale:** H1 40/30, H2 32/26, H3 24/20, plus Display 56/36
  for hero headlines.
- **UI Rules:** buttons and text inputs are pills. The Select keeps 12 px.
  Add the glow shadow tokens.
- **Section 4 intro:** point to `/design-system` as the living reference.

## Result
Shipped 2026-12-15. `/check verify` passed on the second run.

- **Tokens:** every colour, radius, shadow (card, glow, focus), icon size
  and type size lives once in `app/globals.css` (`--dw-*` variables and
  `@theme inline`). Tailwind's default palette is switched off.
  `lib/contrast.ts` and `lib/contrast.test.ts` read the CSS and fail the
  build's tests if a text pair drops below AA.
- **Components:** new `IconButton`, `Chip`, `Alert`, `DismissibleAlert`,
  `FeatureCard`, `StatCard`, `SearchBar`, `StoreBadge`, `Swoosh`,
  `SkylinePlaceholder`, `BrandPanel` and `BrandBanner`. Button, Input,
  Select, Switch, Pagination, Badge, CategoryCard, WorkerCard, PriceLabel,
  SectionHeading, Logo, FormAlert and the site header were updated in
  place. Showcase only states are forced with a `forceState` prop
  (`data-state`).
- **Showcase:** `/design-system` (dev only, `notFound()` in production,
  `noindex`) shows the board as in the image, then a States section with
  every state of every component.
- **Verification:** lint, type check, 125 tests and the build pass.
  Production returns 404 for `/design-system`. Keyboard focus, the switch
  (Space) and alert dismiss (Enter, Space) work. At 375 px on a touch
  device there is no horizontal scroll and every control has a 44 px
  target. The first run found bordered chips at 42 px and the worker name
  link at 22 px; both now use a fixed, centred 44 px `::before` target.
  Home, browse, a worker profile, login, signup and the admin redirect were
  checked for regressions.
- **Values estimated from the image:** the glow shadows, info #3B82F6,
  `green-100`, `info-50`, `warning-50`, and the mobile type sizes.
- **Known differences left:** "+ More" wraps in the chips sample, the search
  placeholder is slightly truncated, the nav sample scrolls sideways on
  phones instead of collapsing, and the real nav labels are longer than the
  image's. The skyline and store badges are marked placeholders.
- **Left for later:** on `/browse`, the breadcrumb "Home" link and one
  filter checkbox are under 44 px (they predate this work).
