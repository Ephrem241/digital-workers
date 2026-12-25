/**
 * Clerk webhook: keeps `profiles` (email, first name) in step with Clerk, and
 * records admins' sign-ins and sign-outs in the audit log (spec 0017).
 * Deploy with verify_jwt = false; the Svix signature on the raw body is the
 * only check (default 5 minute timestamp tolerance blocks replays). The
 * database decides ordering and soft delete (`sync_clerk_user`, spec 0004).
 *
 * Responses: 400 bad or stale signature, 200 for handled and ignored events,
 * 500 on a database error so Clerk retries.
 */
import { Webhook } from "npm:svix@2.11.2";
import { sessionArgsFromEvent } from "../_shared/clerk-session.ts";
import { syncArgsFromEvent } from "../_shared/clerk-user.ts";
import { json, serviceClient } from "../_shared/http.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const secret = Deno.env.get("CLERK_WEBHOOK_SIGNING_SECRET");
  if (!secret) {
    console.error("CLERK_WEBHOOK_SIGNING_SECRET is not set");
    return json({ error: "not_configured" }, 500);
  }

  const body = await req.text();
  try {
    new Webhook(secret).verify(body, {
      "svix-id": req.headers.get("svix-id") ?? "",
      "svix-timestamp": req.headers.get("svix-timestamp") ?? "",
      "svix-signature": req.headers.get("svix-signature") ?? "",
    });
  } catch {
    return json({ error: "invalid_signature" }, 400);
  }

  let event: unknown;
  try {
    event = JSON.parse(body);
  } catch {
    return json({ error: "invalid_body" }, 400);
  }

  // The message id is the same in every retry, so the database records it once.
  const session = sessionArgsFromEvent(event, req.headers.get("svix-id") ?? "");
  if (session) {
    const { error } = await serviceClient().rpc("record_admin_session", session);
    if (error) {
      console.error("record_admin_session failed", error.code);
      return json({ error: "database" }, 500);
    }
    return json({ ok: true });
  }

  const args = syncArgsFromEvent(event);
  if (!args) return json({ ok: true, ignored: true });

  const { error } = await serviceClient().rpc("sync_clerk_user", args);
  if (error) {
    // Log the code only: never the payload (it holds personal data).
    console.error("sync_clerk_user failed", error.code);
    return json({ error: "database" }, 500);
  }
  return json({ ok: true });
});
