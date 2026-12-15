# 0002 · Homepage from the desktop design

**Date**: 2026-12-15
**Status**: Done

## Goal
The homepage matches `design/pc/Digital Workers Marketplace Homepage.png`
from header to footer, built only from design system components and tokens.
Visitors can also open simple About, FAQs, Contact, Privacy Policy and
Terms of Service pages that the design links to.

## Decisions
- **Keep How It Works and add "Why Choose Digital Workers?".** AGENTS.md §5
  requires How It Works; the design's feature strip is added after the
  featured workers, followed by How It Works. (User choice.)
- **Build About, FAQs, Contact, Privacy and Terms as simple pages** so every
  link in the design is real. (User choice.) Privacy and Terms carry
  plain-language draft text that the user must review before launch.
- **No invented contact details.** The footer's phone, email and social icons
  are left out until the user provides real ones; "Addis Ababa, Ethiopia" is
  the only contact line. The Contact page says the same. (User choice.)
- **Trust claims reworded to be true** (user choice), keeping the design's
  look:
  - Hero strip: real verified count (or "Profiles Checked by Our Team"),
    "Pay Per Contact", "Contacts Stay Yours" (design: Verified Professionals,
    Secure Payments, Instant Access).
  - Why Choose: Verified & Trusted → "Profiles Checked by Our Team"; Fast &
    Easy → "Browse for Free"; Secure Payments → "Pay Per Contact"; Dedicated
    Support → "Contacts Stay Yours".
  - App promo benefits: "Easy Search", "Pay Per Contact", "Access Your
    Contacts" (design: Secure Payments).
