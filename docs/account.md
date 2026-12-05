# Customer Dashboard

Logged-in pages for customers. Redirects are enforced by `proxy.ts` and by each
page's own `getCurrentUser()` check.

## Routes

| Route | Shows | Data source |
|---|---|---|
| `/account` | Contacts tab (unlocked contacts), the default landing after "My account" | `list_my_contacts` RPC |
| `/account/purchases` | Purchase history | `list_my_purchases` RPC |
| `/account/profile` | Edit display name form | Server Action `updateFullName` |
| `/account/password` | Change-password form | Server Action `updatePassword` |

## Data flow

- The database decides which rows each customer can read:
  `list_my_contacts` only returns the signed-in customer's purchases.
  `list_my_purchases` only returns the customer's own payments.
- Both share the same `contact_read` rate limit as the contact panel on worker
  profiles (300 reads per account per hour). Purchases are not rate-limited.
- Phone numbers are read live and never cached.
- Workers whose profiles have been hidden (`is_listed = false`) still appear in
  the customer's contacts and purchases — access is permanent.

## Name changes

`updateFullName` (server action) validates the name (same rules as sign-up:
required, ≤80 characters) and updates only the `full_name` column in
`profiles`. RLS restricts the row to the caller's own profile, so role changes
are impossible through this path.
