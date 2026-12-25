# 0015 · Admin reports and analytics

**Date**: 2026-12-25
**Status**: Done

## Goal
A Finance Admin or Super Admin sees how revenue, workers, customers,
categories and payments perform over any period, filters the figures, and
exports them as PDF, Excel or CSV. Every figure comes from the database.

Design: `design/pc/Digital Workers Analytics Dashboard.png`.

## Decisions

User choices (2026-12-25):
- **Count worker profile views in our database.** One anonymous count per
  worker per day, with no visitor identity. Figures start the day it goes live.
- **Reports need the `finance` permission**, so Finance Admin and Super Admin.
  The Admin role still sees no money. Finance Admin now sees worker names in
  rankings and customer totals here, never contact details.
- **Two new packages:** `pdfkit` (PDF) and `write-excel-file` (Excel), used on
  the server only. An open-licence Ethiopic font makes Amharic names print.
- **An earlier report is rebuilt with current data.** We store its type,
  filters and format, not the file, so figures can differ after a refund.

From the task and AGENTS.md:
- **Supabase is the backend.** Figures and access are Postgres functions.
- **Revenue keeps its one definition:** `succeeded`, `live` payments, by the
  day paid (spec 0010). A refunded payment leaves every total.
- **Exports are audited**, and follow the filters and the permission.

Defaults picked:
- **Purchases are counted from `contact_purchases`**, not from payments.
  Reason: a customer who pays twice for one contact is one purchase and an
  open payment issue.
- **Days are Ethiopian time (`Africa/Addis_Ababa`), Gregorian calendar.** Weeks
  start on Monday. The period before has the same number of days.
- **Change shows only when the earlier figure was not zero.**
- **Views are counted by the browser after the page opens.** Reason: Next.js
  can run page code while prefetching, which would count links nobody opened.
- **One view per worker per browser tab session.** Admins, demo workers and
  known bots are not counted. Someone determined can still inflate a public
  counter, so views never affect money, ranking or anything customers see.
- **Favourites are current saves made in the period.** A removed save leaves
  no record, and the page says so.
- **A worker counts in their current category and location.** We hold no
  history of either. Deleted workers are "Other".
- **No charting package, notification bell or provider logos**, as in specs
  0010 and 0014.
- **Nothing is precomputed or cached.** Summary tables come only if the page is
  measured to be slow.

## Figures

| Figure | Definition |
|---|---|
| Total revenue | Sum of `private.revenue_payments` in the period |
| Contact purchases | Rows of `private.paid_purchases` in the period |
| Average purchase value | Sum of those purchases' prices ÷ their number; "–" with none |
| New customers | Customer profiles created in the period, not deleted |
| New workers | Workers created in the period |
| Purchase conversion | Purchases ÷ profile views. Both count only from the first day views were recorded; "–" with no views |
| Contact unlock conversion | The same, per worker, category or location |
| Active customers | Saved a worker (still saved), started a live payment or bought in the period |
| Returning customers | Bought in the period and also before it |
| Purchase frequency | Purchases ÷ buyers, and how many bought 1, 2, 3, 4 or 5+ |
| Customer retention | Of the buyers in the period before, the share who bought again in this one; "–" with none |
| Payment counts | Live payments by the day they started. "Successful" includes payments refunded later (spec 0014) |
| Payment success rate | Successful ÷ (successful + failed + cancelled) (spec 0014) |
| Confirmed payment amount | Total revenue |

Deleted customer accounts are left out of customer figures, but their payments
stay in revenue.

### Which filter changes what

| Filter | Applies to |
|---|---|
| Dates, step | Everything |
| Category, location | Revenue, purchases, new workers, views, favourites, payments |
| Provider | Revenue, purchases, payments |
| Payment status | Only the transactions table of the Payments report |
| Report type | The tab |

- New customers and registration growth have no worker, so category, location
  and provider cannot change them. Their panels then say "Not affected by these
  filters".
- Views have no provider. With a provider chosen, conversion shows "–" and why.
- Status never changes revenue: only successful payments count.

## Out of scope
- Any payment provider work. Revenue is zero until a provider is live.
- Scheduled or emailed reports, stored files, custom report builders.
- Opening Reports to the Admin role; customer-level reports or names.
- Views from before launch, unique visitors, traffic sources, Google Analytics.
- Showing view counts to customers. The mobile app, and the Settings page.

## Data and security

Migration `supabase/migrations/0019_admin_reports.sql`. Never edit 0001 to 0018.

