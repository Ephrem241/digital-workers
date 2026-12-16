# 0006 · Login and registration pages from the design

**Date**: 2026-12-16
**Status**: Done

## Goal
`/login` and `/signup` match the approved "Welcome Back Login Page" design: a
navy photo panel with the account benefits on the left, a tabbed Sign In /
Create Account card on the right, and a strip of true trust claims below.
Sign in, sign up, verification, password reset and Google sign in keep
running on Clerk exactly as spec 0004 built them.

## Decisions
- **Restyle Clerk's `<SignIn>` / `<SignUp>`, no custom forms.** Reason: Clerk
  keeps email codes, password reset, bot protection and future MFA working;
  we only change the look through `appearance` (user's choice). Icons inside
  inputs and some spacing are close to the image, not pixel-exact.
- **Email + Google.** The user turns Google on in the Clerk dashboard; the
  code adds nothing provider-specific. Clerk renders only enabled methods, so
  the button appears when it is switched on. Phone sign in stays out.
  This replaces spec 0004's "Out of scope: Google sign in".
- **Trust strip uses true claims only**: real verified-worker count (from
  `getVerifiedWorkerCount`, via the existing `heroTrustItems`, hidden when
  zero or unknown), "Profiles Checked by Our Team", "Pay Per Contact",
  "Contacts Stay Yours". Dropped: "Trusted by 10K+ Customers" (invented),
  "Secure Payments" (payments are not live), "Dedicated Support" (no
  support channel yet).
- **"Remember me" dropped.** Clerk sessions already persist; a checkbox would
  do nothing.
- **Handwritten tagline kept** ("Trusted Professionals. A Better Life"), in
  the Caveat font (SIL Open Font License), self-hosted as
  `app/fonts/caveat-latin-variable.woff2` through `next/font/local`, used only
  for this tagline. Source recorded next to the font, like Manrope. Decorative
  text: `aria-hidden` is not used, it is real text, but it is not a heading.
- **Tabs are links**, not client-side tabs: "Sign In" → `/login`, "Create
  Account" → `/signup`, each keeping a safe `next`. The current one has
  `aria-current="page"`. Reason: each form keeps its own URL, Clerk sub steps
  and the guest redirect in `proxy.ts` stay unchanged.
- **Left-panel copy per page.** Login: "Welcome Back!" / "Sign in to access
  your account". Signup: "Join Digital Workers!" / "Create an account to
  unlock contacts". Benefits list is the same on both (all four are real
  features: unlocked contacts, saved workers, purchase history, account).
- **Photo:** (superseded, see Result) the existing licensed `HERO_PHOTO` (Unsplash, stock model, not a
  listed worker). No new image.
- **"Forgot password?"** stays Clerk's own link, styled green.
- **Without Clerk keys** the card shows the existing "Accounts are not
  available yet" alert inside the new layout (AC-12 of spec 0004 holds).
- All new text goes in `AUTH_TEXT` in `lib/constants.ts`.

## Out of scope
- Phone or passwordless sign in.
- Any change to redirects, `next` handling, `proxy.ts`, Clerk webhook or the
  database.
- The site header (already shows My Account / Sign Up as in the design).
- Restyling `/account/security` (`<UserProfile>`).

## Data and security
No schema, RLS or function change. The only data read is the public
verified-worker count, already cached (`HOME_WORKERS_CACHE_LIFE`: stale 300 s,
revalidate 60 s, 0 s after an admin edit) and read with the session-less
client. Nothing per customer is cached. No new secrets or env vars.
Google OAuth keys live in the Clerk dashboard only.

## Design
Reference: `design/pc/Digital Workers Welcome Back Login Page.png`
(1536 × 1024 at roughly desktop 1440). Values marked ≈ are estimated from the
image.

**Page frame** (`AuthShell`, rewritten): `SiteHeader`, then a full-width hero
band, then the trust strip, then `SiteFooter`. Background `background`.

**Hero band** (`components/layout/auth-hero.tsx`, server component)
- Full-bleed, `bg-navy`, min height ≈ 810 px on desktop, overflow hidden.
- Photo `HERO_PHOTO` via `next/image`, `fill`, `object-cover`, positioned in
  the centre-left ≈ 30–60 % of the width on desktop; a left-to-right navy
  gradient (`from-navy via-navy/85 to-transparent`) sits over its left edge
  so the text stays readable (white on navy, 15.7:1). `priority`/`eager`,
  `sizes` from the fixed width list.
- Bottom-left: decorative green curve (`fill-green`, inline SVG,
  `aria-hidden`), as in the brand panel.
