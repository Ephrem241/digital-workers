import { NextResponse, type NextRequest } from "next/server";
import { ROUTES } from "@/lib/constants";

/** Passwords are managed by Clerk on the security page. */
export function GET(request: NextRequest) {
  return NextResponse.redirect(new URL(ROUTES.accountSecurity, request.url));
}
