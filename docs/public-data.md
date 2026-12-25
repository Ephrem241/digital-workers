# Public worker data

The landing page, `/browse` and `/workers/[id]` read real workers from
Supabase. Demo workers appear only when Supabase is not configured, and only
in development.

## Who is public

Decided by the `workers` select policy (migration 0015), so the website and
the mobile app get the same answer. A worker is public when all of these hold:

- listed (`is_listed`, which already requires recorded consent),
- verification status `verified`,
- its category is active.

Admins see every worker. Customers keep contacts they bought from a worker
who later stops being public (`list_my_contacts` reads past the policy).
Phone numbers are never read here: they live in `worker_contacts`.

## Queries

| Page | Call | Notes |
|---|---|---|
| Landing: featured | `search_public_workers` (limit 4) | Hidden if empty or if the database fails |
| Landing / browse: categories | `categories` select (active, `sort_order`) | |
| `/browse` | `search_public_workers` (0008) | Filters: several categories (`?category=a&category=b`), location, minimum years (`?exp=1\|3\|5\|10`), availability. Every word of the query must match name, profession or category name. `%` and `_` match literally. Every result is verified; an old `?verified=1` link still works. Past the last page shows the last page. `?view=list` is display only. |
| `/browse` category counts | `public_worker_category_counts` (0008) | Facet counts: every filter except the category one, every active category listed (0 included). Shown without numbers if the call fails. |
| `/workers/[id]` | `workers` select with `categories!inner(slug)` | Not a UUID, or not public → "Worker not found" |
| Similar workers | `search_public_workers` twice (same category, same location) | Hidden on failure |

Both RPCs run as the caller (security invoker), so the policy above limits
what they return and count. They share the text-matching helpers
`worker_search_patterns` and `worker_matches_patterns`, so a count always
agrees with its results. Limit is clamped to 1–48, offset to 0–10000,
minimum experience to 0–60; an unknown availability is ignored.

## Profile views (migration 0019)

Opening a profile sends one `POST /workers/[id]/view` from the browser, once per
tab. A prefetched link, a known bot and a demo worker send or count nothing.
`record_worker_view` adds one to the worker's count for that Ethiopian day. It
ignores workers that are not public, and admins. Nothing about the visitor is
stored. Anyone can send views, so they never affect money or public ranking;
only the admin reports read them.

## Caching

Read with the session-less client (`lib/supabase/public.ts`) inside
`"use cache"` functions, so a cache can only hold what an anonymous visitor
may see.

| Data | Stale for at most | After an admin edit |
|---|---|---|
| Worker list, featured, profiles, similar | 60 s | 0 s (`updateTag(CACHE_TAGS.workers)`) |
| `/browse` category counts | 60 s | 0 s (tagged with both `workers` and `categories`) |
| Categories | 5 min | 0 s (`updateTag(CACHE_TAGS.categories)`) |

Cached functions throw on a database error so the failure is never cached.
Contact access, purchases and payments are never cached.

## Indexes

- Text search: trigram indexes on `display_name` and `profession` (0002).
- Filters: `(category_id, location_slug)` and `location_slug` on listed
  workers (0002).
- Default order: `workers_public_recommended_idx` (0005).
- Availability and experience: `(availability, years_experience desc)` on
  listed workers (0008).

Matching the category name sits outside the trigram indexes. That is fine at
this size; revisit if `/browse` searches are measured to be slow.
