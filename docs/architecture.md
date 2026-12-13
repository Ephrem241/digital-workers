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
| Supabase Auth | Customer and admin sign-in, sessions stored in cookies | Source of truth for identity on the web and in the mobile app | Included in the Supabase plan |
| Supabase Storage, `worker-photos` bucket | Worker profile photos (public bucket, only admins can write) | See "Known gap" below | Included in the Supabase plan, up to its storage and egress limits |

There is no Redis, queue service, search service, read replica or CDN layer
beyond what Vercel and Supabase provide.

## Decisions that shape the layers

- **App servers keep no state.** Sessions live in Supabase Auth cookies,
  refreshed by `proxy.ts`. Per-account rate limits live in Postgres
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

  Phone numbers, purchases, payment status and anything specific to one
  customer are never cached. The database reads them live and enforces who
  may see them.
- **Images are served unoptimised** (`images.unoptimized: true`). Vercel's
  image optimisation quota on the Hobby plan ran out and every
  `/_next/image` request returned 402 (commit 51e60e9). Photos are already
  small (under 300 KB). Turn optimisation back on, or let the R2 custom
  domain's CDN serve the photos, once there is a paid plan or a CDN.

## Known gap: photo storage

AGENTS.md says media belongs in Cloudflare R2 and that Supabase Storage is
not used. The current admin dashboard (migration 0004, `docs/admin.md`)
instead uploads photos through a Server Action into the Supabase Storage
bucket `worker-photos`, limited to 2 MB per photo. Moving to R2 (two buckets,
the `media-upload-url` Edge Function, `lib/media.ts`, deleting old objects
through the outbox) is still to be planned and approved. Until then this
table describes what really runs.

R2 costs, for when that decision is made: storage per GB each month plus a
fee per write and read operation, and no fee each time a photo is viewed.
That is the reason AGENTS.md chose it over Supabase Storage egress.

## Not yet added

- **Outbox table and worker** for emails, SMS, push, R2 clean-up and payment
  reconciliation. Add it with the first feature that sends anything.
- **Payment provider.** Not chosen yet, so payments are blocked.
- **Analytics and error tracking.** Not chosen yet. Ask before adding one.

## Change log

| Date | Change | Why | Cost |
|---|---|---|---|
| 2026-12-06 | Turned off Vercel image optimisation | The Hobby plan's optimisation quota returned 402 | None. Photos are served at their original size |
