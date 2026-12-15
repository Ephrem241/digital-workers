import { NextResponse, type NextRequest } from "next/server";
import { ROUTES } from "@/lib/constants";

/** Old link: Clerk's sign in screen has "Forgot password?" built in. */
export function GET(request: NextRequest) {
  return NextResponse.redirect(new URL(ROUTES.login, request.url));
}
