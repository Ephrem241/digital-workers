/**
 * Payment provider webhooks: POST /payment-webhook/<provider code>.
 * Deploy with verify_jwt = false; the provider's signature on the raw body is
 * the only check on who is calling. Do not deploy it while the registry is
 * empty: no provider has been chosen (spec 0014).
 *
 * Responses: 404 unknown provider, 400 bad signature, 413 too large, 200 for
 * handled and repeated events, 500 so the provider sends it again.
 * Never log a body: it holds personal data.
 */
import { json, serviceClient } from "../_shared/http.ts";
import { handleWebhook, MAX_BODY_BYTES } from "../_shared/payments/process.ts";
import { findProvider } from "../_shared/payments/registry.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const code = new URL(req.url).pathname.split("/").filter(Boolean).at(-1) ?? "";
  const provider = findProvider(code);
  if (!provider) return json({ error: "unknown_provider" }, 404);
  // Before reading it. handleWebhook measures the body itself too.
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return json({ error: "too_large" }, 413);

  const reply = await handleWebhook(serviceClient(), provider, await req.text(), req.headers);
  return json(reply.body, reply.status);
});
