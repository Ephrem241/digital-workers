# Authentication

Customers sign up and log in with email and password through Supabase Auth.
Workers have no accounts. Admins are customers whose `profiles.role` is
`admin`.

## Setup

1. Create a Supabase project and copy `.env.example` to `.env.local` with the
   project URL and the **publishable** key. Never use the secret/service-role
   key in this app.
2. Apply the migrations in `supabase/migrations/` in order (Supabase CLI
   `supabase db push`, or paste them into the SQL editor).
3. Authentication > URL Configuration:
   - Site URL: the production URL (for example `https://digitalworkers.et`).
   - Redirect URLs: add `http://localhost:3000/auth/confirm` and
     `https://<production-host>/auth/confirm`.
4. Authentication > Sign In / Providers > Email: keep **Confirm email** on.
   With it on, signing up with an email that already has an account looks the
   same as a new signup, so the form cannot be used to check who is
   registered.
5. Authentication > Emails (templates). Point the links at our confirm route
   with a token hash, so they work even when the email is opened on a
   different device than the one used to sign up:
   - Confirm signup:
     `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next={{ .RedirectTo }}`
   - Reset password:
     `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/account/password`

   `next` is checked on the server and only same-site paths are accepted.
   Without the template change, the default links still work through the
   `?code=` flow, but only in the browser that started the signup.
6. Before launch, set up custom SMTP (Authentication > Emails > SMTP). The
   built-in sender is rate-limited heavily and meant for testing only.

## Making someone an admin

There is no UI for this on purpose. In the SQL editor, as the project owner:

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'person@example.com');
```

Customers cannot change their own role: they only have `UPDATE` privilege on
`profiles.full_name`, and signup metadata is never used for the role.

## How it fits together

| Piece | Where | Job |
|---|---|---|
| Session cookies | `@supabase/ssr` | The session lives in cookies only, never in server memory. |
| `proxy.ts` | every request | Refreshes the session; optimistic redirects for `/account` and `/login`. |
| `lib/services/auth.ts` | server | `getCurrentUser()` (verified with Supabase Auth) and `getSessionSummary()` for the header. |
| `lib/services/auth-actions.ts` | Server Actions | Sign up, log in, log out, reset and change password. Input re-validated on the server. |
| `app/auth/confirm` | route handler | Turns an email link into a session, then redirects to a safe `next`. |
| `profiles` + RLS | database | One row per user; customers read their own row; `is_admin()` for later policies. |

Pages that need a user check it on the server (`getCurrentUser()`), not only
in the proxy. Login returns the customer to `?next=` (same-site paths only,
see `safeNextPath` in `lib/auth.ts`), which the unlock flow will use to come
back to a worker's profile.

## Not done yet

- Rate limits on login and signup are Supabase Auth's built-in limits. Unlock
  and contact-read limits are in Postgres (see `docs/contact-unlocking.md`).
- Admin route protection comes with the admin dashboard (build step 7).
- Phone/SMS sign-in needs an SMS provider; none has been chosen.
- Account deletion and editing the name are part of the customer dashboard
  (build step 6).
