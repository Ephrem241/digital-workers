---
description: Plan and build the customer Account screen (profile, sessions, sign out, account deletion) on Supabase Auth.
argument-hint: <web | mobile | both>, with the design attached
---

Implement the customer Account screen for: $ARGUMENTS, as shown in the
attached design, using the services and auth setup already in this project.
If no design is attached, ask for it before planning.

Before planning:
- Read AGENTS.md, then inspect our Supabase Auth setup: `lib/supabase/`,
  `lib/services/`, the auth routes, `proxy.ts`, and the related RLS policies.
- Research the current Supabase Auth docs for Next.js (`@supabase/ssr`) and,
  for mobile, Expo React Native (session storage, deep links for email
  links). Check the installed versions; don't write auth APIs from memory.

Plan, reusing the existing auth layer wherever possible:
- **Profile:** what we show (name, email, phone if collected) and what the
  customer may edit; where profile data lives (a `profiles` table with RLS
  so each customer reads and writes only their own row); email change with
  confirmation.
- **Unlocked contacts and purchase history:** links to them, read live,
  never cached.
- **Sessions:** sign out on this device and on all devices.
- **Sign out:** clear the session and return to a public page.
- **Account deletion:** required by the App Store and Google Play for apps
  with sign-up.
  - It runs in an Edge Function that checks the session, then deletes the
    auth user with the service-role key (Edge Function secret only).
  - Ask me what happens to purchases and payments: they are financial records
    and probably must be kept, unlinked from the deleted person.
  - Re-authentication or a typed confirmation before deleting, and a clear
    warning that it can't be undone.
- Loading, error and empty states for every part of the screen.

Write the plan from `docs/specs/TEMPLATE.md`, ask me the open questions in
the question panel, then stop for my approval before writing code.
