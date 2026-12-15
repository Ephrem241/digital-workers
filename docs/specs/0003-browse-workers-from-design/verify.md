# Verify: Browse Workers page from the design · spec 0003 · updated 2026-12-15
_Steps derived from spec 0003's Verification section. `/check verify` runs these; `/test` locks the durable ones._
_The spec has no numbered acceptance criteria, so each step names the Verification bullet it covers (V1 to V10, in order)._

## UI / manual
- [x] Open `/browse` with no params → every public worker, 12 per page; the category counts add up to the "Showing … of N" total → V1
- [x] Tick Nannies and Drivers, Apply Filters → URL has `category=nannies&category=drivers`; results are the union; two chips; removing one chip keeps the other → V2
- [x] Experience 5+ → only workers with at least 5 years; Availability Live-in → only live-in; combine with a location, Verified only and a search → counts change to match, ticked categories keep their numbers → V3
- [x] Click a landing-page category card and a header menu category → `/browse?category=<slug>` shows that category ticked → V4
- [x] Open `/browse?category=bogus&exp=7&availability=x&view=y&sort=z` → default results, no error; `page=99` shows the last page → V5
- [ ] Change "Sort by" → page reloads sorted, filters kept, back to page 1. With JavaScript off, an Apply button appears and works → V6
- [x] Switch to list view → URL gets `view=list`, filters and page kept; list cards from 640 px up, mobile cards below → V7
- [ ] Signed out, as a customer and as an admin → the same public workers; hidden, rejected and suspended workers never appear or count; no phone number in the page HTML or RPC output → V8
- [x] Keyboard only: filters, checkboxes, sort, view toggle, cards, pagination all reachable with visible focus; the phone "Filter Results" disclosure opens with Enter and Space → V9
- [x] At 375, 768, 1024 and 1440 px → no horizontal scroll; touch targets at least 44 px on touch screens; compare with `design/pc/Digital Workers Marketplace Dashboard.png` → V9
- [x] Without Supabase variables (demo mode) → filters and counts work on demo data, Demo badges and note shown → V10

## Commands
- [x] `npm run lint` → no problems → V10
- [x] `npx tsc --noEmit` → no errors → V10
- [x] `npm test` → all pass (134 at build time) → V10
- [x] `npm run build` → succeeds against the hosted database (needs migration 0008 applied) → V10
- [x] As `anon` in SQL: `select max(total_count) from search_public_workers()` equals `select sum(worker_count) from public_worker_category_counts()` → V1, V8

## Last run
2026-12-15, `/check verify`: FAIL. V6 fails with JavaScript off (results stream inside `<Suspense>`, so without JavaScript only the skeleton shows; this predates spec 0003). V8 blocked for a signed in admin in the browser (no admin credentials); customer and signed out access passed.

## Coverage
- V1 counts add up · V2 multi-category · V3 experience/availability/combined · V4 old links · V5 bad params · V6 sort · V7 view toggle · V8 access and no phone numbers · V9 keyboard and layout · V10 demo mode and checks
