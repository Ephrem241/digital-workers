import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth";
import { ROUTES } from "@/lib/constants";

/**
 * Old Supabase Auth email links landed here. Clerk verifies email inside its
 * own sign up screen, so send old links to log in, keeping a safe `next`.
 */
export function GET(request: NextRequest) {
  const next = safeNextPath(request.nextUrl.searchParams.get("next"));
  return NextResponse.redirect(new URL(ROUTES.loginThen(next), request.url));
}