### Tables
**`private.worker_view_days`**: `worker_id` (references `workers`, on delete
cascade), `day` date, `views` integer (at least 1), primary key
`(worker_id, day)`. RLS on, no policies, all grants revoked, including
`service_role`. Only the functions below reach it.

`private.revenue_payments` and `private.paid_purchases` gain columns at the end
(customer, worker, provider and price as needed). Existing readers do not change.

### Functions
All are `security definer` with an empty `search_path`. The admin ones check
`has_admin_permission('finance')` first and are granted to `authenticated` only.
None returns an email, phone number or customer name.

| Function | Job |
|---|---|
| `record_worker_view(p_worker_id)` | `anon` and `authenticated`. Adds one view today for a public worker (listed, verified, active category). Does nothing for an admin or any other worker, and never says which |
| `admin_report(p_report, p_from, p_to, p_bucket, p_category, p_location, p_provider)` | JSON for `overview`, `revenue`, `workers`, `customers`, `categories` or `payments`: figures, the period before, series and small rankings |
| `admin_report_workers(<filters>, p_sort, p_limit, p_offset)` | One page of workers: name, profession, category, location, views, favourites, purchases, revenue, conversion |
| `admin_report_payments(<filters>, p_status, p_limit, p_offset)` | One page of live payments: date, reference, worker, provider, amount, status |
| `admin_export_report(p_report, <filters>, p_status, p_format)` | All rows and figures as one JSON value, and the audit event |
| `admin_list_report_exports(p_limit, p_offset)` | Earlier exports: type, filters, format, rows, who and when |

- Each report has its own private function; `admin_report` checks the input and
  calls one. Lists and exports share the same private query, so a file always
  matches the screen.
- Dates and steps follow the existing rules: at most 400 points.
- **Worker sort:** `revenue` (default), `purchases`, `views`, `favourites`.
  Ties are ordered by id, so pages never repeat a row.
- **Category report:** every category, including inactive ones and those with
  nothing sold.

### Exports
- At most 5,000 rows (`DW017`) and 10 an hour per admin (`PT429`), as today.
- Audit kind `report_exported` in area `finance`: report, format, row count,
  filters as codes and exact dates. No names.
- A second download of an old report is a new export: checked, limited, logged.
- Files hold worker names but no customer names.

### Indexes
- `private.worker_view_days (day)`
- `public.saved_workers (created_at)`
- `private.audit_events (occurred_at desc, id desc) where kind = 'report_exported'`

Payments, purchases, profiles and workers already have the date indexes needed.

### Caching, queue and secrets
- Nothing is cached. No outbox job, secret or environment variable.
- Exports run in the request, because the row limit keeps them short.

### Packages
- `pdfkit` 0.21.0 and `write-excel-file` 4.1.23, pinned to exact versions, plus
  `@types/pdfkit` for development only (pdfkit ships no types).
- `next.config.ts`: `pdfkit` in `serverExternalPackages`, and the PDF fonts in
  `outputFileTracingIncludes` for the export route. Without the second, the
  fonts could be missing on Vercel.

## Design
Inside the existing admin shell, on `admin-background`. Colours, radii and
shadows come from section 4 of AGENTS.md. **No new token is expected.** Sizes are
estimates from the image.

### `/admin/reports`
1. **Heading:** `ChartColumn` in green, "Reports & Analytics" (`text-h1`), "Gain
   insights into your business performance and growth." Right: the existing
   range picker with custom dates (default last 30 days) and a green **Export
   Report** button (`Download`) that opens a menu: PDF, Excel, CSV.
2. **Tabs (report type):** Overview, Revenue, Workers, Customers, Categories,
   Payments. They are links, and scroll sideways inside their own bar on phones.
3. **Filters:** Category, Location, Provider, plus Payment status on Payments,
   and Clear Filters. A plain GET form that works without JavaScript.
4. **The chosen report**, below.

Report, period, step, filters, sort and page live in the URL. Changing a filter
returns to page 1. The menu's **Reports** item becomes a link, and so does
"Generate Reports" on the dashboard.

**Overview** (the image):
- Six cards (3 per row from 1024 px, 2 below, 1 under 480 px): Total Revenue
  (`Wallet`, green), Contact Purchases (`ShoppingCart`, info), New Customers
  (`UsersRound`, green), New Workers (`UserRoundPlus`, navy), Average Purchase
  Value (`Receipt`, accent), Purchase Conversion (`Percent`, green). Each has the
  value, "↑ 20% vs previous period", and a sparkline where there is a series.
