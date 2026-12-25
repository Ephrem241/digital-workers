/**
 * The signed `x-dw-client` header (spec 0017): the IP address and browser of
 * an admin's request, so the audit log can tell them from the address of our
 * own server. The database checks the signature (`private.signed_client`),
 * the user and the age. No Next.js imports, so it can be unit-tested.
 */
import { createHmac } from "node:crypto";
import { isIP } from "node:net";

export const CLIENT_HEADER = "x-dw-client";
/** What the header says when nothing can be signed. The database then stores no address, never our server's. */
export const UNSIGNED_CLIENT = "none";
/** The database refuses a shorter secret. */
export const MIN_SECRET_LENGTH = 32;

/** The visitor's address. Vercel overwrites x-forwarded-for, so a visitor cannot choose it there. */
export function clientIp(headers: Pick<Headers, "get">): string | null {
  const first = headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  return isIP(first) ? first : null;
}

export function signClient(
  client: { userId: string; ip: string | null; userAgent: string | null },
  now: Date,
  secret: string | undefined,
): string {
  if (!secret || secret.length < MIN_SECRET_LENGTH) return UNSIGNED_CLIENT;
  const body = Buffer.from(
    JSON.stringify({
      t: Math.floor(now.getTime() / 1000),
      u: client.userId,
      ip: client.ip,
      ua: client.userAgent?.slice(0, 300) ?? null,
    }),
  ).toString("base64");
  return `${body}.${createHmac("sha256", secret).update(body).digest("hex")}`;
}
