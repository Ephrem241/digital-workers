/**
 * Did this request come from a page of this site? Browsers always send Origin
 * with a POST, so a missing or different one is refused. Server Actions have
 * this check built in; Route Handlers do not.
 */
export function isSameOrigin(headers: Pick<Headers, "get">): boolean {
  const origin = headers.get("origin");
  // Behind a proxy the public host is in x-forwarded-host. Browsers cannot set either header.
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
