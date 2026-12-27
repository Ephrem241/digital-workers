# Architecture

What each layer of Digital Workers is, why it is there, and what it costs.
AGENTS.md section 8 sets the rule: start with one app and one database, and
add a layer only when something breaks or is measured to be slow. Record
every layer you add here, with its reason and its cost.

## Version 1 (current)

| Layer | What it does | Why | Cost |
|---|---|---|---|
| Next.js 16 on Vercel | Website and admin dashboard. Server components by default, Cache Components (`cacheComponents: true`) | One app for the public site and the admin. Vercel runs it with no servers to manage | Vercel Hobby plan (free, with usage quotas) |
| Supabase Postgres | All data: categories, workers, worker contacts, payments, purchases, refunds, profiles | One database. RLS and Postgres functions hold the business rules, so the future mobile app shares them | Supabase plan (free tier during development) |
| Clerk | Customer and admin sign in and sessions; Supabase trusts its tokens (third party auth) | Prebuilt sign in, sign up and account screens, and an Expo SDK for the mobile app ([spec 0004](specs/0004-clerk-auth-r2-media/index.md)) | Clerk plan (free tier during development; check the limits before launch) |
| Cloudflare R2, public bucket | Copies of the main photo of public workers (`workers.photo_key`), the uploaded logo and tab icon, and category icons | No fee each time a photo is viewed, and it sits behind Cloudflare's CDN | 10 GB a month free, then storage per GB-month (USD 0.015, rising to 0.0185 from 2027-01-01) plus a fee per write and read operation |
| Cloudflare R2, private bucket | Original worker photos (`worker_photos.photo_key`), opened by admins through links that expire within 5 minutes | A draft or suspended worker's photo must not be public ([spec 0011](specs/0011-admin-worker-management.md)) | Shares the same free 10 GB and prices. A public worker's main photo is stored twice |
| Cloudflare Image Transformations | Resizes photos per device from the media domain (`lib/media-loader.ts`) | Small images on phones without Vercel's optimiser | 5,000 unique transformations a month free, then USD 0.50 per 1,000. Widths are fixed (96, 256, 384, 640, 828, 1200) to keep this small |
| Outbox (`private.outbox_jobs`) + `outbox-worker` Edge Function + Supabase Cron | Copies a main photo to the public bucket when a worker goes public; R2 deletes and cache purges when it is replaced, hidden or deleted; hourly checks of pending payments with the provider (`payment_check`, idle until a provider is connected) | The customer and admin never wait on Cloudflare, and a failure retries | Included in the Supabase plan (one cron run a minute, only when jobs are due) |
| Supabase Realtime (Broadcast, private channels) | Tells a signed-in admin's browser that their notifications changed. The message is empty | Admins see new notifications without reloading, and no polling ([spec 0018](specs/0018-admin-notifications-center.md)) | Included in the Supabase plan. The free plan allows 200 connections at once; one per open admin tab |

There is no Redis, queue service, search service, read replica or CDN layer
beyond what Vercel and Supabase provide.

## Decisions that shape the layers

- **App servers keep no state.** Sessions live in Clerk cookies, read by
  `clerkMiddleware` in `proxy.ts`. Per-account rate limits live in Postgres
  (`private.rate_limit_counters` and `private.consume_rate_limit`, migration
  0002), so any copy of the app can answer any request.
- **Search uses Postgres.** `pg_trgm` indexes on worker name and profession
  (migration 0002). Add an external search service only once this is measured
  to be too slow.
- **Indexes ship with their queries.** These include workers by category and
  location, `contact_purchases (customer_id, created_at desc)`, payments by
  provider reference and by status, and the public "recommended" ordering
  (migrations 0002, 0004, 0005, 0006 and 0007).
- **Public data is cached by Next.js, with tags.** Every admin write clears
  the matching tag with `updateTag` in `lib/services/admin-actions.ts`.
  Cached reads use a client with no session, so a cache can only hold what an
  anonymous visitor may see.

  | Data | May be stale for | After an admin edit |
  |---|---|---|
  | Categories (`lib/services/categories.ts`) | up to 5 min (expires after 1 day) | 0 s |
  | Public worker list, profiles and landing page data (`lib/services/workers.ts`) | up to 60 s (expires after 1 h) | 0 s |
  | Platform name, logos, support contacts, maintenance banner (`lib/services/public-settings.ts`) | up to 5 min (1 min of built-in values after a failed read) | 0 s |

  Phone numbers, purchases, payment status and anything specific to one
  customer are never cached. The database reads them live and enforces who
  may see them.
