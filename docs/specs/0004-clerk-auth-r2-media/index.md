# 0004 · Clerk for sign in, Cloudflare R2 for media

**Date**: 2026-12-15 (media part revised the same day: Cloudinary replaced by Cloudflare R2 and Cloudflare image resizing)
**Status**: Accepted

## Summary

Customers and admins will sign in with Clerk (a hosted sign in service) instead of
Supabase Auth. Supabase stays the database, and its access rules (RLS, row level
security) still decide who may see phone numbers, purchases and payments. They now
read the Clerk user id from the sign in token. Worker photos move from Supabase
Storage to Cloudflare R2 (file storage). Cloudflare delivers them from our own
media domain and resizes them for each device. An outbox job deletes old photos
and clears them from Cloudflare's cache. The database is rebuilt from migrations
with test data only, so no real accounts need moving.

## Requirements

**User stories**:
- As a customer, I want to sign up and sign in with email and password so that I can unlock contacts and see what I bought.
- As a customer, I want to change my password, email and sessions in one safe place so that my account stays secure.
- As an admin, I want to upload a worker photo that shows fast and small everywhere so that profiles look professional.
- As an admin, I want hidden or replaced photos to stop being served so that we respect workers' consent.
- As the future mobile app, I want the same sign in and the same database rules so that nothing is copied.

**Acceptance criteria**:
- **AC-1**: `/signup` shows Clerk's sign up (email and password, name fields on), themed with our tokens. Clerk verifies the email. After sign up the customer is signed in and lands on the `next` path they came from (for example a worker page), else `/account`.
- **AC-2**: `/login` shows Clerk's sign in, themed. A signed out visitor opening `/account/*` or `/admin/*` is sent to `/login?next=<path>`. A signed in visitor opening `/login` or `/signup` is sent to a safe `next` or `/account`. `next` accepts only same site paths (existing `safeNextPath`).
- **AC-3**: Password reset works from Clerk's "Forgot password" on `/login`. Old links to `/forgot-password` and `/auth/confirm` redirect to `/login` (keeping a safe `next`).
- **AC-4**: The first time a signed in user reaches the app, a `profiles` row exists for their Clerk id with `role = 'customer'`, even if Clerk's webhook has not arrived. The role is never taken from Clerk data or the browser.
- **AC-5**: The `clerk-webhook` Edge Function accepts only correctly signed Clerk (Svix) requests; a bad or missing signature returns 400 and writes nothing. `user.created` and `user.updated` set `email` (and `full_name` only while it is empty). Duplicate and out of order events never move a profile backwards. `user.deleted` soft deletes the profile (sets `deleted_at`, clears name and email, keeps purchases and payments for accounting), and a later event for that id does not bring it back.
- **AC-6**: Every existing access rule gives the same outcome keyed by the Clerk id: signed out reads no profile, purchase, payment or contact; a customer reads only their own; an admin reads all. A phone number is returned only for a paid, not revoked purchase of that customer (or to an admin).
- **AC-7**: Admin means `profiles.role = 'admin'`, set only by SQL (`docs/auth.md`). `/admin/*` checks it on the server (`requireAdmin`), and every admin function checks `is_admin()` in the database. A customer's token calling an admin function gets an error.
- **AC-8**: `/account` shows the name, email and purchases. `/account/profile` edits the display name (writes `profiles.full_name` only). `/account/security` shows Clerk's user profile (password, email, sessions), themed. `/account/password` redirects to `/account/security`. The header has a working Sign out.
- **AC-9**: On an admin worker page, choosing a photo resizes it in the browser to WebP, longest side at most 1200 px (this drops EXIF and GPS data). The browser asks `media-upload-url` (admin only) for an upload URL, uploads straight to the public R2 bucket at `workers/<worker id>/<random id>.webp` with a presigned PUT that expires in 5 minutes, then saves that object key. Public pages show it through `next/image` with a loader that asks Cloudflare to resize it (`/cdn-cgi/image/width=<w>,quality=<q>,format=auto,fit=scale-down,onerror=redirect/<key>` on the media domain).
- **AC-10**: Replacing or removing a photo, hiding a worker (`is_listed` becomes false) or deleting a worker writes a delete job for the old photo in the same database transaction; hiding also clears the photo. The outbox worker deletes the object from R2, then purges its original URL and every resized URL the loader can produce from Cloudflare's cache. A failed job retries with growing waits, up to 8 tries, then shows as failed on the admin dashboard.
- **AC-11**: Disabling a customer works as today: they cannot start an unlock and can still read contacts they bought.
- **AC-12**: With no Clerk keys the site builds and runs on demo data; `/login`, `/signup` and Unlock show "Accounts aren't available yet" with no error. With no `NEXT_PUBLIC_MEDIA_BASE_URL`, worker photos fall back to the placeholder; with `NEXT_PUBLIC_MEDIA_RESIZE` not `on` (for example while using a temporary `r2.dev` URL), photos load unresized from the base URL.
- **AC-13**: No secret is behind `NEXT_PUBLIC_`. The R2 access keys, the Cloudflare cache purge token, the Clerk webhook secret and the outbox secret live only in Edge Function secrets; `CLERK_SECRET_KEY` is a server only Vercel variable. No AWS SDK is installed; R2 requests are signed with `aws4fetch` inside Edge Functions.
- **AC-14**: The app no longer uses Supabase Auth or Supabase Storage: no `supabase.auth.*` or `supabase.storage.*` calls, the `auth.users` trigger and `worker-photos` policies are gone, and `@supabase/ssr` is removed.
- **AC-15**: The rule for private documents (ID scans, consent records) is recorded (see Feature design) and nothing public can reach them. Building their upload is out of scope.

