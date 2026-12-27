import "server-only";
import { headers } from "next/headers";
import { after, connection } from "next/server";
import { auditedAction, failureFrom } from "@/lib/audit-actions";
import { CLIENT_HEADER, clientIp, signClient } from "@/lib/audit-client";
import { createClient } from "./server";

/**
 * The per-request client for admin pages and actions (spec 0017): the same
 * rights as `createClient`, plus two things for the audit log. Every request
 * carries the admin's signed IP address, and a refused admin action is
 * reported after the response. Being part of the client, no action can forget.
 */
export async function createAdminClient(userId: string) {
  // The signature holds the current time, so it is only ever made for a real request.
  await connection();
  const h = await headers();
  const client = signClient(
    { userId, ip: clientIp(h), userAgent: h.get("user-agent") },
    new Date(),
    process.env.AUDIT_SIGNING_SECRET,
  );
  return createClient({ headers: { [CLIENT_HEADER]: client }, fetch: reportingFetch });
}

const reportingFetch: typeof fetch = async (input, init) => {
  const response = await fetch(input, init);
  if (response.ok) return response;
  const url = input instanceof Request ? input.url : String(input);
  const action = auditedAction(url, init?.method ?? "GET");
  // 401: the session ended, so nobody could sign the report either.
  if (action && response.status !== 401) {
    const args = failureFrom(action, init?.body, await response.clone().text().catch(() => ""));
    const sent = new Headers(init?.headers);
    const report = new Headers({ "Content-Type": "application/json" });
    for (const name of ["authorization", "apikey", CLIENT_HEADER]) {
      const value = sent.get(name);
      if (value) report.set(name, value);
    }
    after(async () => {
      try {
        const answer = await fetch(new URL("/rest/v1/rpc/admin_record_failure", url), {
          method: "POST",
          headers: report,
          body: JSON.stringify(args),
        });
        if (!answer.ok) console.error("audit: failure not recorded", action, answer.status);
      } catch {
        console.error("audit: failure not recorded", action);
      }
    });
  }
  return response;
};