- **The audit log is a Postgres table** (`private.audit_events`, migration
  0014), written by triggers in the same transaction as the change. Cost: one
  small extra row per important change. Counts stop at 10,000 rows so the
  Audit Logs page stays quick as it grows. Admins' IP addresses are in their own
  table, `private.audit_requests`, and a daily cron job deletes them after 90 days.
- **Dashboard figures are computed live** by `admin_dashboard`, with indexes
  on `payments (succeeded_at)` and `contact_purchases (created_at)`. Summary
  tables can come later, if the page is measured to be slow.
- **Payment figures are computed live** by `admin_payment_analytics`
  (migration 0018), and search uses `pg_trgm` indexes on the references. A cron
  job queues payment checks every 5 minutes, at most 50 a run.
- **Images go through our own loader, not Vercel's optimiser.** Vercel's
  Hobby quota returned 402 (commit 51e60e9). `lib/media-loader.ts` asks
  Cloudflare to resize worker photos when `NEXT_PUBLIC_MEDIA_RESIZE=on`
  (needs the custom media domain); otherwise photos load at their original
  size. Local images pass through. Never set `images.unoptimized`, which
  would bypass the loader.

## Not yet added

- **More outbox job kinds** (emails, SMS, push).
  The outbox exists for R2 files and payment checks; add a `kind` per new job.
- **Payment provider.** Not chosen yet, so payments are blocked.
- **Analytics and error tracking.** Not chosen yet. Ask before adding one.

## Change log

| Date | Change | Why | Cost |
|---|---|---|---|
| 2026-12-06 | Turned off Vercel image optimisation | The Hobby plan's optimisation quota returned 402 | None. Photos are served at their original size |
| 2026-12-15 | Clerk replaces Supabase Auth; Cloudflare R2 and image resizing replace Supabase Storage; outbox and cron added | Spec 0004 | See the table above |
| 2026-12-17 | Audit log table (`private.audit_events`) and live dashboard figures in Postgres; charts are our own SVG | [Spec 0010](specs/0010-admin-dashboard-from-design.md) | None. No new service or package |
| 2026-12-19 | Private R2 bucket for original photos, `media-view-url` function, and a publish job in the outbox | [Spec 0011](specs/0011-admin-worker-management.md) | See the table above. No new package |
| 2026-12-25 | Daily profile view counts and report figures in Postgres; PDF and Excel files built on the server with `pdfkit` and `write-excel-file` | [Spec 0015](specs/0015-admin-reports-analytics.md) | None. No new service, two packages. One small write per profile opened |
| 2026-12-25 | Platform settings in Postgres, brand images in the public bucket, and the `settings-status` Edge Function | [Spec 0016](specs/0016-admin-settings.md) | None. No new service, secret or package |
| 2026-12-26 | Append-only audit log with refused actions, admin sign-ins and signed IP addresses | [Spec 0017](specs/0017-admin-audit-logs.md) | None. No new service or package, one secret. One extra request when an admin action is refused |
| 2026-12-27 | Admin notifications in Postgres, made from the audit log, with Supabase Realtime for live updates | [Spec 0018](specs/0018-admin-notifications-center.md) | One Realtime connection per open admin tab. No new package. One small row per admin and event, deleted after 90 days |
| 2026-12-27 | Support tickets in Postgres, files in the private R2 bucket, the `support-files` Edge Function, and Realtime for customers on the Support pages | [Spec 0019](specs/0019-admin-support-center.md) | No new service or package. One Realtime connection per open Support tab, a few MB of files per ticket, deleted 12 months after closing |
| 2026-12-27 | Vercel functions run in Dublin (`dub1`, in `vercel.json`) instead of Washington (`iad1`) | The database is in Ireland (`eu-west-1`), so each query crossed the Atlantic | None. Change it if the database ever moves region |
