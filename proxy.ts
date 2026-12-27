import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { afterLoginPath, isGuestOnlyPath, isProtectedPath } from "@/lib/auth";

/**
 * Runs before every page request. With Clerk keys set it lets Clerk read the
 * session, then makes an optimistic redirect: signed-out visitors away from
 * /account and /admin, signed-in customers away from exactly /login and
 * /signup (never Clerk's own sub steps such as /signup/verify-email-address).
 *
 * This is a convenience, not the protection. Pages re-check the user on the
 * server and the database enforces access with RLS.
 */
const withClerk = clerkMiddleware(async (auth, request) => {
  const { isAuthenticated } = await auth();
  const { pathname, search } = request.nextUrl;

  if (!isAuthenticated && isProtectedPath(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(`${pathname}${search}`)}`;
    return NextResponse.redirect(url);
  }

  if (isAuthenticated && isGuestOnlyPath(pathname)) {
    const target = afterLoginPath(request.nextUrl.searchParams.get("next"));
    return NextResponse.redirect(new URL(target, request.url));
  }
});

export async function proxy(request: NextRequest, event: NextFetchEvent) {
  // Clerk throws without its keys; the site then runs with accounts off.
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || !process.env.CLERK_SECRET_KEY) {
    return NextResponse.next();
  }
  return withClerk(request, event);
}

export const config = {
  matcher: [
    // Every request except static files, images and the favicon.
    "/((?!_next/static|_next/image|favicon.ico|fonts/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff2?)$).*)",
  ],
};
