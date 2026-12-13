---
description: Add or change an AI decision (Claude Haiku 5.5 through the AI SDK, structured output, confidence labels, safe fallback).
argument-hint: <the decision, e.g. "map a free-text search to a category and location">
---

Add or change this AI decision in Digital Workers: $ARGUMENTS

Follow "AI decisions" in AGENTS.md (section 3). Write the plan first
(`docs/specs/TEMPLATE.md`) and wait for my approval before writing code.

1. **Read the docs first.** Read the current AI SDK documentation on
   structured output and the Anthropic provider (`@ai-sdk/anthropic`),
   checking the installed `ai` version in `package.json`. The structured
   output API has changed between major versions, so don't write it from
   memory.

2. **Keep the decision in one place.** The decision lives in one function in
   `lib/ai/` (or one Edge Function if the mobile app needs it), next to the
   options it chooses from. The options are defined in code or read from the
   database (for example the real category list), never invented by the
   model.

3. **Structured output.** The model returns an object validated against a
   Zod schema: the chosen option (an enum of the allowed options) plus
   `confidence: "low" | "medium" | "high"`. No probabilities. If any old
   code used probability thresholds, retune them to these labels and list
   the old and new rule side by side in the plan.

4. **Fallback.** If the response fails the schema, errors, times out, or
   comes back with `confidence: "low"`, use the same fallback: the normal
   non-AI path (plain filters and the search box as typed). Never show the
   customer an error because the AI failed. `medium` is used, but the
   customer can see and change what was picked.

5. **Limits.** The model chooses between candidates our code found; code
   parses prices, numbers and places. The model never sees phone numbers,
   payment data or customer personal data, and never decides access, prices
   or payment status. It never generates text shown to customers unless I
   approve that separately.

6. **Test it.** Run a set of realistic inputs (saved in the spec, including
   Amharic or mixed-language inputs if relevant), list every result, and
   when changing an existing decision list every result that changed and
   why.

7. **Update AGENTS.md** ("AI decisions" in section 3): the model, how outputs
   are validated, the fallback, and where the key lives. Ask me before
   changing anything else.