- Inside `Container` (max 1280, padding 16/24/40), a two-column grid at `lg`:
  - **Left column** (≈ 40 %):
    - `h1` in `text-display` (56/36), extrabold, white: line 1 "Welcome
      Back!", line 2 `text-green-bright` "Sign in" + white " to access",
      line 3 "your account". Large text, so green-bright on navy passes 3:1
      (≈ 5.8:1).
    - Supporting text, `text-h4` regular, white: "Find trusted professionals,
      manage your purchases and favorites, and more."
    - Benefits list (`ul`), gap ≈ 16 px: each item a 56 px circle
      `bg-green-50` with a Lucide icon in `text-green` (`Lock`, `Heart`,
      `Clock`, `Settings`), then the label in white `text-h4` semibold:
      "Access Purchased Contacts", "Save Favorite Workers", "View Purchase
      History", "Manage Your Account".
    - Tagline in Caveat, ≈ 36 px, white, rotated −6°, two lines, with an
      `accent` swoosh underneath (existing `Swoosh`, `text-accent`).
  - **Right column**: the auth card, aligned right, width ≈ 560 px, vertical
    margin ≈ 56 px top.
- Mobile (< 1024): the photo becomes a 220 px tall band at the top with the
  heading over it; benefits become a 2 × 2 grid of compact items; tagline
  hidden below `sm`; the card follows full width. No horizontal overflow at
  375.

**Auth card** (`components/layout/auth-card.tsx`)
- `bg-surface`, `rounded-card` (16), `shadow-card`, overflow hidden.
- **Tab bar**: two equal links, height 64, Semibold `text-h4`. Current tab:
  `bg-surface`, `text-navy`, Lucide `User` icon, 3 px `bg-green` underline
  inset 16 px. Other tab: `bg-surface-muted`, `text-text`, Lucide
  `CirclePlus` (or `LogIn` for Sign In when it is the inactive one). Focus
  ring `shadow-focus`. 44 px+ target.
