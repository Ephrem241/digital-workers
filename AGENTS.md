# Digital Workers — Project Instructions

This file is the project's memory and holds every decision that is still
true. Each lasting choice is one line here with its reason, and the full
trade off stays in the plan that made it. Plans are build specs in
`docs/specs/` (numbered `NNNN-title.md`, each with a `**Status**:` line), and
the product scope lives in `docs/scope/`. Specs are history once shipped;
this file holds what is still true. `CLAUDE.md` only points here.

> If this project uses Next.js 16 or newer, keep the block that `next dev`
> writes at the top of this file ("This is NOT the Next.js you know") and read
> `node_modules/next/dist/docs/` before writing Next.js code. APIs differ from
> older versions (for example, `proxy.ts` replaces `middleware.ts`).

## 1. Project Overview

Digital Workers is a professional worker discovery platform, initially for
Ethiopia.

Customers discover professional workers and pay individually to unlock each
worker's phone number.

### Business Model
- Workers are uploaded and managed exclusively by administrators.
- Workers do not have accounts or dashboards.
- Customers can browse worker profiles without paying.
- Customers must pay to unlock an individual worker's phone number.
- Each successful contact purchase grants permanent access to that specific
  contact.
- Prices are displayed in Ethiopian Birr (ETB).
- The initial language is English. Keep all UI text in one place
  (`lib/constants.ts` or a dictionary file), not scattered through components,
  so Amharic can be added later without a rewrite.

### Worker Categories
- Nannies
- Drivers
- Delivery workers
- Houseworkers
- Chefs
- Tutors
- Caregivers
- Other professionals

Categories are stored in the database (admins manage them), not hard-coded.
The list above is the initial seed.

## 2. Platforms

1. Public website and landing page
2. Customer-facing mobile application for Android and iOS
3. Admin dashboard

Build the website first. The mobile app will be built separately with React
Native and Expo, sharing the backend and design system. Do not build the
mobile app unless explicitly requested.

**Because the mobile app shares the backend,** every business rule that
matters (who may see a phone number, whether a payment succeeded, prices,
duplicate prevention) lives in Supabase: Postgres functions, RLS policies, and
Edge Functions or server routes that the app can also call. Never put such a
rule only in a Next.js component or Server Action, or the mobile app would
have to copy it.

## 3. Technology Stack

### Website
- Next.js App Router
- TypeScript
- Tailwind CSS
- Lucide React
- Framer Motion

### Backend
- Supabase: PostgreSQL, Edge Functions, Cron (the database and every
  business rule)
- Clerk: sign in and sessions for customers and admins, connected to
  Supabase as a third party auth provider
  ([spec 0004](docs/specs/0004-clerk-auth-r2-media/index.md))
- Cloudflare R2: worker photos and all other media files; Cloudflare
  delivers and resizes public photos from our media domain (see section 8,
  "Media storage")

Supabase Auth and Supabase Storage are not used (spec 0004 removes the old
`worker-photos` bucket). Never store image or video files in Postgres; the
database stores only each file's R2 object key.

### Mobile Application
- React Native
- Expo
- Talks to the same Supabase project with `@supabase/supabase-js`, under the
  same RLS policies, signing in with Clerk's Expo SDK and passing the Clerk
  token through supabase-js `accessToken`. It never holds a server secret (no
  service-role key, no R2 keys, no Clerk secret).
- Shares types with the website: generate database types with
  `supabase gen types typescript` into `types/`.
- Push notifications, when they are needed: Expo Notifications, sent by the
  outbox worker (section 8), never directly from a request.

### Expo rules (when the mobile app is built)
- Expo ships breaking changes every SDK release, so don't trust memory.
  Before touching an Expo, EAS or React Native API, check the `expo` major
  version in `package.json` and read
  `https://docs.expo.dev/versions/v<major>.0.0/`. For anything else, start
  from https://docs.expo.dev/llms.txt and follow its links.
- Always add packages with `npx expo install <package>`, never `npm install`,
  so versions match the SDK.
- Expo Router: every file in the routes folder is a screen and `_layout.tsx`
  files define navigators. Keep components, hooks and utils outside it.
- `ios/` and `android/` are generated. Never create or edit them by hand;
  configure native behaviour in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library
  with native code, switch to a development build (`npx expo run:ios`).
- Where the app lives (a `mobile/` folder in this repo or its own repo) is
  decided with `/architect` before the app is built.

### Report files
- `pdfkit` (PDF) and `write-excel-file` (Excel) build report exports, on the
  server only. Reason: no browser or outside service, and Amharic prints with our own
  fonts ([spec 0015](docs/specs/0015-admin-reports-analytics.md)).

Use the existing project dependencies and conventions whenever possible. Do
not introduce unnecessary dependencies.

### Payments
The payment provider has not been chosen yet. Do not invent one, and do not
write integration code for a provider until the user names it (for example
Chapa or Telebirr). Until then, the unlock flow stops at "Payments are not
available yet" (see section 7).

Before the mobile app takes payments, check the Apple App Store and Google
Play rules with the user: they may require their own in-app purchase system
for unlocking digital content inside an app. Do not assume either way.

### Who owns what
Each tool has one job. Ask before moving a responsibility to a different tool.

- **Auth:** Clerk is the source of truth for sign in and sessions, on the
  website and in the mobile app. Supabase verifies Clerk tokens and RLS reads
  the user id with `public.current_user_id()` (`auth.jwt()->>'sub'`, text),
  never `auth.uid()`. Roles live in `profiles.role` in Postgres, never in
  Clerk metadata. A Clerk webhook (Edge Function) syncs email and first name
  into `profiles`; `ensure_profile()` covers a late webhook; deleted Clerk
  users are soft deleted (`deleted_at`) so purchase history stays
  ([spec 0004](docs/specs/0004-clerk-auth-r2-media/index.md)).
  Workers have no accounts.
