# NNNN · Feature name

**Date**: YYYY-MM-DD
**Status**: Proposed

<!-- Copy to docs/specs/NNNN-feature-name.md (next number, four digits).
     Status: Proposed → Accepted (the user approved it) → Done.
     Write no app code while it is Proposed. -->

## Goal
What the customer or admin can do when this is done, in one or two sentences.

## Decisions
The choices this relies on, including answers to questions and defaults
picked. One line each, with the reason.

## Out of scope
What this plan deliberately leaves out.

## Data and security
Leave out for a change with no data or access impact. Otherwise list:
- Tables and columns added or changed, as numbered migrations.
- RLS policies for each new table (in the same migration).
- Indexes for each new filter or sort on a growing table.
- Postgres functions and Edge Functions, and who may call them.
- What may be cached and how stale it may be. Phone numbers, purchases,
  payments and per-customer data are never cached.
- What goes to the outbox instead of running in the request.
- Secrets or environment variables needed (names only).

## Design
UI features only. The elements, states (loading, error, empty), tokens from
section 4 of AGENTS.md, proposed new tokens, and assets, described well
enough to build without the image. Note the breakpoints to check: 375, 768,
1024 and 1440 px.

## Steps
### 1. Step title
A full prompt for this step: the files and context it needs and what done
looks like. Each step leaves the app working, and lint, type check and tests
pass after it.

## Verification
The flows to run, the cases to try, and the checks to pass, ending with an
end-to-end check of the feature. Include:
- access tested as a customer, as an admin and signed out, where data is
  involved;
- for phone numbers, payments or purchases: not paid, paid twice, and
  someone else's purchase;
- lint, type check, tests and build.

## AGENTS.md updates
Any decision later features must respect, and the section it belongs in.
Note rules this replaces. Write "None" if nothing.

## Result
Added at close-out: what shipped, what differs from the plan, and anything
left for later.