- **Body**, padding 40 (24 on mobile):
  - `h2` `text-h1` bold navy: "Sign In" / "Create Account".
  - Text `text-body` `text-text`: "Welcome back! Please sign in to continue."
    / "Browsing is free. An account lets you unlock worker contacts and keep
    them."
  - Return notice (`FormAlert` info) when `next` is not the default, as now.
  - Clerk component with the new `CLERK_AUTH_CARD` appearance.
  - Footer line: "Don't have an account? **Create Account →**" (or "Already
    have an account? **Sign In →**"), link `text-green` semibold underline,
    Lucide `ArrowRight`. Clerk's own footer is hidden so the line is not
    doubled.
- Loading: existing `AuthFormSkeleton`, restyled to pill fields.
- Error: Clerk shows field and form errors inline (colour plus text).
- Empty (no Clerk keys): `FormAlert` info "Accounts are not available yet".

**Clerk appearance** (`CLERK_AUTH_CARD` in `lib/clerk-appearance.ts`,
classes only, tokens only):
- `formFieldInput`: height 56, `rounded-full`, border `border`, padding-left
  56 for an icon, `text-body`; focus `border-green shadow-focus`.
- Input icons (`Mail` for email, `Lock` for password): Clerk has no slot for
  them, so a rule in `globals.css`, scoped to `.dw-clerk`, draws the icon
  shape with `mask-image` filled with `bg-muted` (token colour, no raw hex).
  The label stays for screen readers (`sr-only`); the placeholder shows
  "Email address" / "Password" as in the design. If Clerk's markup makes
  this fragile, fall back to visible labels above pill inputs without icons,
  and report it as a deviation.
- `formFieldInputShowPasswordButton`: `text-muted`, 44 px target.
- `formButtonPrimary`: height 56, `rounded-full`, `bg-green`
  `hover:bg-green-hover`, `shadow-glow-green`, Semibold `text-h4`, normal
  case.
- `dividerRow` / `dividerText`: "or continue with", `text-text`, lines
  `bg-border`.
- `socialButtonsBlockButton`: height 56, `rounded-full`, `border-border`,
  `bg-surface`, Semibold `text-small` `text-navy`; Clerk's own Google logo
  (brand asset, not recreated).
- `formFieldAction` ("Forgot password?"): `text-green` semibold, underline.
- `footer`: hidden (our own footer line replaces it).
- `header`: hidden (our heading replaces it).

**Trust strip** (`components/layout/auth-trust-strip.tsx`)
- `bg-surface`, padding ≈ 32 px vertical, `Container`.
- Four items in a row at `lg`, separated by 1 px `border` rules; 2 × 2 grid
  on mobile. Each: Lucide icon in `text-green` 32 px (`ShieldCheck`,
  `BadgeCheck`, `Wallet`, `KeyRound`) and label `text-h4` `text-text`.
- Items from `heroTrustItems(verifiedCount)`, plus a first "Verified
  Professionals" item when there is no count. `ul` with `aria-label`
  "Why customers trust us".

**Proposed new tokens**: `--font-script` (Caveat) only. Everything else maps
to existing tokens.

**Assets**: `app/fonts/caveat-latin-variable.woff2` (Google Fonts, OFL). No
new images. Google logo comes from Clerk.

Check at 375, 768, 1024 and 1440 px.

## Steps
### 1. Script font and text
Download Caveat's latin variable woff2 from fonts.gstatic.com into
`app/fonts/`, load it in `app/layout.tsx` with `next/font/local` as
`--font-caveat`, add `--font-script` in `globals.css` and a `font-script`
utility. Add the new copy to `AUTH_TEXT` (left panel per page, benefits,
tab labels, card intro, footer lines, tagline, trust strip). Done when lint,
type check and build pass.

### 2. Hero band, card and trust strip
Create `auth-hero.tsx`, `auth-card.tsx` (tabs as links keeping `next`, with
`aria-current`) and `auth-trust-strip.tsx`; rewrite `AuthShell` to compose
them and take `mode: "login" | "signup"` and `next`. Pure helper
`authTabHref(mode, next)` in `lib/auth.ts` with a test. The trust strip reads
`getVerifiedWorkerCount()` in its own `<Suspense>` so the shell stays static.

### 3. Clerk appearance
Add `CLERK_AUTH_CARD` to `lib/clerk-appearance.ts` and the scoped icon rules
to `globals.css`. Pass it from both pages. Keep `CLERK_EMBEDDED` for any
other user.

### 4. Pages
Update `app/login/[[...rest]]/page.tsx` and `app/signup/[[...rest]]/page.tsx`
to the new shell. Redirect props, `path`, `routing` and `safeNextPath`
unchanged. Update the design-system board if it shows `AuthShell`.

### 5. Visual pass
Run the dev server, screenshot `/login` and `/signup` at 375, 768, 1024 and
1440, compare with the image, list differences, fix, repeat. Also check the
Clerk sub steps (`/signup/verify-email-address`, forgot password) still look
right inside the card.

## Verification
- Signed out: `/login` and `/signup` match the design (screenshots at four
  widths); tabs switch pages and keep `?next=`; keyboard order is tabs →
  fields → button → Google → footer link; focus visible everywhere.
- Sign up with email, verify the code, land on `next` or `/account`.
- Sign in with email; wrong password shows Clerk's error text.
- Forgot password flow reaches the reset step inside the card.
- With Google enabled in Clerk (development instance), "Continue with
  Google" signs in and returns to `next`. With it off, no button and no gap.
- Signed in: `/login` redirects as before (proxy unchanged).
- No Clerk keys: the layout renders with the "not available yet" alert.
- Trust strip: with 0 verified workers no number shows; with some, the real
  count shows.
- Contrast test (`lib/contrast.test.ts`) still passes; no horizontal
  overflow at 375.
- `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build`.

## AGENTS.md updates
- Section 3 "Who owns what → Auth": sign in methods are email + password and
  Google, switched on in the Clerk dashboard; Clerk's prebuilt components are
  restyled through `appearance`, not replaced by custom forms (spec 0006).
- Section 4 Typography: Caveat (`font-script`) is allowed only for the auth
  page tagline (spec 0006).

## Result
Shipped as planned: `/login` and `/signup` use the navy photo hero, a tabbed
card with Clerk's restyled forms, and a trust strip of true claims (real
verified count, then "Profiles Checked by Our Team", "Pay Per Contact",
"Contacts Stay Yours"). Checked at 375, 768, 1024 and 1440 px against the
production build.

Differs from the plan:
- On phones and tablets the order is heading, card, then benefits (not
  benefits first), so the form stays near the top.
- Between 1024 and 1280 px the heading uses the H1 size; the trust strip is a
  2 × 2 grid until 1280 px.
- Clerk's development instance asks for the email first and the password on
  the next step, so the two-field form in the image (and "Forgot password?"
  under it) appears only on Clerk's password step. Clerk's primary button
  says "Continue" (one label for every step), not "Sign In".
- Clerk forces `max-height: 36px` on inputs; `max-h-none` restores 56 px.
- All Clerk screens now load Clerk's CSS in the `clerk` layer
  (`cssLayerName`), so token classes passed through `appearance` win.

Left for later:
- Photo replaced (2026-12-16) by an owner-supplied, AI-generated portrait image,
  `public/images/auth-caregiver-with-toddler.webp` (`AUTH_PHOTO`, converted
  from PNG to WebP, 130 KB). The home page keeps `HERO_PHOTO`. From 1280 px
  the hero has three columns (text 28rem, photo zone, card 33rem) and both
  faces sit between the text and the card, as in the design. From 768 to
  1279 px the photo sits in the right half beside the heading, with the
  card and benefits below; phones keep a photo band on top.

- Sign up, sign in, Google and the no-Clerk-keys state were not exercised end
  to end in this session.