- **Sign in methods:** email + password and Google, switched on in the Clerk
  dashboard (no code per provider). `/login` and `/signup` restyle Clerk's
  `<SignIn>` / `<SignUp>` through `appearance` (`CLERK_AUTH_CARD`, Clerk CSS in
  the `clerk` layer below utilities); never replace them with custom forms.
  Reason: Clerk keeps verification, reset and bot checks working
  ([spec 0006](docs/specs/0006-auth-pages-from-design.md)).
- **Data:** Supabase Postgres. Categories, workers, prices, purchases and
  payments all live here.
- **Business rules:** Postgres (RLS policies and functions) and Supabase Edge
  Functions, so the website and the mobile app share them. Never only in a
  Next.js component, Server Action or React Native screen.
- **Media files:** Cloudflare R2, delivered and resized by Cloudflare
  (section 8, "Media storage"). The database stores object keys only.
- **Website and admin dashboard:** Next.js, hosted on Vercel.
- **Mobile app:** React Native with Expo, using the same Supabase backend.
- **Background jobs** (emails, SMS, push, R2 clean-up and cache purge, payment
  reconciliation): `private.outbox_jobs` and the `outbox-worker` Edge
  Function, run every minute by Supabase Cron (section 8).
- **Payments:** not chosen yet (see Payments above).
- **Analytics and error tracking:** not chosen yet. Ask before adding one.
- **AI decisions:** not used yet. When a feature needs one, it follows "AI
  decisions" below and starts with `/ai-decision`.

### AI decisions
- **Model:** Claude Haiku 5.5 (`claude-haiku-5-5`) through the AI SDK with
  the `@ai-sdk/anthropic` provider. Read the current AI SDK docs on
  structured output before writing code; the API changes between versions.
  Pin `ai` and `@ai-sdk/anthropic` to exact versions.
- **Validation:** every call returns structured output validated against a
  Zod schema: one of the allowed options (defined in code or read from the
  database) plus `confidence: "low" | "medium" | "high"`. No probabilities.
- **Fallback:** a schema mismatch, error, timeout or `low` confidence all
  fall back to the normal non-AI path (plain filters, the search as typed).
  An AI failure never blocks the customer or shows them an error.
- **Limits:** the model chooses between options code found; code parses
  numbers, prices and places. It never sees phone numbers, payment data or
  customer personal data, and never decides access, prices or payment
  status.
- **Key:** `ANTHROPIC_API_KEY`, only in Edge Function secrets or server-only
  variables, never behind `NEXT_PUBLIC_` or `EXPO_PUBLIC_`. Calls run on the
  server, never from the browser or the app.

## 4. Design System

Follow the approved Digital Workers visual design system. Its living
reference is `/design-system` (development only, 404 in production), built
from `design/pc/Digital Workers Design System Showcase.png`: every token and
every component state is shown there
([spec 0001](docs/specs/0001-design-system-showcase.md)).

### Brand Colors

| Token | Value |
|---|---|
| Primary Navy | #0B2345 |
| Primary Green | #07864B |
| Green Bright | #10B981 (logo mark and decorative icons only) |
| Accent | #F59E0B (orange highlights only, never behind white text) |
| Light Green | #E6F7F1 (`green-50` tint) |
| Background | #FAFBFC (Warm White) |
| Admin Background | #F7F9FC (`admin-background`, admin pages only; green text on it uses `green-700`) |
| Surface | #FFFFFF |
| Text | #1F2937 |
| Muted Text | #64748B |
| Border | #E2E8F0 |
| Success | #16A34A |
| Success Bright | #22C55E (icons and fills only) |
| Warning | #F59E0B |
| Error | #DC2626 |
| Error Bright | #EF4444 (icons and fills only) |
| Info | #3B82F6 (icons and fills only) |

- Define these once as CSS variables in `app/globals.css` and expose them as
  Tailwind colours (`navy`, `green`, `green-bright`, `accent`, `surface`,
  `muted`, `border`, `success`, `warning`, `error`, `info`, the `-bright`
  status colours and tints such as `green-50` and `green-700`). Components
  use those names only, never raw hex values or Tailwind palette colours
  (the default palette is switched off).
- The plain status names (`success`, `error`) stay safe for text; the
  `-bright` names are the image's brighter colours for icons and fills.
  Reason: switching `text-error` to the bright red would silently break
  contrast everywhere ([spec 0001](docs/specs/0001-design-system-showcase.md)).
