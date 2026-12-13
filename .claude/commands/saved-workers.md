---
description: Make customers' saved (shortlisted) workers persistent and private.
---

Make Saved workers persistent: a signed-in customer can save workers, see
them on any device, and remove them.

Before building, read AGENTS.md, inspect how saving works today (if at all),
and compare the options for storing private, per-customer saved worker IDs in
our current architecture, for example:
- a `saved_workers` table in Supabase (`customer_id`, `worker_id`,
  `created_at`, unique on both ids, RLS so customers see only their own rows);
- browser or device storage only (no sign-in needed, but lost on a new
  device);
- both: local storage for signed-out visitors, merged into the table at sign
  in.

Explain the trade-offs (privacy, sync across web and app, cost, effort) and
recommend one.

Rules:
- Public worker data stays in the public `workers` table. Saved lists are
  private customer data: never cached, never in public queries.
- Saving a worker never exposes the phone number; that still needs a paid
  unlock.
- Add the index the "my saved workers" query needs.
- Wait for my approval before adding any new service or dependency.

Write the plan from `docs/specs/TEMPLATE.md` and stop for my approval before
writing code.