- Revenue Overview (left, about 5/8): tabs Revenue, Transactions, Customers, and
  the Day, Week, Month, Year step.
- Sales by Category (right, about 3/8): the existing donut, top three and Other.
- Top Performing Workers: three by revenue, with rank, photo, name, profession,
  amount, share and a green bar.
- Payment Provider Performance: name, share of successful payments and a bar.
- Recent Reports: the last three exports with date and Download, and "View All".

**Revenue:** revenue, growth, the period before, average purchase value; the
chart by step; a table of each step with revenue, purchases and the change from
the step before.

**Workers:** three short lists (Most Purchased, Most Viewed, Most Favorited),
popular categories, location performance (views, purchases, revenue,
conversion), then the full worker table with sorting and pages. Says "Profile
views counted since 28 December 2026".

**Customers:** registrations over time with growth; cards for active, returning,
purchase frequency and retention; a bar list of customers by number of
purchases. Each card explains its definition in one line.

**Categories:** revenue bars, and a table with revenue, share, purchases, views,
conversion and change, for every category.

**Payments:** successful, failed, cancelled and pending counts; confirmed
amount; success rate over time; provider table (payments, successful, success
rate, amount); then transactions with pages, linked to `/admin/payments/[id]`.

### `/admin/reports/history`
All earlier exports, 20 per page: report, period, filters, format, who, when and
Download. A note says "Downloads use current data, so figures can differ from
the first file."

### Files
- **PDF:** A4, landscape for wide tables. Logo and name, report title, period,
  filters, time created, figures, table with a repeated header, page numbers.
  No charts.
- **Excel:** a Summary sheet and a Data sheet. Amounts, dates and percentages are
  real numbers, so they can be summed. Names are always text, never formulas.
- **CSV:** the data table, through the existing `lib/csv.ts`.
- Amounts are in ETB, with the currency in the heading.
- Name: `digital-workers-revenue-2026-11-26-to-2026-12-25.pdf`.

### States
- **Loading:** skeletons shaped like each report. **Export:** button shows
  "Preparing…", then the existing toast.
- **Empty:** "No revenue in this period", "No profile views counted yet", "No
  reports exported yet", "Nothing matches these filters" with Clear Filters.
- **Error:** the existing "Could not load this page". The report, the tables and
  Recent Reports load separately, so one can fail alone.
- **No permission:** `/admin/no-access`.
- Charts keep keyboard control, a data table and reduced motion. Bars and slices
  always carry text.

### Differences from the image
- Six cards, as the task lists, not four. Total Transactions moves to the chart
  and the Payments report.
- Tabs and filters are added.
- No bell, provider logos or logout change; pill buttons (section 4).
- Recent Reports lists real exports only.

Check at 375, 768, 1024 and 1440 px.

## Steps

### 0. Branch and packages
Create `feat/admin-reports` from `feat/admin-transactions-dashboard`, which this
builds on. Install the packages at the exact versions above.

### 1. Migration and database tests
Load the `supabase` and `supabase-postgres-best-practices` skills. Write 0019 and
`supabase/tests/admin_reports_0019.sql` in the style of
`admin_transactions_0018.sql`: fixtures dated in 2001, one transaction that rolls
back. Run the migrations and every test file in PGlite from a temporary folder,
with the test files split over parallel processes. Done: every check is
`ok = true`.

### 2. Counting views
`app/workers/[id]/view/route.ts` (POST): checks the origin and the worker id,
skips bots, calls `record_worker_view`, always answers 204. A small client
component on the profile page sends it once after the page opens, guarded by
`sessionStorage`. A failure is silent and never delays the page.

### 3. App logic and reads
`lib/admin-reports.ts` (pure, tested): filters, URLs, mappers, rates, labels and
table columns shared by the screen and the files. Reuse `lib/admin-dashboard.ts`
for periods and axes. Add reads to `lib/services/admin.ts` and the audit label to
`lib/admin-activity.ts`. All text goes in `lib/constants.ts`.

### 4. Overview
Page, tabs, filters, cards, chart, donut and panels. Reuse `TrendChart`,
`DonutChart`, `Sparkline`, `RangePicker` and `Pagination`. Add one reusable
`BarList` in `components/admin/charts/`. Turn on the menu and dashboard links.

### 5. The other five reports
As above, with their tables and pages.