**Out of scope**: Google, phone or passwordless sign in; organisations; the private document upload UI; the mobile app itself; payments.

## Decision

**Chosen option**: Clerk through Supabase's native third party auth, plus R2 presigned direct uploads, Cloudflare image resizing through a `next/image` loader, and a database outbox for deletes and cache purges.

Clerk owns sign in and sessions; Supabase checks Clerk's tokens and keeps every business rule in Postgres keyed by `auth.jwt()->>'sub'`; R2 stores worker photos and Cloudflare serves and resizes them from our media domain, with every secret only in Edge Functions.

**Implementation skills** (installed in `.claude/skills/`): `supabase` and `supabase-postgres-best-practices` (migrations, RLS, Edge Functions, Cron), `clerk-nextjs-patterns` and `clerk-webhooks` (Clerk), `cloudflare` (its `references/r2` and `references/images` pages: presigned URLs, CORS, custom domains, transformations), `digital-workers-ui` (theming Clerk with our tokens).

**Decided by the architect (with runner up)**:
- Webhook names: the webhook sets `full_name` only while it is empty, so our name editor stays the source of truth. Runner up: always copy Clerk's name (would undo edits made on `/account/profile`).
- Outbox trigger: Supabase Cron (`pg_cron` plus `pg_net`, both built into Supabase) calls `outbox-worker` every minute. Runner up: a Vercel cron route (adds a second scheduler and puts the job secret on Vercel).
- Delete jobs come from a database trigger on `workers`, not from app code, so every path (RPC, SQL, future mobile admin) enqueues them. Runner up: enqueue inside each admin RPC (easy to miss one).
- Webhook signature check: the `svix` package through an `npm:` import in Deno on the raw body. Runner up: Clerk's `verifyWebhook` helper (Deno support not confirmed).
- Upload limits: type (JPEG, PNG or WebP) and size (at most 5 MB) checked when signing, from `AGENTS.md`. `Content-Type` and the exact `Content-Length` are signed into the presigned PUT (`aws4fetch` with `allHeaders: true`), so a different type fails with 403. R2's docs confirm this for `Content-Type`; that a signed `Content-Length` blocks a bigger file is not confirmed and is checked in the build. If it is not enforced, that is acceptable because only admins get upload URLs. Runner up: R2 temporary credentials (several operations, more than an upload needs).
- R2 signing: `aws4fetch` imported in Deno as `npm:aws4fetch@<exact version>` (no `package.json` change). Runner up: the AWS SDK v3 (much bigger, and `AGENTS.md` rules it out).
- Images: one global `loaderFile` (`lib/media-loader.ts`) builds Cloudflare `/cdn-cgi/image/...` URLs on the media domain; paths starting with `/` (demo and local images) pass through unchanged. Widths are cut to a short fixed list (`deviceSizes` `[640, 828, 1200]`, `imageSizes` `[96, 256, 384]`), so each photo has at most 6 resized versions. That keeps the free allowance of 5,000 unique resizes a month enough for about 800 photos, and lets the outbox purge every version by exact URL. `onerror=redirect` serves the original if resizing fails or the free allowance runs out. Runner up: the Workers Images binding (needs a Worker we don't have).
- Cache purge: purge by exact URL through the Cloudflare API with a token that only has Zone Cache Purge. Every object key is new, so a purge is only needed when a photo must stop being served.
- Server Supabase client: plain `@supabase/supabase-js` `createClient` with the `accessToken` option returning Clerk's token per request; `@supabase/ssr` is removed (Supabase no longer owns cookies).

## Feature design

### Data model sketch

Migration `0009_clerk_identity.sql`:
- Wipe test identity data first: `truncate` `contact_purchases`, `refunds`, `payments`, `private.rate_limit_counters`, `profiles` (cascade), then `delete from auth.users`. Categories, workers and `worker_contacts` stay.
- `public.current_user_id() returns text`: `nullif(auth.jwt() ->> 'sub', '')`, stable, empty `search_path`. It replaces every `auth.uid()`.
- `profiles`
  - `id text primary key`, check `id ~ '^user_[A-Za-z0-9]+$'`; no link to `auth.users`
  - `email text null`, check length at most 320, stored lowercased
  - `clerk_updated_at bigint null` (Clerk's `updated_at`, milliseconds; orders webhook events; null counts as oldest)
  - `deleted_at timestamptz null`: set when the user is deleted in Clerk (a soft delete: the row stays so purchases and payments keep their customer for accounting)
  - existing: `full_name`, `role`, `created_at`, `updated_at`, `disabled_*`
  - `disabled_by text null` references `profiles(id)` on delete set null
  - index on `lower(email)` for the admin customer search
- Column grants to `authenticated` recreated: select (`id`, `full_name`, `email`, `role`, `created_at`, `updated_at`, `disabled_at`, `deleted_at`), update (`full_name`) only.
- Columns changed from `uuid` to `text` (links to `profiles` kept): `payments.customer_id`, `contact_purchases.customer_id`, `contact_purchases.revoked_by`, `refunds.recorded_by`, `profiles.disabled_by`. `private.rate_limit_counters.user_id` becomes `text references profiles(id) on delete cascade` (no link to `auth.users`).
- Dropped: trigger `on_auth_user_created`, function `handle_new_user`.
- Recreated with `current_user_id()` and `text` ids, same behaviour: `is_admin`, `consume_rate_limit` (calls `ensure_profile` first), `start_contact_unlock`, `get_worker_contact`, `has_contact_access`, `list_my_contacts`, `list_my_purchases`, `admin_list_customers`, `admin_get_customer`, `admin_list_customer_payments` (`p_customer_id text`), `admin_set_customer_disabled` (`p_id text`), `admin_list_payments`, `admin_get_payment`, `admin_record_refund` (writes `revoked_by` and `recorded_by` as text), and the four policies on `profiles`, `payments`, `contact_purchases`. Admin functions read email from `profiles.email`, never `auth.users`. A deleted profile (`deleted_at` set) gets no access: `is_admin()` and every customer read add `deleted_at is null`; admin lists show it as "Deleted account".
- New `public.ensure_profile() returns void`: security definer, empty `search_path`; if `current_user_id()` is null raise `42501`; otherwise `insert into profiles (id) values (current_user_id()) on conflict do nothing` (a soft deleted row is left untouched). Granted to `authenticated` only. `start_contact_unlock` and `consume_rate_limit` call it first.
- New `public.sync_clerk_user(p_event text, p_id text, p_email text, p_full_name text, p_updated_at bigint) returns void`: security definer, empty `search_path`, execute revoked from `public`, `anon`, `authenticated` and granted to `service_role` only. Rules in Invariants.

Migration `0010_r2_media_outbox.sql`:
- `workers.photo_path` renamed to `photo_key`, values cleared (test photos), check `photo_key ~ '^workers/[0-9a-f-]{36}/[0-9a-f]{32}\.(webp|jpg|png)$'`, plus check `is_listed or photo_key is null` (a hidden worker never has a photo).
- Every object that names `photo_path` is recreated with `photo_key`: the column grant list from 0002, `admin_list_workers`, `admin_get_worker`, `admin_delete_worker`, `admin_set_worker_photo`, `search_public_workers` (latest from 0008) and any other public worker read from 0005. `admin_delete_worker` and `admin_set_worker_photo` now return `void` (the trigger owns cleanup).
- `admin_set_worker_photo(p_id uuid, p_key text)` checks the key starts with `workers/<p_id>/` (else `DW006`) and that the worker is listed (else `DW007`, "List the worker before adding a photo").
- `supabase/seed.sql`: seed workers get `photo_key = null` (placeholder image); update `supabase/seed/README.md` and remove the seed photo files.
- Drop the four `worker-photos` storage policies; the bucket itself is emptied and deleted in the dashboard (manual step).
- `private.outbox_jobs`
  - `id bigint generated always as identity primary key`
  - `kind text not null` check in (`'r2_delete_public'`) (the list grows later, for example with emails)
  - `payload jsonb not null` (`{"key": "..."}`)
  - `idempotency_key text not null unique` (`r2_delete_public:<key>`)
  - `status text not null default 'pending'` check in (`pending`, `running`, `done`, `failed`)
  - `attempts int not null default 0`, `max_attempts int not null default 8`
  - `next_attempt_at timestamptz not null default now()`, `last_error text null` (at most 500 chars)
  - `created_at`, `updated_at`
  - index `(status, next_attempt_at)`; no grants to `anon` or `authenticated`
- Two trigger functions, both `security definer` with empty `search_path` (admins have no grant on the outbox), sharing `private.enqueue_r2_delete(p_key text)` (insert with `on conflict (idempotency_key) do nothing`):
  - `workers_photo_before_update` (before update): if `new.is_listed` is false, enqueue `old.photo_key` and `new.photo_key` when present and set `new.photo_key = null`; otherwise, if `photo_key` changed from a value, enqueue the old value. One update that both replaces the photo and hides the worker therefore deletes both.
  - `workers_photo_after_delete` (after delete): enqueue `old.photo_key` when present.
- `public.claim_outbox_jobs(p_limit int)` and `public.finish_outbox_job(p_id bigint, p_ok boolean, p_error text)`: in `public` so the Edge Function can call them over the API; execute revoked from `public`, `anon`, `authenticated`, granted to `service_role` only. Claim uses `for update skip locked`, sets `running` and `attempts = attempts + 1` (so `attempts` counts tries started). A job left `running` over 10 minutes is claimable again and its claim also counts as an attempt, so a crash loop still ends in `failed`. Finish on error: `failed` when `attempts >= max_attempts`, else `pending` with `next_attempt_at = now() + 2^attempts minutes`.
- `public.admin_list_failed_jobs()`: admin only, newest first, at most 50.
- Supabase Cron job `outbox-worker-every-minute`: `pg_net` POST to the URL in Vault secret `outbox_worker_url` with header `x-outbox-secret` from Vault secret `outbox_worker_secret`. The migration reads both from Vault (never hard codes the project URL); setting them is a manual step per environment.

### State transitions

Outbox job: `pending` to `running` (claim adds 1 to `attempts`) to `done`; on error `running` to `pending` with `next_attempt_at = now() + 2^attempts minutes`; once `attempts` reaches `max_attempts` it becomes `failed` (shown to admins; an admin may retry later by SQL).

Profile: `active` to `deleted` (Clerk `user.deleted` sets `deleted_at`, clears `full_name` and `email`). No way back: a later event for that id changes nothing.

### API surface

| Surface | Method | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| `/login/[[...rest]]`, `/signup/[[...rest]]` | page | `next` (query) | Clerk sign in / sign up | public | none (Clerk shows errors) |
| `/forgot-password`, `/auth/confirm`, `/account/password` | redirect | `next` | 307 to `/login` or `/account/security` | public | none |
| `/account/security/[[...rest]]` | page | none | Clerk `<UserProfile>` | signed in | redirect to `/login` |
| `updateFullName` (Server Action, existing) | POST | `fullName` | success state | signed in | field errors |
| `saveWorkerPhoto` (Server Action, replaces `uploadWorkerPhoto`) | POST | `workerId` uuid, `key` | success state | admin | `DW006`, `DW007`, not found |
| `removeWorkerPhoto` (existing) | POST | `workerId` | success state | admin | not found |
| `rpc ensure_profile` | POST | none | void | Clerk token | `42501` signed out |
| Edge `clerk-webhook` | POST | raw body bytes, `svix-id`, `svix-timestamp`, `svix-signature` | 200 `{ok:true}` | Svix signature checked on the raw body with the library's default timestamp tolerance (5 minutes, blocks replays); `verify_jwt = false` | 400 bad or stale signature, 200 for ignored event types, 500 DB error (Clerk retries) |
| Edge `media-upload-url` | POST, OPTIONS | `Authorization: Bearer <Clerk token>` (browser: `useAuth().getToken()`), JSON `workerId` uuid, `contentType` (`image/webp`, `image/jpeg` or `image/png`), `size` (bytes) | `uploadUrl`, `key`, `headers` (`Content-Type`, `Cache-Control`: the exact values the browser must send), `expiresIn` (300) | `verify_jwt = false` (Supabase's own check would reject Clerk tokens); the function builds a Supabase client with the caller's token and `is_admin()` is the only gate. CORS: allow the site origin(s), `authorization, content-type, apikey` headers, answer OPTIONS with 204 | 401 no token, 403 not admin, 404 no worker, 409 worker hidden, 422 type or size, 500 R2 secrets missing |
| Edge `outbox-worker` | POST | header `x-outbox-secret` | `{claimed, done, retried, failed}` | shared secret; `verify_jwt = false` | 401 bad secret |
| R2 upload (browser) | PUT to `uploadUrl` (S3 API host `<account>.r2.cloudflarestorage.com`; presigned URLs do not work on custom domains) | file body, plus exactly the returned `headers` | 200 | presigned signature (SigV4 by `aws4fetch`, `X-Amz-Expires=300`, `Content-Type`, `Content-Length` and `Cache-Control` signed) | 403 `SignatureDoesNotMatch` (changed type, size or header), 403 expired |
| `lib/media-loader.ts` | function | `src` (object key or `/` path), `width`, `quality` | URL | none | none |
| `lib/media.ts` (existing rule in `AGENTS.md`) | function | object key | full public URL (no resizing), used where `next/image` is not | none | none |

### Value sourcing

| Action | Value produced / displayed | Source |
|---|---|---|
| any database call | current user id | `auth.jwt()->>'sub'` from the Clerk token Supabase verified |
| server Supabase client | the token | `(await auth()).getToken()` from `@clerk/nextjs/server`, per request |
| `ensure_profile` | role | column default `'customer'`; never an input |
| `/account` | display name | `profiles.full_name`; first value from Clerk `first_name` + `last_name` via webhook, later edits from `updateFullName` |
| `/account` | email | `profiles.email` (webhook); if still null, `currentUser()` primary email on that page only |
| `/account` | member since | `profiles.created_at` |
| admin customer list | email | `profiles.email` |
| `sync_clerk_user` | email | Clerk event: the entry in `email_addresses` whose id is `primary_email_address_id` and whose `verification.status` is `verified`; trimmed, lowercased, cut to 320; null when there is none |
| `sync_clerk_user` | name | `first_name` and `last_name` trimmed, joined with one space, cut to 80 characters (fits the `full_name` check); empty string when both are missing |
| `sync_clerk_user` | ordering | Clerk event `data.updated_at`; `user.deleted` has none and always applies |
| `sync_clerk_user` | profile for an unknown id | `created` or `updated` for an id with no row inserts it (role `customer`); this covers `updated` arriving before `created` |
| `media-upload-url` | `key` | `workers/<workerId>/` + `crypto.randomUUID()` without dashes + `.webp` / `.jpg` / `.png` from `contentType`, made by the function (the client never picks bucket or key) |
| `media-upload-url` | bucket | `R2_PUBLIC_BUCKET` secret |
| `media-upload-url` | `Cache-Control` | `public, max-age=31536000, immutable` (safe because a key is never reused) |
| `saveWorkerPhoto` | stored key | the `key` returned by `media-upload-url`, checked by `admin_set_worker_photo` |
| public worker card | image URL | resize on (`NEXT_PUBLIC_MEDIA_RESIZE=on`): `<NEXT_PUBLIC_MEDIA_BASE_URL>/cdn-cgi/image/width=<w>,quality=<q or 75>,format=auto,fit=scale-down,onerror=redirect/<key>`; resize off: `<NEXT_PUBLIC_MEDIA_BASE_URL>/<key>`; `width` from `next/image`, one of the fixed widths |
| outbox job | key to delete | old `workers.photo_key` in the trigger |
| `outbox-worker` | URLs to purge | `<MEDIA_BASE_URL>/<key>` plus the resized URL for each of the 6 fixed widths at quality 75 (the only quality the site asks for), at most 30 URLs per purge call |
| `outbox-worker` | retry wait | `2^attempts` minutes, from `attempts` |
| "Accounts aren't available yet" | configured or not | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` both set |

### Key invariants

- The role is changed only by SQL; nothing derived from Clerk or the browser sets it.
- `sync_clerk_user`: `deleted` sets `deleted_at` (if not already set), clears `full_name` and `email`, and keeps the row; `created` or `updated` for a soft deleted id does nothing; for a `p_updated_at` newer than the stored one (null stored counts as oldest) it updates `email` (and `full_name` only if empty) and `clerk_updated_at`; an older or equal one is ignored. Purchases and payments of a deleted user stay.
- A user id is a Clerk id string everywhere; no `uuid` user columns remain.
- Each photo is stored once at a fresh object key and never overwritten.
- A hidden or deleted worker never keeps a `photo_key`, and its old photo always has a delete job.
- A delete job is done only when the R2 delete succeeded (404 "not found" counts as success) and the cache purge succeeded; if either fails, the whole job retries (both steps are safe to repeat).

### Security model

- Signed out (`anon`): public workers and categories only, as today.
- Customer: own profile (no admin note), own purchases, payments and bought contacts; may edit only `full_name`.
- Admin: everything, through `is_admin()` in every admin function and policy, and `requireAdmin` on `/admin/*` pages.
- Edge Functions: `clerk-webhook` trusts only a valid Svix signature; `media-upload-url` builds a Supabase client from the caller's Clerk token and calls `is_admin()`; `outbox-worker` requires the shared secret. The two service role functions (`sync_clerk_user`, outbox functions) are not callable by `anon` or `authenticated`.
- R2 API token: one token with Object Read & Write limited to the two buckets (not account wide). The cache purge token has only Zone > Cache Purge on the media zone.
- Public bucket CORS: allow `PUT` from the site origin(s) with the `Content-Type` and `Cache-Control` headers; `GET` needs no CORS rule because images load through `<img>`.
- Public bucket access only through the custom domain `media.<domain>`; the `r2.dev` URL stays off in production (rate limited, no cache, no resizing).
- Private documents (rule only, build later): a separate private bucket (`R2_PRIVATE_BUCKET`, no public access, no custom domain), keys `workers/<worker id>/<uuid>.<ext>`; only a `media-private-url` Edge Function returns a presigned GET, after `is_admin()`, with `X-Amz-Expires` at most 300; links are never cached or stored.
- Personal data: Clerk now holds customer emails and passwords, and Cloudflare stores worker photos (both data processors to list in the privacy page draft).

### Configuration required

Vercel (Next.js):
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`: Clerk public key
- `CLERK_SECRET_KEY`: server only, needed by `clerkMiddleware`
- `NEXT_PUBLIC_CLERK_SIGN_IN_URL=/login`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL=/signup`: confirm the exact names in the Clerk docs when building
- `NEXT_PUBLIC_MEDIA_BASE_URL`: public media origin, for example `https://media.<domain>` (no trailing slash)
- `NEXT_PUBLIC_MEDIA_RESIZE`: `on` once Cloudflare image transformations are on for the media zone; anything else serves photos unresized
- Removed: `NEXT_PUBLIC_SITE_URL` (only read by `auth-actions.ts`, which is deleted)

Supabase Vault (per environment, manual): `outbox_worker_url`, `outbox_worker_secret`.

Supabase Edge Function secrets:
- `CLERK_WEBHOOK_SIGNING_SECRET`
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_BUCKET`, `R2_PRIVATE_BUCKET`
- `MEDIA_BASE_URL` (the same value as `NEXT_PUBLIC_MEDIA_BASE_URL`; Edge Functions cannot read Vercel variables), `CLOUDFLARE_ZONE_ID`, `CLOUDFLARE_CACHE_PURGE_TOKEN`
- `SITE_ORIGINS` (comma separated, for CORS on `media-upload-url`)
- `OUTBOX_WORKER_SECRET` (also stored in Supabase Vault for the cron job)

Dashboards (manual):
- Clerk: "Connect with Supabase" on; webhook endpoint `https://<project>.supabase.co/functions/v1/clerk-webhook` for `user.created`, `user.updated`, `user.deleted`; sign up with name fields on and email verification required.
- Supabase: Authentication third party provider Clerk added; email templates no longer used.
- Cloudflare: the site's domain on Cloudflare DNS; two R2 buckets (public, private); custom domain `media.<domain>` on the public bucket; CORS rule on the public bucket; Images > Transformations enabled for the zone; R2 API token (Object Read & Write, the two buckets only); API token with Zone > Cache Purge for the zone.

### Critical test scenarios

- Happy path: sign up, verify email, land on the worker page, start an unlock and see "Payments are not available yet", verifies **AC-1**, **AC-4**
- Webhook late: sign up with the webhook endpoint off; `/account` loads and Unlock works; turn it on, replay, email appears, verifies **AC-4**, **AC-5**
- Webhook ordering: send `updated` (newer), then an older `updated`, then a duplicate; the profile keeps the newest values; send `deleted` then `created`; no profile exists, verifies **AC-5**
- Bad signature: tampered body returns 400 and no row changes, verifies **AC-5**
- Access as signed out, customer A, customer B and admin: each reads only what AC-6 allows; B cannot read A's contact even by worker id, verifies **AC-6**, **AC-7**
- A token without `role: authenticated` (or from another issuer) is treated as signed out and reads nothing private, verifies **AC-6**
- Delete a customer in Clerk: profile kept with `deleted_at`, purchases and payments kept, that user's old token gets no private data, verifies **AC-5**
- Hide a worker and replace their photo in one update: two destroy jobs; setting a photo on a hidden worker returns `DW007`, verifies **AC-10**
- Customer token calls `admin_list_customers` and `media-upload-url`: error and 403, verifies **AC-7**, **AC-9**
- Upload URL misuse: a PUT with a different `Content-Type`, after 5 minutes, or to another key fails with 403; a PUT of a bigger file than the signed `size` is tried and the result recorded (see Decision), verifies **AC-9**
- Resized photo: the worker card's image request returns `content-type: image/avif` or `image/webp` and a width from the fixed list; with `NEXT_PUBLIC_MEDIA_RESIZE` off it loads the original, verifies **AC-9**, **AC-12**
- Photo replace, hide, delete: each creates exactly one job; worker run deletes the R2 object and purges its URLs; the old original and resized URLs return 404 afterwards (checked with `cf-cache-status`), verifies **AC-10**
- R2 or purge down (wrong secret): job retries, then `failed` after 8 tries and shows on the dashboard, verifies **AC-10**
- No Clerk keys: `npm run build` passes, demo pages render, verifies **AC-12**
- Secret scan: build output and `.env.example` contain no secret values under `NEXT_PUBLIC_`, verifies **AC-13**

## Build plan

Ordered as end to end slices (no build approach is recorded, so this follows the default: thin working thread first, then thicken).

1. Add `@clerk/nextjs` (exact version), set up a Clerk dev instance, a dev R2 bucket pair and env vars, update `.env.example`, satisfies **AC-13**
2. Write `0009_clerk_identity.sql` (text ids, `current_user_id`, rewritten functions and policies, `ensure_profile`, `sync_clerk_user`, soft delete), run `npx supabase db reset`, regenerate `types/database.ts`, satisfies **AC-4**, **AC-6**, **AC-7**, **AC-11**, **AC-14**
3. Replace `lib/supabase/server.ts` with a token based client, rewrite `lib/services/auth.ts` (`getCurrentUser` calls `ensure_profile`), put `clerkMiddleware` with the existing redirect rules in `proxy.ts`, add `ClerkProvider` with token based `appearance` in `app/layout.tsx`, all skipped cleanly without keys. Cache Components rules (check Clerk's `cacheComponents` guidance in the installed skill or docs first): `ClerkProvider` placed so the static App Shell stays static (inside `<Suspense>` if it reads request data); every `auth()` / `currentUser()` read, including the header's signed in check, inside `<Suspense>`; the token based client is never used inside `"use cache"` (public reads keep `lib/supabase/public.ts`). Satisfies **AC-2**, **AC-4**, **AC-12**
4. Auth pages: `<SignIn>` and `<SignUp>` catch all routes (`app/login/[[...rest]]`, `app/signup/[[...rest]]`; `searchParams` read inside `<Suspense>`), with `forceRedirectUrl = safeNextPath(next)` so only same site paths are used (Clerk's own `redirect_url` is ignored); redirects for `/forgot-password`, `/auth/confirm`, `/account/password`; `/account/security/[[...rest]]` with `<UserProfile>`; header Sign out. `isGuestOnlyPath` keeps matching only exactly `/login` and `/signup`, so Clerk's sub steps (for example `/signup/verify-email-address`) are never redirected mid flow. Delete `auth-actions.ts` and `app/auth/confirm/route.ts`, satisfies **AC-1**, **AC-2**, **AC-3**, **AC-8**
5. Edge Function `clerk-webhook`, satisfies **AC-4**, **AC-5**
6. SQL access tests for signed out, two customers and an admin (contacts, purchases, payments, admin functions, disabled account), satisfies **AC-6**, **AC-7**, **AC-11**
7. Write `0010_r2_media_outbox.sql` (column rename to `photo_key`, `admin_set_worker_photo` check, storage policies dropped, outbox table, trigger, claim and finish functions, failed jobs list, cron job), satisfies **AC-10**, **AC-14**
8. Shared Edge Function module `supabase/functions/_shared/r2.ts` (`aws4fetch` client, presign PUT/GET, delete, key rules, plus a pure `*.test.ts` for key and limit rules); Edge Function `media-upload-url`; admin photo uploader (resize to WebP, get URL, PUT with the returned headers, `saveWorkerPhoto`), satisfies **AC-9**, **AC-13**
9. `lib/media-loader.ts` as `images.loaderFile` and `lib/media.ts` for plain URLs (both pure, with tests); in `next.config.ts` set the fixed `deviceSizes` and `imageSizes`, remove `images.unoptimized` (it would bypass the loader), `workerPhotoPatterns` and `serverActions.bodySizeLimit`; remove `PHOTO_LIMITS` (2 MB) from `lib/admin.ts` in favour of the 5 MB rule; update `lib/public-workers.ts` and `lib/admin.ts` to object keys, satisfies **AC-9**, **AC-12**
10. Edge Function `outbox-worker` (R2 delete, then purge by URL) and the failed jobs panel on `/admin`, satisfies **AC-10**
11. Remove `@supabase/ssr`, every `supabase.auth` and `supabase.storage` call, and update `docs/auth.md`, `docs/admin.md`, `docs/architecture.md` (Clerk, R2 and image resizing: what, why, cost), satisfies **AC-13**, **AC-14**, **AC-15**
12. Lint, type check, tests, build; screenshots of `/login`, `/signup`, `/account/security` at 375, 768, 1024 and 1440 px, satisfies **AC-1**, **AC-8**, **AC-12**

**Call sites to change** (found in the current code; `/develop` checks again with a search for `auth.`, `storage.`, `photo_path`, `isWorkerUuid` on customer ids, and `uuid` user params):

| File | Change |
|---|---|
| `proxy.ts`, `lib/supabase/proxy.ts` | `clerkMiddleware` plus existing redirects; delete the Supabase session refresh |
| `lib/supabase/server.ts` | token based `createClient` (`accessToken`) |
| `lib/services/auth.ts` | `auth()`, `ensure_profile`, profile read |
| `lib/services/auth-actions.ts`, `app/auth/confirm/route.ts` | delete (sign out via Clerk) |
| `lib/services/account-actions.ts` | `updateFullName` keeps its RPC or update; user id from `auth()` |
| `lib/services/contacts.ts` | user id is text; no `auth.getUser` |
| `lib/services/admin.ts`, `lib/services/admin-actions.ts` | `requireAdmin` via `auth()` + `is_admin`; customer ids validated as Clerk ids (`^user_[A-Za-z0-9]+$`), not uuids; photo code moves to `saveWorkerPhoto`; remove `PHOTO_BUCKET` and `workerPhotoUrl` (replaced by `lib/media.ts`) |
| `lib/admin.ts`, `lib/public-workers.ts` | `photo_key`, `PHOTO_LIMITS` removed, `photoUrl` becomes the object key handed to `next/image` (the loader builds the URL) |
| `app/admin/customers/[id]` | accept `user_...` ids |
| `app/account/*`, `app/login`, `app/signup`, `app/forgot-password`, `components/navigation/site-header.tsx` | Clerk components, redirects, Sign out |
| `next.config.ts`, `.env.example`, `.env` (local) | as in step 9 and Configuration |
| `supabase/seed.sql`, `supabase/seed/README.md` | null photos |
| Tests: `lib/public-workers.test.ts`, `lib/admin.test.ts`, `lib/admin-customers.test.ts` and any auth tests | update for object keys and text user ids |

## Migration plan

**Strategy**: direct replacement (big bang), allowed because production holds test data only.
**Phases**:
1. Merge and deploy with Clerk keys set; apply 0009 and 0010 to production; deploy the three Edge Functions and secrets; set up the dashboards.
2. Recreate admin accounts: sign up, then `update public.profiles set role = 'admin' where email = '...'`.
3. Delete the `worker-photos` bucket in Supabase; re-upload any worker photos.
**Rollback**: revert the merge commit and reset the database to migration 0008 (test data is lost either way).
**Risks**: forgetting the Supabase third party provider (every signed in call fails as if signed out); a missing webhook (profiles have no email until replayed); no domain on Cloudflare yet (needed for the media custom domain and resizing; `r2.dev` with resizing off works for development only); forgetting R2 CORS (every upload fails in the browser).

## Consequences

**Positive**:
- Ready made, maintained sign in screens and session security; a first party Expo SDK for the mobile app.
- Photos resized and converted (AVIF or WebP) per device by Cloudflare at the edge; no Vercel image optimisation cost and no fee per view (R2 has no egress fees).
- The rules `AGENTS.md` already set for media (R2, `aws4fetch`, object keys, 5 minute upload URLs, private bucket) are kept, so no rule changes for media.
- Photo deletion becomes reliable and visible (outbox) instead of best effort.

**Negative / tradeoffs**:
- Two more vendors (Clerk, Cloudflare), two more dashboards, more secrets; an outage at either blocks sign in or photos.
- Clerk is free up to 50,000 monthly retained users, then paid per user; R2 includes 10 GB storage, 1 million writes and 10 million reads a month, then storage costs $0.015 per GB-month (rising to $0.0185 on 2027-01-01), with no egress fee; image resizing includes 5,000 unique transformations a month (6 widths × about 800 photos), then $0.50 per 1,000 on the Images Paid plan. Past the free 5,000 without the paid plan, new sizes fall back to the original image (`onerror=redirect`); nothing breaks.
- Clerk's screens are themed, not pixel matched to our old forms.
- A new account's email can lag until the webhook arrives.
- Hiding a worker deletes the photo; re-listing needs a new upload.
- The site needs its domain on Cloudflare DNS for the media custom domain, resizing and cache purge.
- Uploads go to the R2 S3 host, not the media domain (presigned URLs do not work on custom domains), so that host must be allowed by the bucket CORS rule and the site CSP if one is added.
- Purging by exact URL relies on the loader using only the fixed widths and quality 75; any new width or quality must be added to the purge list too.

**Neutral**:
- `AGENTS.md` lines change: Auth owner, Media storage section, env vars, Mobile app (Clerk Expo), Background jobs (outbox now exists), Who owns what.
- Existing customer data flows (purchases, refunds, disabling) keep their behaviour; only the id type changes.

## Follow-up

- [ ] After approval, update `AGENTS.md`: section 3 (Backend list, Mobile app, Who owns what: Auth = Clerk; Media stays Cloudflare R2), section 8 Media storage (add image resizing, the fixed widths, cache purge and the new env vars), and the `## 16. Agent Skills` table (Supabase and Clerk skills). Record "Supabase Storage is not used" as still true.
- [ ] Confirm during the build that a presigned PUT with a signed `Content-Length` rejects a bigger file on R2, and record the result in this spec.
- [ ] Confirm that purging the original URL also purges its resized versions; if it does, the purge list can shrink to the original URL.
- [ ] No domain on Cloudflare yet (approved this way on 2026-12-15): development uses the public bucket r2.dev URL as `NEXT_PUBLIC_MEDIA_BASE_URL` with `NEXT_PUBLIC_MEDIA_RESIZE` off, and cache purge is skipped while `CLOUDFLARE_ZONE_ID` is unset (the R2 delete still runs). Before production: add the domain, connect `media.<domain>`, turn on Transformations, set the purge secrets, and switch resizing on.
- [ ] Confirm the exact Clerk env var names for custom sign in and sign up URLs, and whether `@supabase/ssr` is needed for anything else.
- [ ] Connect the Clerk MCP server yourself: `claude mcp add clerk --transport http https://mcp.clerk.com/mcp`, then `/mcp` and authenticate. Optional: the Cloudflare MCP server for checking buckets and settings.
- [x] Installed the Supabase skills (`supabase`, `supabase-postgres-best-practices`) and the Clerk skills (`clerk-nextjs-patterns`, `clerk-webhooks`) through a shallow clone, because `npx skills add` timed out on cloning; `skills-lock.json` points at the GitHub sources. Add them to the `## 16. Agent Skills` table in `AGENTS.md` (covered by the first item).
- [ ] Update the privacy page draft to name Clerk and Cloudflare as processors.
- [ ] Known leftover: an object uploaded to R2 whose save never happens (closed tab, failed save) has no delete job. Accepted for now; add a nightly job that lists `workers/` keys in the public bucket and enqueues any key not in `workers.photo_key` (older than a day). An R2 lifecycle rule cannot do this because it cannot tell saved from unsaved photos.
- [ ] Restrict the Supabase third party provider to this Clerk instance's domain only (dashboard check during setup).
- [ ] Before the mobile app takes sign ins, confirm `@clerk/expo` with supabase-js `accessToken`.

## Rationale

Reasoning, options and sources: see [rationale.md](rationale.md).
