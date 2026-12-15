# 0004 · Rationale: Clerk for sign in, Cloudflare R2 for media

> Revision (2026-12-15): the first version chose Cloudinary for media. You then chose Cloudflare R2 for storage and Cloudflare for image delivery and resizing, which is what `AGENTS.md` already planned. The media options below are rewritten for that choice; the auth reasoning is unchanged.

## Context

> ⚠️ Premise note: Supabase Auth already works here (sign up, confirmation, reset, sessions, about 70 database rule references), and Supabase Storage already serves worker photos. Swapping both adds two vendors and touches the security core of the app (who sees phone numbers). The gain is real (maintained sign in UI, a strong Expo SDK, an image pipeline), but it is a choice of product and tooling, not a fix for a measured problem. You chose it knowingly; this spec keeps the cost small by changing who signs people in while keeping every rule in Postgres.

The website has customers and admins. Supabase Auth owns their accounts today: `profiles.id` references `auth.users`, a trigger creates profiles, and every access rule uses `auth.uid()` (a uuid). Customer emails for the admin list are read from `auth.users`. The future Expo app must share the same rules, so they must stay in Postgres and not move into Next.js.

Worker photos are uploaded through a Server Action into a public Supabase Storage bucket (`worker-photos`, 2 MB limit) with best effort deletion of old files. `AGENTS.md` planned Cloudflare R2 instead, which was never built. It also requires that hidden or deleted workers' photos stop being served, that secrets stay out of `NEXT_PUBLIC_`, and that slow or third party work goes through an outbox with retries.

Production holds only test data, so ids can change type and accounts can be recreated. The forces are: keep every access rule in the database, keep the mobile app in mind, add as little new infrastructure as possible, and never let a third party outage leak or block access.

## Options considered

### Auth option 1: Clerk through Supabase third party auth (native integration)

Clerk issues session tokens carrying `role: authenticated`; Supabase verifies them and exposes the Clerk id as `auth.jwt()->>'sub'` in RLS. supabase-js gets the token through its `accessToken` option.

**Pros**: rules stay in Postgres; the same pattern works in Expo; supported by both vendors (the older JWT template route was deprecated in April 2025).
**Cons**: user ids become text, so every user column and rule is rewritten; profiles need a webhook to learn emails.

### Auth option 2: Clerk in Next.js only, Supabase called with the service role

Next.js checks Clerk and talks to Supabase as a superuser, enforcing access in TypeScript.

**Pros**: no RLS rewrite.
**Cons**: breaks `AGENTS.md` (no service role key in the app; business rules in the database); the mobile app would need its own copy of every rule. Rejected.

### Auth option 3: keep Supabase Auth

**Pros**: zero work, one vendor, nothing to migrate.
**Cons**: not what you asked for; custom auth screens stay ours to maintain.

### Media option 1: R2 presigned direct upload + Cloudflare resizing loader + outbox (chosen)

**Pros**: matches the media rules already in `AGENTS.md` (R2, `aws4fetch`, object keys, 5 minute upload URLs, a private bucket); the browser uploads straight to R2 (no file passes through our servers); no fee per view (R2 has no egress fees); Cloudflare resizes and converts to AVIF or WebP at the edge; secrets stay in Edge Functions; deletes and cache purges are retried.
**Cons**: needs the site's domain on Cloudflare; a presigned PUT carries no size policy (whether a signed `Content-Length` is enforced is still to confirm); purging resized copies needs a fixed width list; 5,000 free unique resizes a month, then the Images Paid plan.

### Media option 2: R2 only, no resizing

**Pros**: simplest and cheapest; uploads are already 1200 px WebP.
**Cons**: phones download the full 1200 px photo for a small card. Rejected by you in favour of resizing.

### Media option 3: Cloudflare Images (hosted storage and variants)

**Pros**: storage, variants and signed private delivery in one product; direct creator upload.
**Cons**: a paid plan from the first image ($5 per 100,000 stored, $1 per 100,000 delivered), a second storage place next to R2 for private documents, and the `AGENTS.md` rules would need rewriting. Rejected.

### Media option 4: Cloudinary (the first version of this spec)

**Pros**: mature upload and transformation API.
**Cons**: another vendor and cost model (25 credits a month free), upload signatures valid for about an hour (longer than the 5 minutes `AGENTS.md` asks for), and it replaced the R2 plan already recorded. Replaced by your choice of R2.

