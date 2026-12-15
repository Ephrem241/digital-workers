import "server-only";

/**
 * Clerk is configured when both its public and secret keys are set. Without
 * them the site still runs: the account pages say accounts aren't available
 * yet, and the proxy and layout skip Clerk entirely (Clerk would throw).
 *
 * Server only, because it reads CLERK_SECRET_KEY. Pass the result down as a
 * prop when a client component needs it.
 */
export function isClerkConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY);
}