### 6. Exports and history
`app/admin/reports/export/route.ts` (POST), with the same origin, permission and
`no-store` rules as the payments export. Builders in `lib/exports/` take plain
data, so they can be tested. Make the existing export button's download logic
shared. Add the fonts (Manrope and Noto Sans Ethiopic, SIL Open Font Licence)
with their licence files. Then the history page.

### 7. Docs and checks
Update `docs/admin.md`, `docs/public-data.md` (view counting) and
`docs/architecture.md` (view table, packages). Add demo versions of each report
under `/design-system/admin`, with marked demo data. Run the verification.

## Verification
- **SQL, access:** every function as signed out, customer, Admin, Finance Admin
  and Super Admin. Only the last two read or export. Nobody reads the view table
  directly.
- **SQL, revenue:** pending, failed, cancelled, refunded and test payments are
  left out. A payment made twice adds one purchase. Day, week, month and year
  totals each add up to the period total.
- **SQL, dates:** payments just before and after midnight in Ethiopia; one-day,
  leap-year and empty periods; the period before; more than 400 points refused.
- **SQL, filters:** each one alone and combined; the parts of a report add up to
  its total; status never changes revenue.
- **SQL, workers and categories:** rankings, ties, pages without repeats, zero
  categories, a deleted worker in "Other".
- **SQL, customers:** active, returning, frequency and retention against known
  fixtures; no division by zero; a deleted account.
- **SQL, views:** counts for a public worker only; hidden, unverified and unknown
  workers and admins add nothing; conversion ignores days before counting began.
- **SQL, exports:** row and hourly limits, one audit event without names.
- **SQL, speed:** `explain analyze` on about 100,000 payments and 100,000 view
  rows. Each report should finish within 1 second; if not, fix the query first.
- **Unit tests:** filters, mappers, rates, file names. Excel and CSV files are
  read back and compared with the screen's rows; a name starting with `=` stays
  text. A PDF with Amharic text and several pages is opened and looked at.
- **Browser:** the demo reports at every width, by keyboard, with reduced motion
  and no sideways scrolling, compared with the image. Opening a profile sends one
  view, hovering a link sends none. As a Finance Admin: filter, change tab, export
  all three formats and download an old one. As an Admin: the page is refused.
- `npm run lint`, `npx tsc --noEmit`, `npm test`, run together, then
  `npm run build`.

**Not provable now:** revenue from a real provider.

**Going live:** apply 0019, then deploy the website. Views count from that
deploy. Afterwards, `report_exported` events in the audit log show which reports
are used, and by whom.

## AGENTS.md updates
- Section 6: Reports need `finance`; customer figures there are totals only.
- Section 7: purchases are counted from `contact_purchases`, never from
  payments.
- Section 8: profile views are anonymous daily counts, sent by the browser, and
  never affect money or public ranking.
- Section 8: exports are built on the server and logged; files are not stored.
- Section 3: `pdfkit` and `write-excel-file` are the export packages.

## Result
Built on 2026-12-25 on `feat/admin-reports`, merged and deployed the same day.
Migration 0019 was then applied to the live database. There, all six reports run
for a finance admin and a super admin, and are refused for an admin, a customer
and a signed-out visitor.

**Checked**
- SQL: 1,386 of 1,386 checks pass on all migrations in PGlite (200 are new, in
  `admin_reports_0019.sql`).
- `npm test`: 266 of 266. Lint, type check and build pass. The build includes
  the PDF fonts.
- Browser, with demo data: all six reports, the empty state and the history at
  375, 768, 1024 and 1440 px, without sideways scrolling. Filters, tabs and
  Clear Filters; the export menu by keyboard. With reduced motion nothing moves.
- Signed out: the page goes to the login page, and an export shows "Your session
  ended".
- Profile views: hovering a link sends none, opening sends one, a reload sends
  no more.
- A four page PDF with Amharic text was looked at. 5,000 rows take 2.6 s as PDF
  and 1.3 s as Excel.

**Speed**, in PGlite with 100,000 payments and 120,480 view rows, for 12 months:
every report takes under 1 s except customers, 1.34 s. For 30 days each takes
about 0.5 s or less. Real Postgres was not measured.

**Not checked**
- The real pages and downloads while signed in as a Finance Admin or an Admin.
  The database rules behind them are tested.
- Revenue from a real provider.

**Differences from the plan**
- `admin_report_filters()` was added. Finance cannot read hidden categories or
  worker locations directly, and the filters need both.
