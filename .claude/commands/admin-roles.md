---
description: Research multiple admin users with roles and permissions on Supabase.
---

Research how Digital Workers could support several admin users with
different roles and permissions, for example:
- owner: everything, including prices, refunds and managing admins;
- editor: create and edit workers, upload photos, manage categories;
- support: view customers and transactions, handle payment issues, no price
  changes.

Read AGENTS.md first, then check the current Supabase docs on role-based
access: a roles table plus RLS, custom claims through the custom access
token hook, and how each works with `is_admin()` today.

Explain:
- how roles would be stored and assigned, and who may change them;
- how RLS, Postgres functions and Edge Functions would check them (never
  only the UI);
- how the admin dashboard would hide what a role can't do, as a convenience
  on top of the database checks;
- an audit log of admin actions (who changed a price, a worker, a refund);
- whether worker agencies (a company that manages its own workers) would fit
  later, and what that would change;
- limitations and anything that needs a new service.

Don't plan or build yet. Give me the research and a recommendation first.