- Check contrast (WCAG AA: 4.5:1 for normal text, 3:1 for large text and
  icons). `lib/contrast.test.ts` reads `globals.css` and checks every text
  pair. Measured for this palette:
  - Pass: white on Primary Navy (15.7:1), on Primary Green (4.65:1), on Error
    (4.8:1); Text and Muted Text on Background and Surface; `green-700` on
    Light Green (5.96:1).
  - **Fail:** white on Accent and Warning (2.2:1), on Success Bright
    (2.3:1), on Green Bright (2.5:1), on Success (3.3:1), on Error Bright
    (3.8:1). Put navy text on those colours instead, or use them only for
    icons, borders and large text. Muted Text on the tints is about 4.3:1,
    so text on a tint (for example alert bodies) uses Text.
  - **Borderline:** Primary Green as small text is 4.48:1 on Background and
    4.19:1 on Light Green. Use it as small text only on white; on tints use
    `green-700` (#066B3C).

### Typography
- Primary font: Manrope, self-hosted with `next/font` (no Google Fonts `<link>`).
- Headings: Bold or Semibold
- Body text: Regular
- Buttons: Semibold
- Caveat (`font-script`, self-hosted) only for the handwritten tagline on
  the auth pages and the account and admin sidebars; nowhere else
  ([spec 0006](docs/specs/0006-auth-pages-from-design.md),
  [spec 0010](docs/specs/0010-admin-dashboard-from-design.md)).

### Typography Scale

| Style | Desktop | Mobile |
|---|---:|---:|
| Display (hero headlines) | 56px | 36px |
| H1 | 40px | 30px |
| H2 | 32px | 26px |
| H3 | 24px | 20px |
| H4 | 20px | 18px |
| Body | 16px | 16px |
| Small | 14px | 14px |
| Caption | 12px | 12px |

The scale follows the showcase image; the 56px size is reserved for hero
headlines as `text-display` ([spec 0001](docs/specs/0001-design-system-showcase.md)).

### UI Rules
- Card radius: 16px
- Button radius: fully round (pill), as in the showcase image
- Input radius: text inputs and the search bar are pills; the Select keeps
  12px
- Chips are 32px pills with a 44px touch target
- Standard button height: 44–48px. Smaller controls (36px buttons, chips,
  pagination, icon buttons, small text links) reach 44px on touch screens,
  either by growing under `pointer: coarse` or with a transparent, centred
  44px `::before`. Reason: the image's compact sizes stay on desktop
  without failing touch targets on phones.
- Shadows come only from tokens: `shadow-card`, `shadow-card-hover`,
  `shadow-glow-*` (green and navy buttons, the current page, status alerts)
  and `shadow-focus`. No ad hoc shadow values.
- Mobile page padding: 16px
- Tablet page padding: 24px
- Desktop page padding: 40px
- Maximum content width: 1280px

Use generous spacing, clear visual hierarchy, subtle shadows, and consistent
component styling. The interface must feel professional, trustworthy,
welcoming, and modern. Avoid generic template designs, excessive gradients,
excessive animations, and unnecessary decorative elements.

## 5. Landing Page

The initial website must include:

1. Navigation
2. Hero section
3. Worker search
4. Popular categories
5. Featured professionals
6. How It Works
7. Mobile app promotion
8. Testimonials
9. Footer

A "Why Choose Digital Workers?" strip sits after the featured workers and
before How It Works; both stay, and its claims must be true today
([spec 0002](docs/specs/0002-homepage-from-design.md)).

### Hero
Headline: "Find Trusted Professionals Near You."

Supporting text: "Discover skilled and reliable workers for your home,
business, and everyday needs."

Include:
- Profession search
- Location selection
- Search action
- Trust indicators
- Professional photography

Trust indicators must be true. Show real counts from the database (for
example "120 verified workers") or a factual statement about the verification
process. Never invent numbers, ratings or press logos.

Photography: use licensed stock or the shop's own photos, and record the
source. Never use a real worker's photo on marketing sections without their
consent.

### Featured Worker Cards

Each card may display:
- Profile photo
- Name or approved display name
- Profession
- Location
- Experience
- Verification status (shown with text or an icon plus label, not colour alone)
- Contact unlock price

Never display worker phone numbers on public pages.

The worker profile shows only data we hold: no ratings, reviews, photo
galleries, tabs without content or live availability until that data exists
([spec 0005](docs/specs/0005-worker-profile-from-design.md)).

### How It Works
1. Discover Professionals
2. Unlock Contact
3. Connect Directly

### Mobile App Promotion
Include Google Play and Apple App Store badges. The apps are not published
yet: show the badges as "Coming soon", not as links. Do not invent store URLs.
Turn them into links only when the user provides the real URLs.

### Testimonials
Until there are real customer testimonials (with permission to publish them),
this section uses clearly marked demo content in development and is hidden in
production. Never publish invented testimonials as real.

## 6. User Roles

### Admin
Administrators can:
- Create worker profiles
- Edit worker information
- Upload worker photos
- Verify worker information
- Manage worker categories
- Set contact unlock prices
- Manage customer accounts
- View transactions
- Manage refunds and payment issues

Admin access is checked in at least two places: the server (route protection)
and the database (a permission check in RLS and in every admin function). A
hidden button in the UI is not protection.

Three admin roles, stored in `profiles.role`
([spec 0010](docs/specs/0010-admin-dashboard-from-design.md)) and given by a
Super Admin in Settings; nobody changes their own. Reason: one Super Admin
always remains, and every change is logged ([spec 0016](docs/specs/0016-admin-settings.md)):
- `super_admin`: everything.
- `admin`: workers, categories and customers. Sees no money at all.
- `finance_admin`: payments, refunds, revenue and financial reports only.

Every check asks `has_admin_permission('workers' | 'customers' | 'finance' |
'roles' | 'settings')`, whose role map exists only in Postgres; `is_admin()` means "any
admin role" and protects no data by itself. Reason: one place to change what
a role may do, for the website and the mobile app.

- Sign-ins, security events, IP addresses and the audit export need `roles`;
  every role sees the rest of its own areas. Reason: they are about the admins
  themselves ([spec 0017](docs/specs/0017-admin-audit-logs.md)).
- Security notifications cannot be turned off, and each admin reads only their
  own, with the role checked on every read. Reason: nobody silences an alert
  about an admin ([spec 0018](docs/specs/0018-admin-notifications-center.md)).
- `customers` covers every support ticket, `finance` only payment, refund and
  contact-unlock ones. Internal notes have their own table that no customer
  function reads. Reason: a query mistake cannot show a note to a customer
  ([spec 0019](docs/specs/0019-admin-support-center.md)).
- Reports need `finance`, and show customers only as totals. Reason: a finance
  admin may not read customer records
  ([spec 0015](docs/specs/0015-admin-reports-analytics.md)).
- "Require two-factor for admins" is enforced in the database from Clerk's
  `fva` claim, and only a session that used it can turn it on. Reason: it also
  covers the mobile app, and nobody locks everyone out
  ([spec 0016](docs/specs/0016-admin-settings.md)).
- Price limits are checked by a trigger when a price is set or changed. Reason:
  the form, bulk changes and the mobile app follow one rule, and older prices
  stay ([spec 0016](docs/specs/0016-admin-settings.md)).
- Subcategories are for admins only and never shown on the public site. Reason:
  owner's choice ([spec 0016](docs/specs/0016-admin-settings.md)).
- Only published (`is_listed`) and `verified` workers are public. Reason:
  customers pay only for workers an admin has checked
  ([spec 0011](docs/specs/0011-admin-worker-management.md)).
- Suspending remembers the earlier status and restoring returns to it.
  Reason: a restored worker is never verified by accident
  ([spec 0011](docs/specs/0011-admin-worker-management.md)).
- Verification decisions are kept in `worker_status_history`; its notes never
  go in the audit log. Reason: notes can hold personal details
  ([spec 0011](docs/specs/0011-admin-worker-management.md)).

### Customer
Customers can:
- Browse workers
- Search and filter workers
- Create an account
- Purchase individual contacts
- View unlocked contacts
- Review purchase history
- Manage their account
- Save workers as favourites and compare up to three

Saved workers are read and compared only through `list_my_saved_workers`
(public workers only, at most three ids per comparison, never a phone
number), and the comparison selection lives in the URL. Reason: one function
for the website and the mobile app, and no server state
([spec 0008](docs/specs/0008-favorites-and-comparison.md)).

### Worker
Workers do not have accounts. Do not create worker authentication, worker
dashboards, or worker self-service profile editing.

Workers are still people whose personal data is stored. Admins record that a
worker consented to being listed, and can hide or delete a worker's profile.

## 7. Contact Unlocking

The contact unlocking process must follow this sequence:

1. Customer views a worker profile.
2. Customer selects Unlock Contact.
3. If unauthenticated, redirect to authentication, then return to the same
   worker.
4. Customer initiates payment.
5. Backend verifies payment success with the provider (webhook or verify API).
6. Backend records the contact purchase.
7. Customer receives access to the worker's phone number.

### Data model rules
- Phone numbers live in their own table (for example `worker_contacts`),
  separate from the public `workers` table. Its RLS only lets a customer read
  a row if a paid `contact_purchases` row exists for them and that worker (or
  they are an admin). Public worker queries cannot select it, even by mistake.
- `contact_purchases` has a unique constraint on `(customer_id, worker_id)`,
  so a customer can never be charged or recorded twice for the same contact.
- `payments` stores the provider's transaction reference with a unique
  constraint. The webhook handler is idempotent: receiving the same event
  twice records one purchase.
- The price charged is decided on the server from the worker's current price
  and stored on the payment row. Never take the amount from the browser.
- Store money as integers in the smallest unit (santim), not floats.
- Decide with the user what a refund does to access. Until decided, a refund
  is recorded but access is not removed automatically.

- A worker whose contact was bought cannot be deleted, and the phone number
  can be changed but not removed. Reason: customers paid for permanent access
  ([spec 0011](docs/specs/0011-admin-worker-management.md)).

### Security Rules
- Never expose phone numbers in public API responses.
- Never include phone numbers in frontend demo data.
- Never rely on frontend state to determine payment success.
- Verify payment server-side.
- Enforce access permissions server-side.
- Customers must only access contacts they have purchased.
- Previously purchased contacts remain accessible.
- Prevent duplicate charges and duplicate purchase records.
- Rate-limit unlock attempts and contact reads per account, in the database,
  to slow down scraping.

Do not implement fake payment success states. Until a payment provider is
integrated, "Unlock Contact" leads to a clear "Payments are not available
yet" state on the checkout page, not a simulated success.

- A provider integration turns money into access only through
  `record_verified_payment` (service role), after the provider's verify API
  confirmed the payment. Reason: one place checks the amount, currency, mode
  and duplicates ([spec 0009](docs/specs/0009-checkout-page.md)).
- Revenue is the sum of `succeeded`, `live` payments, so a refunded payment
  drops out of every total. Reason: the dashboard shows money we kept
  ([spec 0010](docs/specs/0010-admin-dashboard-from-design.md)).
- Purchases are counted from `contact_purchases`, never from payments. Reason:
  a customer who paid twice bought one contact
  ([spec 0015](docs/specs/0015-admin-reports-analytics.md)).
- `payments`, `contact_purchases` and `refunds` are written only through
  database functions, and triggers refuse deletes, changed amounts and unknown
  status moves. Reason: no client or server key can rewrite a financial record
  ([spec 0014](docs/specs/0014-admin-transactions.md)).
- A provider implements `supabase/functions/_shared/payments/provider.ts`; a
  webhook body is only a hint, and `verifyPayment` decides. Reason: a forged or
  old webhook can never unlock a contact
  ([spec 0014](docs/specs/0014-admin-transactions.md)).
- Webhook events are stored without their payload. Reason: payloads hold names
  and phone numbers ([spec 0014](docs/specs/0014-admin-transactions.md)).
- An admin can settle a payment issue with a note, which never grants access.
  Reason: only a provider-confirmed payment unlocks a contact
  ([spec 0014](docs/specs/0014-admin-transactions.md)).
- A support ticket never changes a payment; checks and refunds stay on the
  transaction page. Reason: one refund path, with its own permission and log
  ([spec 0019](docs/specs/0019-admin-support-center.md)).
- The methods offered at checkout come from `payment_providers`; enable a row
  only after real test payments pass (`ready_at`, set with SQL). Reason: the
  website and the mobile app never offer a method that does not work
  ([spec 0009](docs/specs/0009-checkout-page.md),
  [spec 0016](docs/specs/0016-admin-settings.md)).
- Maintenance mode refuses only new payments, in the database. Reason: bought
  contacts stay open and a started payment can finish
  ([spec 0016](docs/specs/0016-admin-settings.md)).
- Settings never accepts or shows a provider key, only its name and whether it
  is set. Reason: a key that never enters the page cannot leak
  ([spec 0016](docs/specs/0016-admin-settings.md)).

## 8. Architecture

### Code structure

Use reusable components. Recommended structure:

```
app/
  page.tsx
  browse/
  workers/
  login/
  signup/
  account/
  admin/

components/
  layout/
  navigation/
  hero/
  search/
  workers/
  categories/
  forms/
  ui/

lib/
  services/        # all data access (server queries, browser clients)
  supabase/        # server.ts (Clerk token per request), public.ts (no session)
  media.ts         # builds public media URLs from R2 object keys (pure, no secrets)
  media-loader.ts  # next/image loader: Cloudflare resizing URLs from object keys (pure)
  utils.ts
  constants.ts

types/
  index.ts

supabase/
  migrations/      # numbered SQL migrations; never edit one that has shipped
  functions/       # Edge Functions, shared by the website and the mobile app

docs/
  architecture.md  # what each scaling layer costs, and why it was added
  scope/           # product scope, kept current by /scope and /sync
  specs/           # numbered feature plans (from TEMPLATE.md) and /architect decisions
```

- Keep components small, typed, and focused.
- Use server components by default. Use client components only when
  interaction requires them.
- Keep data access separate from presentation: components never query
  Supabase directly. They call a function in `lib/services/`.
- Keep pure logic (pricing, filters, mappers) out of files that import a
  Supabase client or `next/headers`, so it can be unit-tested.
- RLS is on for every table. A new table needs its RLS policies in the same
  migration.
- `workers` and `worker_contacts` are written only through the `admin_*`
  functions; direct writes are revoked. Reason: no client can skip a rule or
  the history ([spec 0011](docs/specs/0011-admin-worker-management.md)).
- Important changes are recorded by database triggers in
  `private.audit_events`: ids only, never names, emails or phone numbers. A
  new table that admins manage adds its trigger in the same migration.
  Reason: no client can skip the log, and a deleted person does not live on
  in it ([spec 0010](docs/specs/0010-admin-dashboard-from-design.md)).
- `private.audit_events` is append-only for every role and kept forever; old and
  new values only for fields that say nothing about a person. Admins' IP
  addresses are in `private.audit_requests` for 90 days. Reason: proof must not
  change, and personal data must not stay
  ([spec 0017](docs/specs/0017-admin-audit-logs.md)).
- Admin requests use `lib/supabase/admin.ts`, which records refused actions. A new
  admin write is added to `lib/audit-actions.ts` and
  `private.audit_action_area`. Reason: a refused change rolls back its own log
  row ([spec 0017](docs/specs/0017-admin-audit-logs.md)).
- Admin notifications are created only by the trigger on
  `private.audit_events`; a new kind goes in `private.notification_rule`. They
  store no names or text. Reason: one source of events, and a deleted person
  does not live on ([spec 0018](docs/specs/0018-admin-notifications-center.md)).
- Realtime carries only an empty signal, on private topics (one per admin,
  `support-admin`, `support-customer:<id>`), and the page reads its data again;
  pages other than Notifications and Support reload only the bell. Reason:
  nothing leaks, and an unsaved form is not reset
  ([spec 0018](docs/specs/0018-admin-notifications-center.md),
  [spec 0019](docs/specs/0019-admin-support-center.md)).
- Closed support tickets are deleted with their files after 12 months, and the
  audit log never holds their text. Reason: complaints hold personal details
  ([spec 0019](docs/specs/0019-admin-support-center.md)).
- Profile views are anonymous daily counts sent by the browser, and never
  affect money or public ranking. Reason: anyone can send them
  ([spec 0015](docs/specs/0015-admin-reports-analytics.md)).
- Report files are built on request and logged, never stored; the page and the
  files share `lib/admin-report-tables.ts`. Reason: a file always matches the
  screen, and no financial file is left lying around
  ([spec 0015](docs/specs/0015-admin-reports-analytics.md)).
- Never use the Supabase service-role key in the app. Never give a server
  secret a `NEXT_PUBLIC_` prefix. R2 keys, the cache purge token and the
  Clerk webhook secret live
  only in Edge Function secrets; `CLERK_SECRET_KEY` and `AUDIT_SIGNING_SECRET`
  (also in Supabase Vault) are server only Vercel variables.

### Scaling: start simple, grow one bottleneck at a time
- Version 1 is one Next.js app on the host (for example Vercel) and one
  Supabase database. Do not add load balancers, Redis, queue services, read
  replicas or sharding "just in case".
- Add a layer only when something actually breaks or is measured to be slow.
  Fix that one bottleneck, and record in `docs/architecture.md` what was added,
  why, and what it costs.
- When something is slow, check in this order:
  1. a missing index or a bad query
  2. caching
  3. moving slow work to a queue
  4. read replicas
  5. sharding (last, and only with the user's go-ahead)
- Don't add new infrastructure without asking. Postgres can hold shared
  state, queues and counters at this platform's size.

### Servers keep no state
- The host runs several copies of the app, and any copy may answer any
  request. Nothing about a user may live in a module variable or in server
  memory between requests: no sessions, counters, rate limits or payment
  status.
- Sessions are Clerk cookies. Rate limits and counters live in
  Postgres. In-memory state is allowed only as a labelled fallback.

### Database
- All access goes through the Supabase client (PostgREST, which pools
  connections). If a direct Postgres connection is ever added, use Supabase's
  pooler URL (port 6543), never the direct one.
- Add indexes in the same migration as the queries that need them. From the
  start that means at least: workers by category, location and active
  status; `contact_purchases (customer_id, created_at desc)`; and payments by
  provider reference.
- Search by name or profession: start with an index-backed Postgres query
  (`ilike` with `pg_trgm`, or full-text search). No external search service
  until that is measured to be too slow.

### Media storage (Cloudflare R2)
R2 is file storage, not a database. Files go in R2; the database stores each
file's object key (for example `workers.photo_key`) and nothing else about the
bytes ([spec 0004](docs/specs/0004-clerk-auth-r2-media/index.md)).

- Two buckets:
  - **Public media** (`R2_PUBLIC_BUCKET`): copies of the main photo of
    public workers, made by the outbox worker, keys `workers/<worker_id>/<uuid>.webp`,
    plus brand images (`brand/`) and category icons (`categories/`), uploaded
    straight there because they are public by nature
    ([spec 0016](docs/specs/0016-admin-settings.md)). Served through a
    Cloudflare custom domain (for example `media.<domain>`). Never use the
    rate-limited `r2.dev` URL in production.
  - **Private files** (`R2_PRIVATE_BUCKET`): original worker photos (up to 5
    per worker, so a draft's photo is never public;
    [spec 0011](docs/specs/0011-admin-worker-management.md)), ID scans, verification
    documents and consent records. Never public, no custom domain. Admins
    view them only through presigned GET URLs that expire within 5 minutes,
    issued by an Edge Function after a `workers` permission check, never cached or
    stored.
- Support files are private and never public. The `support-files` Edge Function
  checks a copy that the uploader cannot write to, and opens it through 5 minute
  links. Reason: a file cannot be swapped after its check
  ([spec 0019](docs/specs/0019-admin-support-center.md)).
- Worker photo and brand uploads are admin only, straight from the browser:
  1. The admin dashboard resizes and re-encodes the image in the browser
     (WebP, longest side at most 1200 px). This also removes EXIF data, which
     can contain the GPS location where the photo was taken.
  2. It asks the `media-upload-url` Edge Function for an upload URL, sending
     the worker id, file type and size, with the Clerk token.
  3. The function checks the `workers` permission, the worker's consent and the photo
     limit, allows
     only JPEG, PNG or WebP up to 5 MB, creates the object key itself, and
     returns a presigned PUT URL for the private bucket that expires within
     5 minutes, with
     `Content-Type`, `Content-Length` and `Cache-Control` signed.
  4. The browser uploads straight to R2 (the S3 API host; presigned URLs do
     not work on custom domains), then saves the key through
     `admin_add_worker_photo`, which checks it belongs to that worker.
- The client never chooses the bucket or the object key.
- Store keys, not full URLs. `lib/media.ts` and `lib/media-loader.ts` build
  URLs from `NEXT_PUBLIC_MEDIA_BASE_URL`, so the domain can change without
  a data migration.
- A new photo always gets a new key (never overwrite). Public media is then
  cached as immutable, and an old cached URL never shows the wrong person.
- Display images with `next/image` through the global loader
  `lib/media-loader.ts`, which asks Cloudflare to resize
  (`/cdn-cgi/image/width=<w>,quality=75,format=auto,fit=scale-down,onerror=redirect/<key>`)
  when `NEXT_PUBLIC_MEDIA_RESIZE=on`; local paths starting with `/` pass
  through. Widths stay on the fixed list in `next.config.ts`
  (`deviceSizes` 640, 828, 1200; `imageSizes` 96, 256, 384). Reason: each
  width is a billed unique transformation (5,000 free a month), and the
  outbox purges every resized URL by exact address. A new width or quality
  must also be added to the purge list. Never set `images.unoptimized`,
  which would bypass the loader.
- Database triggers write an outbox job in the same transaction when a worker
  becomes or stops being public, or a photo changes. The outbox worker copies
  the main photo to the public bucket, or deletes the public copy and purges
  its original and resized URLs from Cloudflare's cache. A worker who is not
  public never has a public photo (the database refuses one); the originals
  stay private so restoring brings it back
  ([spec 0011](docs/specs/0011-admin-worker-management.md)).
- Sign R2 requests with `aws4fetch` (`npm:` import in Deno Edge
  Functions). Do not add the AWS SDK.
- Environment variables:
  - Edge Function secrets only: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`,
    `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_BUCKET`, `R2_PRIVATE_BUCKET`,
    `MEDIA_BASE_URL`, `CLOUDFLARE_ZONE_ID`, `CLOUDFLARE_CACHE_PURGE_TOKEN`
  - Public: `NEXT_PUBLIC_MEDIA_BASE_URL`, `NEXT_PUBLIC_MEDIA_RESIZE`
- The R2 API token has Object Read & Write on the two buckets only; the
  purge token has only Zone > Cache Purge.
- Record R2 and image resizing in `docs/architecture.md`: what they store
  and do, why they were chosen (no fee each time a photo is viewed, resizing
  per device), and what they cost (R2: 10 GB free, then storage per GB-month
  plus operations; resizing: 5,000 unique transformations a month free, then
  $0.50 per 1,000).

### Caching: decide what may be stale
- Public data that is the same for everyone and read far more than written
  may be cached across requests, with a tag that every admin write clears:
  categories, the public worker list and profiles (without phone numbers),
  and landing page counts. Read it with a session-less client
  (`lib/supabase/public.ts`), so the cache can only hold what an anonymous
  visitor may see. Write down how stale each item may be (for example "worker
  list: up to 60 s, 0 s after an admin edit").
- Platform settings (name, logos, support contacts, maintenance banner) are
  cached up to 5 minutes, 0 s after an admin edit. Reason: the banner may lag,
  but the database refuses a new payment live
  ([spec 0016](docs/specs/0016-admin-settings.md)).
- A failed read inside `"use cache"` returns a safe default with a short
  `cacheLife` when every page depends on it. Reason: a thrown error fails the
  whole build even when it is caught.
- Public worker photos are cached by Cloudflare's CDN from the R2 custom
  domain (original and resized). Private documents and presigned URLs are
  never cached.
- The Clerk token based Supabase client is never used inside `"use cache"`,
  and every `auth()` read sits inside `<Suspense>`.
- Never cache phone numbers, purchase status, payment status, prices being
  charged, or anything per customer. Those are always read live and checked by
  the database.
- A "use cache" read awaited outside `<Suspense>` needs `cacheLife`
  `stale` of at least 300 s (`revalidate` may stay lower, for example
  60 s). Reason: Next.js leaves entries with a shorter `stale` out of the
  App Shell and reports them as URL data (`instant-shell-url-data`); see
  `HOME_WORKERS_CACHE_LIFE` in `lib/home.ts`.

### Slow work goes to a queue
- The customer waits only for what they need now. Receipts, emails, SMS,
  admin alerts and provider reconciliation go into an outbox table, and a
  worker (a cron-pinged route or Edge Function) sends them.
- Every job has retries with a limit, an idempotency key, and a "failed" state
  that an admin can see. A third-party outage must never undo or block a
  payment that already succeeded.
- Pending payments are rechecked with the provider through the outbox
  (`payment_check`), hourly for 7 days. Reason: a lost webhook must not leave a
  customer who paid without the contact
  ([spec 0014](docs/specs/0014-admin-transactions.md)).

### Checklist for every new feature
1. Does any server copy remember something between requests? Move it to the
   database or the browser.
2. Does a new query filter or sort a growing table? Add the index.
3. Is the data public, the same for everyone, and read far more than written?
   Cache it with a tag, clear the tag on admin writes, and write down how
   stale it may be.
4. Does it touch phone numbers, money or purchases? Don't cache it. Let the
   database decide and enforce it.
5. Does the customer wait on a slow or third-party service? Queue it.

## 9. Responsive Design

Support desktop, tablet and mobile.

Mobile requirements:
- No horizontal overflow
- Touch-friendly controls (at least 44 × 44 px)
- Responsive typography
- Compact navigation
- Readable worker cards
- Accessible forms
- Appropriate mobile spacing

Test the layout at approximately 375px, 768px, 1024px and 1440px.

## 10. Accessibility

- Use semantic HTML.
- Provide accessible labels for inputs.
- Support keyboard navigation.
- Maintain visible focus states.
- Use appropriate image alt text.
- Ensure sufficient text contrast (see the colour notes in section 4).
- Do not communicate status through colour alone.
- Respect `prefers-reduced-motion` for Framer Motion animations.

## 11. Development Rules

Before modifying code:
1. Inspect the existing project structure.
2. Read the relevant files.
3. Identify existing dependencies and conventions.
4. Preserve existing working functionality.

Do not:
- Rewrite the backend without explicit approval.
- Remove existing functionality.
- Invent API endpoints.
- Invent payment integrations.
- Expose private information.
- Add unnecessary packages.
- Use placeholder links that appear functional.
- Claim features work when they are not implemented.
- Put a secret behind `NEXT_PUBLIC_` or `EXPO_PUBLIC_`: both are bundled into
  what users download. Secrets (Supabase service-role key, R2 keys,
  Cloudflare API tokens, Clerk secret and webhook keys, payment keys) live only in Edge
  Function secrets or server-only variables. Never
  commit `.env`; keep variable names, without values, in `.env.example`.

Ask before:
- adding a dependency or service,
- changing the database schema once real data exists,
- deleting data.

In the mobile app, prefer Expo modules over third-party libraries.

Whenever you need input from the user, ask through your tool's built-in
question panel, so they pick from options instead of typing. Give two to four
clear options with the recommended one first. Fall back to plain text only if
no such panel exists.

The footer and the Contact page show a phone number or email only once an
admin enters real ones in Settings, and social links only once the user
supplies them, and the Privacy and Terms pages keep
their "Draft" notice until the user approves the text. Reason: no invented
contact details or unreviewed legal text
([spec 0002](docs/specs/0002-homepage-from-design.md),
[spec 0016](docs/specs/0016-admin-settings.md)).

Share links (WhatsApp, Telegram, Copy link) are built in the browser from
the current page address, so there is no site URL variable
([spec 0005](docs/specs/0005-worker-profile-from-design.md)).

Use realistic sample content for UI development. Keep demo data in one place
(for example `lib/demo-data.ts`), mark every record as demo, never include
phone numbers in it, and replace it with real data when the backend is
connected. Demo data must never ship to production pages.

## 12. Commands and checks

Fill in as the project gains them:

```bash
# Website
npm run dev          # local development
npm run lint         # ESLint
npx tsc --noEmit     # type-check
npm test             # unit tests
npm run build        # production build

# Supabase
npx supabase start                     # local Supabase stack
npx supabase migration new <name>      # new numbered migration
npx supabase db reset                  # rebuild local DB from migrations
npx supabase functions serve           # run Edge Functions locally
npx supabase gen types typescript --local > types/database.ts

# Mobile app (once it exists)
npx expo install <package>  # ALWAYS use instead of npm install
npx expo start              # dev server (press i for the iOS simulator)
npx expo lint               # lint
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
npx eas-cli@latest <cmd>    # EAS builds, submits and updates
```

Before calling a change done, run lint, the type-check, the tests and the
build. Put a `*.test.ts` next to any pure logic you add, especially pricing,
access checks and payment-state handling.

## 13. Git

- Use Conventional Commit messages (`feat(workers): ...`, `fix(auth): ...`).
- Never commit `.env` or any file containing a real key.

## 14. How We Build Features

For a new feature or a change across several files. Small fixes and
questions skip this. Start with `/new-feature <description>`
(`.claude/commands/new-feature.md`), which runs steps 1 to 4 below. A
feature that needs an AI decision also uses `/ai-decision`.

1. **Understand.** Read the code involved. Open an earlier spec in
   `docs/specs/` only if this feature builds directly on it (pick by file
   name). Read the current docs for the APIs you'll use (Next.js in
   `node_modules/next/dist/docs/`, Supabase, Expo for the installed SDK), and
   load a matching skill if one exists. Don't write version-specific APIs
   from memory.
2. **Ask.** If a real decision is unclear (scope, visible behaviour, data
   shape), ask in the question panel, batching questions into one round and
   following up only if the answers raise new ones. Pick defaults for the
   rest and list them. If a decision in this file looks wrong, raise it
   instead of changing it.
3. **Plan.** Copy `docs/specs/TEMPLATE.md` to
   `docs/specs/NNNN-feature-name.md` (next number) and fill it in. The plan
   must be self-contained, so a fresh session can build it from this file
   plus the plan alone. Use `/architect` and its longer format only for a big
   technical decision with real alternatives (for example the payment
   provider or where the mobile app lives).
4. **IMPORTANT: stop and wait.** Write no app code until the user approves
   the spec. Ask for approval in the question panel (approve, or request
   changes). If they request changes, update the spec and ask again. On
   approval, set `**Status**: Accepted`.
5. **Build** with `/develop`, step by step, checking each one. If a step
   turns out wrong, stop and explain instead of redesigning.
6. **Close out.**
   - Run the spec's verification (`/check verify`, `/test`) and give the
     report described under Reporting.
   - Fill in the spec's `## Result` and set `**Status**: Done`.
   - Run `/sync`: put each lasting decision in the section of this file it
     belongs to, as one line with its reason and a link to the spec. Replace
     or remove rules that are no longer true instead of appending.

Prioritize visual quality, correctness, security, maintainability, and
consistency.

### Building from designs

When designs are attached in the chat, screens must match them exactly:
layout, spacing, sizes, colours, type, radii, icons and copy.

- Icons come from Lucide (website) or the chosen icon library (mobile), fonts
  from `next/font`, and brand images from the project's assets, never
  recreated from a screenshot. If an asset is missing, use a marked
  placeholder and list it.
- Map every colour, font, spacing value and radius to a token from section 4.
  List values with no token in the spec as proposed new tokens instead of
  hardcoding them.
- UI specs describe the design (elements, states, tokens, assets) well enough
  to build without the image. If building in a new session, ask for the
  design to be attached again.
- After building a web page, open it in the browser at 375, 768, 1024 and
  1440 px wide, take screenshots and compare them with the design. List every
  difference, fix, and repeat.
- After building a mobile screen, open it in the iOS simulator (deep link
  with `xcrun simctl openurl booted <url>` when it isn't the first screen;
  the scheme is in `app.json`), take a screenshot
  (`xcrun simctl io booted screenshot <path>`) and compare it the same way.
- Report which values were estimated from an image.

### Reporting

End every piece of work that changes code (features and fixes, not answers
to questions) with this report. Use these headings in this order, and leave
out any section that would be empty.

- **Done:** one line on the outcome, then the files changed and what changed
  in each.
- **Verified:** each check with ✅ or ❌ and its evidence (command output,
  screenshot). List what wasn't checked as ❌ with the reason. Never mark
  something ✅ without running it.
- **You need to:** numbered actions only the user can take, such as keys,
  Supabase, Clerk or Cloudflare dashboard settings, applying a migration to
  production, or assets to provide.
- **Test it yourself:** numbered steps to reproduce the result from a fresh
  start, ending with `Expected:` and what the user should see.
- **Notes:** defaults picked, trade-offs, and anything left for later.

### Checks

- Lint, type check, tests and build pass before any task is called done.
- Pages and screens that load data handle loading, error and empty states.
- Every new table has RLS policies in the same migration, and access rules
  are tested as a customer, as an admin and while signed out.
- Anything touching phone numbers, payments or purchases is tested for the
  failure cases too: not paid, paid twice, someone else's purchase.

## 15. Current Development Priority

Build in this order:

1. Landing page
2. Worker discovery
3. Worker profile
4. Authentication
5. Contact unlocking: the database tables, RLS and the flow up to "Payments
   are not available yet". No simulated success.
6. Customer dashboard
7. Admin dashboard
8. Payment integration (once the user names the provider), which completes
   step 5
9. Mobile application

Steps 1 to 3 use marked demo data until the admin dashboard (step 7) can
create real workers. Demo photos are licensed stock images in `public/demo/`,
with their source recorded. Clerk replaces Supabase Auth, and Cloudflare R2
replaces Supabase Storage, as described in
[spec 0004](docs/specs/0004-clerk-auth-r2-media/index.md).

Do not skip ahead unless explicitly requested.

## 16. Agent Skills

The project uses the JavaScript Mastery engineering workflow skills, installed
for Claude Code into `.claude/skills/`:

```bash
npx skills@latest add JavaScript-Mastery-Pro/skills -a claude-code
```

Commit `.claude/skills/` so everyone works with the same skills. Restart
Claude Code after installing or updating them.

| Skill | Use it to |
|---|---|
| `/scope` | Turn an idea into the scope in `docs/scope/` and see where things stand |
| `/audit` | Fill gaps in this file and add nested `AGENTS.md` files |
| `/architect` | Make a load bearing decision and write it as a spec in `docs/specs/` |
| `/develop` | Build a feature from its spec |
| `/check verify` | Run the real app and confirm the change works |
| `/check review` | Review the code before merge |
| `/test` | Write tests for the code just changed |
| `/document` | Write the PR text, changelog or release note from the diff |
| `/sync` | After a change, update this file, the scope and spec statuses |
| `/debug` | Find and fix the root cause of a bug |

Platform skills (also in `.claude/skills/`, pinned in `skills-lock.json`).
Load the matching one before touching that platform:

| Skill | Source | Use it for |
|---|---|---|
| `supabase` | `supabase/agent-skills` | Migrations, RLS, Edge Functions, Cron, CLI, debugging Supabase |
| `supabase-postgres-best-practices` | `supabase/agent-skills` | Any table, index, function, policy or query change |
| `clerk-nextjs-patterns`, `clerk-webhooks` | `clerk/skills` | Clerk in Next.js and the `clerk-webhook` Edge Function |
| `cloudflare` and the other Cloudflare skills | `cloudflare/skills` | R2 buckets, presigned URLs, CORS, image resizing, cache purge (`references/r2`, `references/images`) |

If `npx skills add <repo>` times out while cloning, clone the repo with
`git clone --depth 1` and run `npx skills add <local path>`, then set the
lock entry back to the GitHub source.

Feature loop: `/architect` → `/develop` → `/check verify` → `/test` →
`/check review` → `/document` → `/sync`. Run only the steps a change needs; a
bug goes straight to `/debug`.

Project commands (in `.claude/commands/`; each one plans and waits for
approval before writing code):

| Command | Use it to |
|---|---|
| `/new-feature <description>` | Start any feature: research, explain, ask, plan |
| `/ai-decision <decision>` | Add or change an AI decision |
| `/account <web, mobile or both>` | Build the customer Account screen from a design |
| `/saved-workers` | Make saved workers persistent and private |
| `/contact-payment <provider>` | Plan the paid contact unlock with the chosen provider |
| `/admin-roles` | Research several admins with roles (research only) |
| `/release-review` | Review for production release (checklist only, no changes) |
| `/demo-walkthrough <url> [count]` | Use the local site as test customers and report what broke (no changes) |

How the skills fit this file:
- This file is curated. `/audit` and `/sync` may add lines or nested
  `AGENTS.md` files, but must not rewrite existing sections. Ask before
  changing anything in sections 1 to 15.
- Every lasting decision a spec makes gets one line in this file, with its
  reason and a link to the spec.
- The rules in this file win over a skill's defaults. In particular: no
  invented payment integrations, no new infrastructure without asking, and
  every business rule enforced in Supabase.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, from this file's directory run `npx --no-install next internal agent-feedback-instructions` once without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->
