# Customer Dashboard

Logged-in pages for customers ([spec 0007](specs/0007-customer-dashboard-from-design.md)).
Redirects are enforced by `proxy.ts` and by each page's own check. Every page
shares `app/account/layout.tsx`: a navy sidebar from 1024 px up (a top bar
with a Menu drawer below that), and the account menu top right. No site
header or footer on these pages.

## Routes

| Route | Shows | Data source |
|---|---|---|
| `/account` | Overview: greeting, 4 stat tiles, browse banner, 3 newest contacts, 3 newest favourites, 5 newest purchases, help card | `get_my_dashboard_summary`, `list_my_contacts`, `list_my_saved_workers`, `list_my_purchases` |
| `/account/contacts` | Unlocked contacts with Call, Copy and the number (`/account?page=N` redirects here) | `list_my_contacts` |
| `/account/favorites` | Saved workers (search, sort, 20 per page, Clear All) and a comparison of up to 3 ([spec 0008](specs/0008-favorites-and-comparison.md)) | `list_my_saved_workers`, `get_my_dashboard_summary` |
| `/account/purchases` | Purchase history | `list_my_purchases` |
| `/account/purchases/[id]` | One payment: worker, date, amount, status, reference; 404 for unknown or someone else's | `get_my_purchase` |
| `/account/profile` | Edit display name form | Server Action `updateFullName` |
| `/account/security` | Email, password and sessions (Clerk `<UserProfile>`), the sidebar's "Settings" | Clerk |
| `/account/password` | Change-password route | Server Action `updatePassword` |

## Data flow

- The database decides which rows each customer can read. Every function
  above filters on `current_user_id()` and raises `42501` when signed out.
- `list_my_contacts` shares the `contact_read` rate limit with the contact
  panel on worker profiles (300 reads per account per hour). The overview's
  contacts preview counts as one read.
- Phone numbers are read live and never cached. Nothing on these pages is
  cached.
- Workers who have been hidden, suspended or rejected still appear in
  the customer's contacts and purchases (access is permanent), without a photo.
- Stat tiles: Purchased Contacts = non-revoked `contact_purchases`; Saved
  Workers = saved workers still listed; Total Purchases and Total Spent =
  payments with status `succeeded` (refunded ones are not counted).

## Saved workers (favourites)

- Table `saved_workers (customer_id, worker_id, created_at)`, primary key on
  both ids. RLS: a customer selects only their own rows; nobody writes
  directly.
- Writes go through `save_worker(id)` / `unsave_worker(id)` /
  `clear_my_saved_workers()`: public workers only (`P0002`), at most 200 per customer (`PT400`), 120 changes per hour
  (`PT429`). `is_worker_saved(id)` answers the profile heart (false when
  signed out).
- "Public" is the same rule as the `workers` policy: listed and
  verified, in an active category. A deleted worker's rows are removed by
  cascade. A worker who stops being public keeps the row, but is not listed,
  counted or compared.
- Removing favourites deletes `saved_workers` rows only. Purchases and contact
  access stay.
- The heart is `SaveWorkerButton` (optimistic, rolls back with a message),
  calling the `toggleSavedWorker` Server Action, which calls `refresh()`.
  Signed out it links to log in, then back to the worker.
- Access checks: `supabase/tests/saved_workers_0011.sql` and
  `supabase/tests/favorites_compare_0012.sql`.

### Search, sort and compare

- `list_my_saved_workers(p_limit, p_offset, p_query, p_sort, p_worker_ids)`
  serves the list and the comparison. Sorts: `recent`, `name`, `experience`,
  `price-low`, `price-high`. More than 3 ids raises `22023`. It returns
  `has_contact` (already purchased) but never a phone number.
- The page keeps everything in the URL (`q`, `sort`, `page`, `compare`,
  `show`), parsed in `lib/favorites.ts`. Ids the customer has not saved are
  not returned, so an edited link shows nothing extra.
- `show=1` (Compare Now) opens the table; it needs at least 2 workers.

## Name changes

`updateFullName` (server action) validates the name (same rules as sign-up:
required, ≤80 characters) and updates only the `full_name` column in
`profiles`. RLS restricts the row to the caller's own profile, so role changes
are impossible through this path. After saving it returns to
`/account/profile?updated=name`, which shows the confirmation.

## Support tickets

`/account/support` has the request form and the customer's own tickets;
`/account/support/<number>` is one conversation ([spec 0019](specs/0019-admin-support-center.md)).

- A customer may choose one of their own payments or unlocked workers. The database
  refuses anyone else's, and a ticket of another customer is "not found".
- Customers never receive notes, the priority or an admin's name.
- The menu shows how many tickets have a new reply. The pages update by themselves.
- Access checks: `supabase/tests/support_0024.sql`.
