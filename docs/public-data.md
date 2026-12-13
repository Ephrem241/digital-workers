# Public worker data

The landing page, `/browse` and `/workers/[id]` read real workers from
Supabase. Demo workers appear only when Supabase is not configured, and only
in development.

## Who is public

Decided by the `workers` select policy (migration 0005), so the website and
the mobile app get the same answer. A worker is public when all of these hold:

- listed (`is_listed`, which already requires recorded consent),
- verification status `pending` or `verified` (not `rejected` or `suspended`),
- its category is active.

Admins see every worker. Customers keep contacts they bought from a worker
who later stops being public (`list_my_contacts` reads past the policy).
Phone numbers are never read here: they live in `worker_contacts`.

## Queries

| Page | Call | Notes |
|---|---|---|
| Landing: featured | `search_public_workers` (limit 4) | Hidden if empty or if the database fails |
| Landing / browse: categories | `categories` select (active, `sort_order`) | |
| `/browse` | `search_public_workers` | Every word of the query must match name, profession or category name. `%` and `_` match literally. Past the last page shows the last page. |
| `/workers/[id]` | `workers` select with `categories!inner(slug)` | Not a UUID, or not public → "Worker not found" |
| Similar workers | `search_public_workers` twice (same category, same location) | Hidden on failure |

`search_public_workers` runs as the caller (security invoker), so the policy
above limits what it returns. Limit is clamped to 1–48, offset to 0–10000.

## Caching

Read with the session-less client (`lib/supabase/public.ts`) inside
`"use cache"` functions, so a cache can only hold what an anonymous visitor
may see.

| Data | Stale for at most | After an admin edit |
|---|---|---|
| Worker list, featured, profiles, similar | 60 s | 0 s (`updateTag(CACHE_TAGS.workers)`) |
| Categories | 5 min | 0 s (`updateTag(CACHE_TAGS.categories)`) |

Cached functions throw on a database error so the failure is never cached.
Contact access, purchases and payments are never cached.

## Indexes

- Text search: trigram indexes on `display_name` and `profession` (0002).
- Filters: `(category_id, location_slug)` and `location_slug` on listed
  workers (0002).
- Default order: `workers_public_recommended_idx` (0005).

Matching the category name sits outside the trigram indexes. That is fine at
this size; revisit if `/browse` searches are measured to be slow.
