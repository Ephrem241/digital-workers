---
description: Start a new Digital Workers feature: research, explain, ask, then plan. No code.
argument-hint: <feature description>
---

I want to add this feature to Digital Workers: $ARGUMENTS

Do not write or change any app code in this step.

1. Read AGENTS.md, then inspect the parts of the project this feature
   touches: routes, components, `lib/services/`, Supabase migrations, RLS
   policies and Edge Functions. Open an earlier spec in `docs/specs/` only if
   this feature builds directly on it.

2. Research the current documentation for anything this feature uses that
   may have changed (Next.js in `node_modules/next/dist/docs/`, Supabase,
   Cloudflare R2, Expo for the installed SDK, and any payment provider once
   chosen). Load a matching skill if one exists. Don't rely on memory for
   version-specific APIs.

3. Explain, briefly and in plain words:
   - what problem this feature solves, and for whom (customer or admin);
   - what data it needs;
   - where that data should live, following "Who owns what" in AGENTS.md
     (Postgres table, R2, or not stored at all);
   - whether we need any new service or dependency;
   - the trade-offs if we do (cost, lock-in, work to maintain, and what we
     could do without it);
   - security and privacy concerns: RLS, who may read what, phone numbers,
     payments, worker personal data and consent, secrets;
   - how we will measure whether the feature worked. No analytics tool is
     chosen yet, so prefer measures we can read from our own database, and
     say if a measure would need a new tool.

4. Ask me the important questions in the question panel: two to four options
   each, recommended option first, batched into one round. Only ask what
   changes the plan; pick sensible defaults for the rest and list them.

5. After I answer, write the plan by copying `docs/specs/TEMPLATE.md` to
   `docs/specs/NNNN-feature-name.md` (next number), with
   `**Status**: Proposed`. Then stop and ask me to approve it or request
   changes. Write no app code until I approve.
