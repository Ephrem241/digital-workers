# Admin Dashboard

Pages for administrators to manage workers and categories. Customers and
signed-out visitors cannot use them. To make someone an admin, see
`docs/auth.md`.

## Routes

| Route | Shows | Data source |
|---|---|---|
| `/admin` | Counts and recent workers and payments | `admin_stats` RPC |
| `/admin/workers` | All workers (listed and hidden), search, filters, paging | `admin_list_workers` RPC |
| `/admin/workers/new` | Create a worker | `saveWorker` → `admin_save_worker` |
| `/admin/workers/[id]` | Edit details, phone and listing; upload or remove the photo; delete | `admin_get_worker`, `admin_save_worker`, `admin_set_worker_photo`, `admin_delete_worker` |
| `/admin/categories` | Add, rename, reorder, deactivate and delete categories | `categories` table (RLS: admins only) |

## Who can get in

Admin access is checked in three places:

1. `proxy.ts` sends signed-out visitors to `/login?next=/admin…`.
2. `requireAdmin()` (`lib/services/admin.ts`) runs on every admin page and
   in every Server Action. It confirms the session with Supabase Auth and
   reads the role from `profiles`. Customers go to the home page.
3. The database: every admin RPC raises `42501` unless `is_admin()`, and the
   RLS policies on `categories`, `workers`, `worker_contacts` and the
   `worker-photos` bucket allow writes only for admins.

The mobile app or any other client can call the same RPCs and gets the same
rules.

## Rules the database enforces

- **Listing needs consent.** A worker is public only when "listed" is on and
  the worker's consent is recorded (`DW002` otherwise). Turning consent off
  clears the recorded time and hides the profile.
- **No deleting bought contacts.** A worker with any `contact_purchases` row
  cannot be deleted (`DW001`), because deleting would remove access customers
  paid for. Hide the profile instead; customers keep the contact.
- **Phone numbers** are E.164 (`DW003` otherwise) and stored only in
  `worker_contacts`. Leaving the field empty removes the number. The form
  also accepts local numbers such as `0911 234 567`.
- **Prices** are integer santim between 100 and 100,000,000 (ETB 1 to
  ETB 1,000,000). Admins type birr; the server converts. A price change
  applies to new purchases only.
- **Categories** with workers cannot be deleted (foreign key, `23503`).
  Deactivate them, or move the workers first. A category's link name (slug)
  cannot be changed after creation because links use it.

## Photos

- Stored in the public `worker-photos` bucket at
  `workers/<worker id>/<random>.<ext>`. A new name per upload, so a cached
  copy of an old photo is never served for a new one. The old file is
  deleted after the new one is saved.
- JPG, PNG or WebP, up to 2 MB, checked in the Server Action and by the
  bucket's own limits. The Server Action body limit is 2.5 MB
  (`next.config.ts`).
- Upload a photo only with the worker's consent. Anyone with the URL can
  see a photo, including for hidden workers (the path is not guessable).

## Caching

Nothing on the admin pages is cached: they read cookies and include phone
numbers. Every admin write expires the public cache tags in `CACHE_TAGS`
(`lib/constants.ts`), so once the public pages read cached data from the
database (they still use demo data), an admin edit shows up immediately.

## Code

| File | Job |
|---|---|
| `lib/admin.ts` | Pure logic: form validation, birr → santim, slugs, error codes, row mappers. Tested in `lib/admin.test.ts`. |
| `lib/services/admin.ts` | `requireAdmin()` and the reads. Server only. |
| `lib/services/admin-actions.ts` | Server Actions for every write. |
| `components/admin/` | Frame navigation, overview, worker list, filters, forms. |
| `supabase/migrations/0004_admin_dashboard.sql` | The RPCs, indexes, photo bucket and storage policies. |

## Not built yet

- Customer accounts (view, disable), transactions list, and refunds and
  payment issues. These come with the payment integration (build step 8),
  and refunds need a decision on what a refund does to access.
- An audit log of admin changes.