- **Hero subtitle stays the AGENTS.md text**, since §5 fixes it ("Discover
  skilled and reliable workers for your home, business, and everyday
  needs."). The design's wording differs.
- **Search placeholder is "Search for a profession or name…"**, because search
  matches name and profession only, not skills (the design says "…name or
  skill").
- **Location defaults to "All areas"**, not "Addis Ababa" as drawn, so the
  default search doesn't hide workers in other cities.
- **"Browse Workers ▾" is a dropdown of the real categories** from the
  database, each linking to `/browse?category=…`, plus "All workers".
- **Five featured workers from xl (1280px) up** (`FEATURED_COUNT` 4 → 5); four
  below xl, so the grid never leaves one card alone on a row.
- **Login label stays "Log in"** (the verb); the design's "Login" is the noun.
- **Hero photo stays our licensed stock photo.** The design's photo can't be
  reused; only its shape (a wave edge with a green sweep) is copied.
- **Phones keep the approved mobile layout** (`design/phone`). Shared
  components change only at `sm`/`md` and up, except where the design's text
  changes apply everywhere.
- **Icons are Lucide.** The design's multicolour illustrated category icons
  become Lucide icons, each tinted with a token colour.
- **No new dependencies or fonts.** The hand-written tagline in the photo
  stays Manrope extrabold italic.

## Out of scope
- Real phone, email and social links (added when the user provides them).
- Legal review of the Privacy Policy and Terms (the user's job before launch).
- A FAQ editor or CMS: FAQ text lives in `lib/constants.ts`.
- Any change to the phone layout beyond the shared text changes.
- Backend, data or access changes.

## Design
Tokens only (AGENTS.md §4); `Container` gives the 1280px width and the
16/24/40px padding. Breakpoints to check: 375, 768, 1024 and 1440px.

### Header (`components/navigation/site-header.tsx`)
- Logo left. Nav centred: Home (current: green with an underline), Browse
  Workers ▾, About, FAQs, Contact. Login (outline pill, user icon) and
  Sign Up (primary pill) on the right.
- Browse Workers ▾ is a disclosure button (`aria-expanded`, Escape closes,
  focus returns to the button). It opens a `rounded-card shadow-card` panel
  listing "All workers" and each category, with its `CategoryIcon`. Needs a
  small client component; the categories are passed in from the server.
- `NAV_TEXT.links` becomes Home, Browse Workers, About, FAQs, Contact, so the
  mobile menu picks them up. The mobile tab bar is unchanged.

### Hero (`components/hero/*`)
- Above the headline: a `Badge` pill on `green-50` with a check-shield icon:
  "Verified Professionals in Ethiopia".
- Headline as now: navy "Find Trusted Professionals", green "Near You." The
  swoosh under "Near You." is removed (the design has none).
- Subtitle in Text colour.
- Search bar: a white pill with `shadow-card`. Search icon and "Search for a
  profession or name…", divider, map pin and "All areas ▾", then the green
  "Search" pill button.
- Trust row: three plain items (no pill), each a filled green circle with a
  white check and navy small text.
- Photo (lg+): fills the right ~55% from under the header to the bottom of
  the hero. The left edge is a soft S-wave (SVG `clipPath`,
  objectBoundingBox units), with a thick green curved stroke sweeping along
  the bottom-left edge. The tagline "Your Trusted Worker Marketplace" sits
  bottom-right in white extrabold italic, tilted −6°, with an accent
  underline. A navy gradient at the bottom of the photo keeps the white
  tagline readable.

### Popular Categories
- Centred H2 "Popular Categories" with green rules on both sides; subtitle
  "Find the right professional for your needs".
- Eight equal white tiles in one row at xl (4 per row at sm–lg): a
  `rounded-card` border with `shadow-card`, a 40px icon tinted with a token
  colour (Nannies accent, Drivers info, Delivery accent, Houseworkers green,
  Chefs info, Tutors navy, Caregivers green, Others green-bright) and the
  label in navy small semibold.
- The last tile is labelled "Others" (display label only; the category
  name in the database is unchanged) with the `LayoutGrid` icon.

### Featured Professionals
- Left-aligned H3 "Featured Professionals" with a muted subtitle; "View All
  Workers →" outline pill on the right.
- `WorkerCard`: photo on top (4:3) with a "Verified" badge top-right; name in
  bold; a briefcase icon with "Profession • N years exp."; a pin icon with
  the location; then the price "ETB 50" (green, bold) and an "Unlock
  Contact" small pill on `green-50` with a lock icon.
- Grid: 5 columns at xl, 4 at lg, 2 at sm. The phone layout is unchanged.

### Why Choose Digital Workers? (new, `components/home/why-choose.tsx`)
- Centred H2 with side rules.
- Four items in a row at lg (2×2 at sm, stacked on phones), separated by
  vertical `border` dividers. Each is a 56px `IconCircle` (`green-50`, green
  icon matching the reworded claim: ShieldCheck, Search, LockKeyhole,
  BookmarkCheck), a
  navy H4-small title and muted small text.
- No cards or shadows, as drawn.

### How It Works
Unchanged in content; it stays after Why Choose (anchor `#how-it-works`).

### App promo (`components/home/app-promo.tsx`)
- A full-width band inside a slightly wider container (`rounded-card`):
  a gradient from green (left) to navy (right) using tokens only
  (`bg-linear-to-r from-green to-navy`), and a thin white curve at the
  bottom-right.
- Left: the two existing phone mockups, tilted and overflowing the top edge.
  Middle: white H2 "Get the Digital Workers App", white body text, and two
  black "Coming soon" `StoreBadge`s (not links). Right: three benefits, each
  with a `success-bright` filled check circle and white text.
- Contrast: white text sits only on the green → navy gradient (≥ 4.65:1).

### Testimonials
- Title "What Our Customers Say", centred, without side rules (as drawn).
- Three white cards (`rounded-card`, `shadow-card`): a 64px round avatar on
  the left, the quote in navy, "— Name" in bold, five accent stars on the
  right. The demo note stays and the section stays hidden in production.

### Footer (`components/layout/site-footer.tsx`)
- Navy background. Columns: logo (dark) with "Work Smart. Live Better." and
  an accent underline; Quick Links (Home, Browse Workers, About Us, FAQs,
  Contact); Contact Us (map pin + "Addis Ababa, Ethiopia" only).
- A decorative city skyline with green trees bottom-right (the existing SVG,
  redrawn closer to the design: lighter navy buildings and green trees on a
  green hill).
- Bottom bar above a `border-white/15` rule: "© {year} Digital Workers. All
  rights reserved." on the left; "Privacy Policy | Terms of Service" links on
  the right.
- A back-to-top button: a green round `IconLink` (ArrowUp, label "Back to
  top") to `#top`, bottom-right of the footer. A plain link, no JavaScript.
- A white wave along the bottom edge is left out, because it would sit under
  the mobile tab bar; noted as a difference.

### New pages (shared `components/layout/content-page.tsx`)
`/about`, `/faqs`, `/contact`, `/privacy`, `/terms`: `SiteHeader` (current
link marked), a page title band (H1 + muted intro), prose in a 720px column,
then `SiteFooter`. Static, server components, with metadata titles.
- **About:** what Digital Workers is and how it works (admins list workers,
  free browsing, pay per contact, unlocked contacts stay), all from
  AGENTS.md §1.
- **FAQs:** 6–8 questions as `<details>` items (keyboard accessible, no JS):
  is browsing free, how unlocking works, payment status ("Payments are not
  available yet"), what "Verified" means, whether a contact stays unlocked,
  whether workers can sign up (no; admins add them), and refunds (handled
  by our team).
- **Contact:** "Addis Ababa, Ethiopia" and a note that phone and email
  support will be listed here soon. No form (there is no backend for one).
- **Privacy / Terms:** plain-language drafts ("Last updated: 15 December
  2026") covering what is stored and why, and how unlocking works. Each opens
  with a visible `Alert` (info): "Draft. Under review." until the user
  approves the text.

### States
- No categories: the Categories section and the Browse dropdown items are
  hidden ("All workers" stays).
- No featured workers: the section is hidden (as now).
- No testimonials (production): the section is hidden (as now).

### Proposed new tokens
None. The hero wave is a shape, not a token. The app gradient uses the
existing `green` and `navy`.

### Assets
- The hero photo: existing licensed stock (`HERO_PHOTO`).
- Featured photos: existing demo photos. Only 5 of the 7 demo workers
  appear.
- Avatars: existing demo testimonial photos.
- Missing: nothing. Phone mockups stay the existing drawn ones.

### Values estimated from the image
The hero photo width (~55%), the wave curve, tile and card sizes, the gap
between sections, the gradient stops and the skyline shape are estimated from
the 1024px-wide image and scaled to the 1280px container.

## Steps
### 1. Text and routes
Update `lib/constants.ts`: `ROUTES.about/faqs/contact/privacy/terms`;
`NAV_TEXT.links`; new `HOME_TEXT.hero.badge` and the search placeholder;
`HOME_TEXT.whyChoose`; app benefits; testimonials title; footer text; text
for the five pages (`PAGES_TEXT`). Update `lib/home.test.ts` if any helper
changes. Done when lint, tsc and tests pass.

### 2. Header and Browse dropdown
Build `components/navigation/browse-menu.tsx` (client) and wire it into
`SiteHeader`, which receives categories through a cached service call. Done
when keyboard open/close works and pages that use the header still render.

### 3. Hero
Badge, search placeholder, plain trust row, wave-shaped photo with green
sweep. Phones unchanged.

### 4. Categories and featured workers
Tile styling and tinted icons, "Others" label, 5-column grid at xl,
`FEATURED_COUNT = 5`.

### 5. Why Choose, App promo and Testimonials
New `why-choose.tsx` placed in `app/page.tsx`; restyle the app band and the
testimonial cards.

### 6. Footer
Columns, contact line, skyline, bottom bar with Privacy and Terms, back-to-top
link. Add `id="top"` to the body or the header.

### 7. Content pages
`content-page.tsx` and the five routes.

### 8. Compare with the design
Screenshots at 375, 768, 1024 and 1440px; list each difference, fix it,
repeat.

## Verification
- Homepage at 375/768/1024/1440: no horizontal overflow, touch targets ≥44px,
  and it matches the design except for the differences listed above.
- Browse dropdown: mouse and keyboard (Tab, Enter, Escape), with focus visible.
- Every link on the homepage and in the footer opens a real page (no 404).
- The five new pages render; their FAQ `<details>` open with the keyboard.
- `NODE_ENV=production` build: testimonials hidden, no demo data shown.
- `lib/contrast.test.ts` passes.
- `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build`.

## AGENTS.md updates
- §5 Landing page: add "Why Choose Digital Workers?" after the featured
  workers; How It Works stays.
- §11: the footer shows contact details and social links only when real
  ones are supplied; the Privacy and Terms text is a draft until the user
  approves it.

## Result
Shipped 2026-12-15. All eight steps built; lint, type check, 125 tests and the
production build pass. Compared with the design at 375, 768, 1024 and 1440px.

Differs from the plan:
- "Why Choose" is one row from xl (1280px), not lg: at 1024px four columns were
  too narrow, so it is 2×2 below xl.
- Featured cards get a `compact` option (smaller details, price and button at
  xl) so price and Unlock Contact stay on one line in five columns.
- App benefit checks are a green circle with a white check and a white ring,
  not `success-bright` (white on `success-bright` fails 3:1 for icons).
- The hero badge and "View All Workers" use `max-sm:hidden`: `cn` does not
  merge classes, so `hidden` lost to the button's `inline-flex` and the button
  overflowed phones (an existing bug, fixed here).
- Phones show the longer search placeholder cut off with an ellipsis (one
  placeholder for all widths).
- "Others" also uses the grid icon everywhere the category icon appears.

Left for later:
- Real phone, email and social links (footer and Contact page).
- Legal review of the Privacy and Terms drafts; then remove the Draft notice.
- The design's band that runs almost edge to edge and the footer's bottom wave.
- An existing Next.js dev warning on `/` ("URL data during prerendering" from
  the worker services), not caused by this change.

