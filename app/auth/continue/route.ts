import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_AFTER_LOGIN } from "@/lib/auth";
import { ROUTES } from "@/lib/constants";
import { getAdminAccess } from "@/lib/services/admin";

/**
 * Where sign in lands when no return path was given: admins go to the admin
 * dashboard, everyone else to their account. The role is read live from
 * Postgres. This only picks a page; /admin checks the role again itself, and
 * /account sends signed-out visitors to log in.
 */
export async function GET(request: NextRequest) {
  const access = await getAdminAccess();
  const target = access ? ROUTES.admin : DEFAULT_AFTER_LOGIN;
  const response = NextResponse.redirect(new URL(target, request.url));
  response.headers.set("Cache-Control", "no-store");
  return response;
}
