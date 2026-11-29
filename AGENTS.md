# Digital Workers — Project Instructions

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
- Supabase
- PostgreSQL
- Supabase Auth
- Supabase Storage

### Mobile Application
- React Native
- Expo

Use the existing project dependencies and conventions whenever possible. Do
not introduce unnecessary dependencies.

### Payments
The payment provider has not been chosen yet. Do not invent one, and do not
write integration code for a provider until the user names it (for example
Chapa or Telebirr). Until then, the unlock flow stops at "Payments are not
available yet" (see section 7).

## 4. Design System

Follow the approved Digital Workers visual design system.

### Brand Colors

| Token | Value |
|---|---|
| Primary Navy | #0B2345 |
| Primary Green | #07864B |
| Accent Green | #10B981 |
| Background | #F8FAFC |
| Surface | #FFFFFF |
| Text | #1F2937 |
| Muted Text | #64748B |
| Border | #E2E8F0 |
| Success | #16A34A |
| Warning | #F59E0B |
| Error | #DC2626 |

- Define these once as CSS variables in `app/globals.css` and expose them as
  Tailwind colours (`navy`, `green`, `accent`, `surface`, `muted`, `border`,
  `success`, `warning`, `error`). Components use those names only, never raw
  hex values or Tailwind palette colours.
- Check contrast (WCAG AA: 4.5:1 for normal text, 3:1 for large text and
  icons). Measured for this palette:
  - Pass: white on Primary Navy (15.7:1), on Primary Green (4.65:1), on Error
    (4.8:1); Text and Muted Text on Background and Surface.
  - **Fail:** white on Accent Green (2.5:1), on Warning (2.2:1), on Success
    (3.3:1). Put navy text on those colours instead, or use them only for
    icons, borders and large text.
  - **Borderline:** Primary Green as small text on Background #F8FAFC is
    4.44:1, just under. Use it as small text only on white, or make the link
    text bold and at least 18.7px.

### Typography
- Primary font: Manrope, self-hosted with `next/font` (no Google Fonts `<link>`).
- Headings: Bold or Semibold
- Body text: Regular
- Buttons: Semibold

### Typography Scale

| Style | Desktop | Mobile |
|---|---:|---:|
| H1 | 56px | 36px |
| H2 | 40px | 30px |
| H3 | 28px | 24px |
| H4 | 20px | 18px |
| Body | 16px | 16px |
| Small | 14px | 14px |
| Caption | 12px | 12px |

### UI Rules
- Card radius: 16px
- Button radius: 12px
- Input radius: 12px
- Standard button height: 44–48px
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
and the database (RLS, with an `is_admin()` check). A hidden button in the UI
is not protection.

### Customer
Customers can:
- Browse workers
- Search and filter workers
- Create an account
- Purchase individual contacts
- View unlocked contacts
- Review purchase history
- Manage their account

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
yet" state, not a simulated success.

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
  supabase/        # client.ts (browser), server.ts (server), public.ts (no session)
  utils.ts
  constants.ts

types/
  index.ts

supabase/
  migrations/      # numbered SQL migrations; never edit one that has shipped

docs/
  architecture.md  # what each scaling layer costs, and why it was added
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
- Never use the Supabase service-role key in the app. Never give a server
  secret a `NEXT_PUBLIC_` prefix.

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
- Sessions are Supabase Auth cookies. Rate limits and counters live in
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

### Caching: decide what may be stale
- Public data that is the same for everyone and read far more than written
  may be cached across requests, with a tag that every admin write clears:
  categories, the public worker list and profiles (without phone numbers),
  and landing page counts. Read it with a session-less client
  (`lib/supabase/public.ts`), so the cache can only hold what an anonymous
  visitor may see. Write down how stale each item may be (for example "worker
  list: up to 60 s, 0 s after an admin edit").
- Never cache phone numbers, purchase status, payment status, prices being
  charged, or anything per customer. Those are always read live and checked by
  the database.

### Slow work goes to a queue
- The customer waits only for what they need now. Receipts, emails, SMS,
  admin alerts and provider reconciliation go into an outbox table, and a
  worker (a cron-pinged route or Edge Function) sends them.
- Every job has retries with a limit, an idempotency key, and a "failed" state
  that an admin can see. A third-party outage must never undo or block a
  payment that already succeeded.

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

Use realistic sample content for UI development. Keep demo data in one place
(for example `lib/demo-data.ts`), mark every record as demo, never include
phone numbers in it, and replace it with real data when the backend is
connected. Demo data must never ship to production pages.

## 12. Commands and checks

Fill in as the project gains them:

```bash
npm run dev          # local development
npm run lint         # ESLint
npx tsc --noEmit     # type-check
npm test             # unit tests
npm run build        # production build
```

Before calling a change done, run lint, the type-check, the tests and the
build. Put a `*.test.ts` next to any pure logic you add, especially pricing,
access checks and payment-state handling.

## 13. Git

- Use Conventional Commit messages (`feat(workers): ...`, `fix(auth): ...`).
- Never commit `.env` or any file containing a real key.

## 14. Implementation Workflow

For each task:

1. Understand the requested feature.
2. Inspect the existing implementation.
3. Follow the design system.
4. Implement the smallest complete solution.
5. Check responsive layouts.
6. Check accessibility.
7. Run lint, type checks, tests and the build.
8. Report what was implemented and any remaining limitations.

Prioritize visual quality, correctness, security, maintainability, and
consistency.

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
create real workers.

Do not skip ahead unless explicitly requested.