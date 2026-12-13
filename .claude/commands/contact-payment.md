---
description: Plan the production contact-unlock payment flow with the chosen Ethiopian payment provider.
argument-hint: <payment provider, e.g. Chapa or Telebirr>
---

Plan a production-ready contact unlock payment flow for Digital Workers using:
$ARGUMENTS

If no provider is named, stop and ask me which one. Don't pick one yourself.

The flow follows section 7 of AGENTS.md exactly:
1. The customer opens a worker and taps Unlock Contact (signing in first if
   needed, then returning to the same worker).
2. The server works out the price from the worker's current price, in santim,
   and stores it on a `payments` row. Never take the amount from the browser
   or app.
3. The provider handles payment.
4. The server confirms success with the provider (webhook and/or verify API),
   never from a redirect or the client.
5. Only then does it create the `contact_purchases` row, in the same
   transaction that marks the payment paid. The webhook is idempotent.
6. The customer sees the phone number, read live through RLS.

Before building anything:
- Research the provider's current docs: test vs live mode, checkout or
  payment links, webhooks and signature checks, the verify API, refunds,
  fees and settlement in ETB.
- Research the current App Store and Google Play rules for paying to unlock
  something inside a mobile app, and tell me whether the app can use this
  provider or must use in-app purchase.
- Explain the private data we store (payments, purchases, provider
  references) and its RLS, and what the receipt, admin alert and
  reconciliation jobs put in the outbox.
- Cover failure cases: paid but the webhook is late, paid twice, cancelled,
  webhook replayed, refund (refunds don't remove access until I decide
  otherwise).

Give me the architecture and the plan (`docs/specs/TEMPLATE.md`) before
building anything, then stop for my approval.