## Rationale

The native third party integration is the only Clerk setup that keeps the project's central rule: the database decides who sees phone numbers, for the website and the future app alike. Changing ids to text and adding `current_user_id()` is mechanical work in one forward migration, and because the data is test data it needs no backfill. Keeping the role in `profiles` (not in Clerk metadata) keeps one source of truth that RLS can read directly and that changes instantly.

Profiles are written by a signed webhook in an Edge Function (so the Clerk secret never touches Vercel), with `ensure_profile()` as a safety net, so a customer is never stuck while the webhook is late. Ordering by Clerk's `updated_at` and a soft delete (`deleted_at`, which also keeps purchase history for accounting) handle the duplicate and out of order delivery that webhooks always have. An independent cross check on a second model found 18 gaps (missed functions using `photo_path`, seed data, `images.unoptimized`, Edge Function JWT and CORS settings, trigger details, webhook input rules); all were fixed in the spec, and you chose the soft delete.

For media, a presigned direct upload is the smallest secure design: the admin's browser already has the file, the Edge Function only checks `is_admin()` and signs, and the database only stores the object key. Resizing through `/cdn-cgi/image/` on our own media domain needs no Worker and no new package, because a `next/image` loader builds the URL. Putting the delete jobs in a database trigger guarantees that hiding, replacing or deleting through any path schedules cleanup in the same transaction, which satisfies the consent rule even when R2 or the purge API is down. Because every key is new, only a photo that must stop being served needs a purge, and the fixed width list makes all of its URLs known. Supabase Cron runs the worker inside the existing platform instead of adding a scheduler.

## References

**Project sources**:
- `AGENTS.md`: sections 2 and 3 (business rules in Supabase, who owns what), 6 (admin checked in two places), 7 (contact security), 8 (media storage rules, outbox, servers keep no state)
- Migrations `0001` to `0008`, `lib/services/auth*.ts`, `lib/services/admin-actions.ts`, `lib/public-workers.ts`
- Next.js docs in `node_modules/next/dist/docs` (`images.loaderFile`, `deviceSizes`, `imageSizes`)
- Installed skills: `supabase`, `supabase-postgres-best-practices`, `cloudflare` (`references/r2`, `references/images`)
- Clerk skills (`clerk-nextjs-patterns`, `clerk-webhooks`), installed

**Practices & standards**:
- Transactional outbox with idempotency keys and bounded retries
- Webhook signature verification on the raw body; tolerate duplicate and out of order events
- Least privilege: service role only inside Edge Functions

**Links** (web verified during this design):
- Clerk + Supabase integration: https://clerk.com/docs/guides/development/integrations/databases/supabase
- Supabase third party auth, Clerk: https://supabase.com/docs/guides/auth/third-party/clerk
- Clerk middleware (`proxy.ts` on Next.js 16): https://clerk.com/docs/reference/nextjs/clerk-middleware
- Clerk Next.js quickstart: https://clerk.com/docs/nextjs/getting-started/quickstart
- Clerk webhooks, syncing users: https://clerk.com/docs/guides/development/webhooks/syncing
- Clerk pricing: https://clerk.com/pricing
- Clerk Expo quickstart: https://clerk.com/docs/expo/getting-started/quickstart
- R2 presigned URLs (PUT/GET, 7 day maximum, Content-Type signed with aws4fetch `allHeaders`, not usable on custom domains): https://developers.cloudflare.com/r2/api/s3/presigned-urls/
- aws4fetch with R2: https://developers.cloudflare.com/r2/examples/aws/aws4fetch/
- R2 CORS with presigned URLs: https://developers.cloudflare.com/r2/buckets/cors/
- R2 public buckets and custom domains: https://developers.cloudflare.com/r2/buckets/public-buckets/
- R2 pricing (storage rate change on 2027-01-01): https://developers.cloudflare.com/r2/pricing/
- Responsive images with `/cdn-cgi/image/`: https://developers.cloudflare.com/images/optimization/make-responsive-images/
- Images pricing (5,000 free unique transformations, `onerror`, format and quality not counted): https://developers.cloudflare.com/images/pricing/
- Image caching and purging: https://developers.cloudflare.com/images/reference/troubleshooting/
- Clerk MCP server: https://clerk.com/docs/guides/ai/mcp/clerk-mcp-server
