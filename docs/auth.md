# Authentication

Customers and admins sign in with **Clerk**, which Supabase trusts as a third
party auth provider ([spec 0004](specs/0004-clerk-auth-r2-media/index.md)).
Workers have no accounts. Admins are users whose `profiles.role` is
`super_admin`, `admin` or `finance_admin` in Postgres; the role never comes
from Clerk. What each role may do is in `docs/admin.md`.

## Setup

1. **Clerk.** Create an application (email and password; turn on first and
   last name; require email verification). Copy the keys into `.env.local`
   (see `.env.example`):
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (public)
   - `CLERK_SECRET_KEY` (server only; a Vercel variable, never `NEXT_PUBLIC_`)
   - `NEXT_PUBLIC_CLERK_SIGN_IN_URL=/login`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL=/signup`

   Without both keys the site still runs: the login and sign up pages say
   accounts aren't available yet.
2. **Connect Clerk to Supabase.** In Clerk, turn on "Connect with Supabase".
   In Supabase, Authentication > Sign In / Providers > Third party auth: add
   Clerk with your Clerk domain. Supabase then accepts Clerk session tokens and
   RLS reads the user id with `public.current_user_id()` (`auth.jwt()->>'sub'`).
3. **Apply the migrations** in `supabase/migrations/` in order.
4. **Webhook.** Deploy the `clerk-webhook` Edge Function (no JWT check, see
   `supabase/config.toml`). In Clerk > Webhooks, add the endpoint
   `https://<project-ref>.supabase.co/functions/v1/clerk-webhook` for
   `user.created`, `user.updated`, `user.deleted`, `session.created`,
   `session.removed`, `session.ended` and `session.revoked`, and set its signing
   secret as the Edge Function secret `CLERK_WEBHOOK_SIGNING_SECRET`.
   The session events put admins' sign-ins in the audit log; customers' are
   ignored. Add them only after migration 0021 and the new function are live.

Supabase Auth's email templates, redirect URLs and SMTP settings are no
longer used.

## Making someone an admin

The person signs up first. Then a Super Admin adds them in **Settings → Admins
& Roles** by email. Nobody can change their own role or access.

The first Super Admin, or a locked-out one, needs SQL as the project owner:

```sql
-- 'super_admin', 'admin' or 'finance_admin'; 'customer' takes the role away
update public.profiles set role = 'super_admin'
where email = 'person@example.com' and deleted_at is null;
```

Every change is in the audit log. One made with SQL shows "System" as the actor.

## Two-factor for admins

A Super Admin can require it in **Settings → Security**. The database then
refuses admin sessions that did not use a second step (Clerk's `fva` claim), on
the website and in the mobile app. Customers are not affected.

- It can be turned on only from a session that used two-factor (`DW025`).
- An admin without it lands on `/admin/no-access`, which links to
  `/account/security`.
- Clerk needs multi-factor turned on, and its Pro plan in production.
- If everyone is locked out, turn the rule off with SQL:

```sql
update private.platform_settings set require_admin_2fa = false;
```

Customers and admins cannot change their own role: they only have `UPDATE` privilege on
`profiles.full_name`, and nothing from Clerk or the browser sets the role.

## How it fits together

| Piece | Where | Job |
|---|---|---|
| Clerk session | Clerk cookies | The session lives with Clerk, never in server memory. |
| `proxy.ts` | every request | `clerkMiddleware`, plus optimistic redirects: signed out away from `/account` and `/admin`, signed in away from exactly `/login` and `/signup`. Skipped without Clerk keys. |
| `app/layout.tsx` | root | `ClerkProvider` themed with our tokens (`lib/clerk-appearance.ts`), only when Clerk is configured. |
| `lib/supabase/server.ts` | server | Supabase client that sends the user's Clerk token (`accessToken`), so RLS applies. Never used inside `"use cache"`. |
| `lib/services/auth.ts` | server | `getCurrentUser()` calls `ensure_profile()` (covers a late webhook) and reads the profile; `getSessionSummary()` for the header; `getSignedInUserId()`. |
| `/login`, `/signup` | catch-all pages | Clerk `<SignIn>` / `<SignUp>`, returning to a safe `?next=` path (`safeNextPath` in `lib/auth.ts`), or to `/auth/continue` without one. |
| `/auth/continue` | route handler | After sign in: admins to `/admin`, everyone else to `/account`. The role is read live from Postgres. |
| `/account/security` | catch-all page | Clerk `<UserProfile>`: email, password, sessions. |
| `/forgot-password`, `/auth/confirm`, `/account/password` | redirects | Old links go to `/login` or `/account/security`. |
| `clerk-webhook` | Edge Function | Verifies the Svix signature on the raw body, then calls `sync_clerk_user` (service role only). |
| `profiles` + RLS | database | One row per user (text id `user_...`). A deleted Clerk user is soft deleted (`deleted_at`): purchases stay, and that user's old tokens read nothing. |

Pages that need a user check it on the server, not only in the proxy, and
read auth only inside `<Suspense>` (Cache Components).

## Webhook rules (`sync_clerk_user`)

- `created` / `updated` apply only when Clerk's `updated_at` is newer than the
  stored one; the email is the verified primary address; the name is set only
  while the stored name is empty (so a customer's own edit wins).
- `deleted` sets `deleted_at`, clears name and email, and keeps the row; a
  later event for that id changes nothing.
- A bad signature returns 400 and changes nothing; a database error returns
  500 so Clerk retries.

## Not done yet

- Login and signup rate limits are Clerk's. Unlock and contact read limits
  are in Postgres (see `docs/contact-unlocking.md`).
- Phone/SMS sign in needs an SMS provider; none has been chosen.
- The mobile app will sign in with Clerk's Expo SDK and pass the token to
  supabase-js the same way.
