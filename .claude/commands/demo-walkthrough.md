---
description: Use the local website like real customers (test accounts only) and report what each one did and what broke.
argument-hint: <site URL, default http://localhost:3000> [number of customers, default 5]
---

Open Digital Workers at $ARGUMENTS (default `http://localhost:3000`) in the
browser and use it like real customers, so we see the real flows end to end:
pages, sign-up, search, the unlock flow and the database rows it creates.

Only ever do this against a **local or staging** Supabase project, never
production. Check the Supabase URL the site uses first; if it isn't local
(`127.0.0.1:54321`) or a project named staging, stop and ask me.

Test accounts:
- Emails `demo1@example.test`, `demo2@example.test`, … with any password of
  8+ characters.
- Local Supabase catches every email in its test inbox (Mailpit, usually
  `http://127.0.0.1:54324`). Open the confirmation email there. Never use a
  real person's email address.

For customers 1 to 3 (new sign-ups):
1. Sign up, confirm the email, and sign in.
2. Tap a few different category chips (vary them per customer).
3. Run three searches from the home page and the browse page, for example
   "nanny in Bole", "driver with 5 years experience", "chef near Kazanchis".
   Vary them per customer and try one with no results.
4. Open two worker profiles. Check the phone number is not anywhere on the
   page or in the network responses.
5. Tap Unlock Contact on one. Expected: the "Payments are not available yet"
   state, never a fake success.
6. Save a worker, if saving exists.
7. Sign out from Account.

For the remaining customers: sign back in with email and password and vary
the chips, searches, profiles opened and pages visited, so the paths differ.

After each customer, report:
- the account and each step, with ✅ or ❌;
- anything broken, slow, confusing, or not matching the design;
- any console errors or failed network requests;
- any phone number or private data seen where it shouldn't be (a blocker:
  stop and tell me at once).

At the end, check the database (read only) for what the run should have
created: auth users, profiles, saved workers, and no `contact_purchases` or
paid `payments` rows. If an analytics tool has been added by then, also
confirm its events arrived, without customer search text or personal data
in them.

Don't change any code. List fixes as suggestions for me to approve.
