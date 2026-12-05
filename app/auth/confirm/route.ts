import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth";
import { ROUTES } from "@/lib/constants";
import { createClient } from "@/lib/supabase/server";

const OTP_TYPES: readonly EmailOtpType[] = ["signup", "invite", "magiclink", "recovery", "email_change", "email"];

/**
 * Landing point for links in Supabase Auth emails (signup confirmation,
 * password reset). Accepts either form Supabase can send:
 *   ?token_hash=…&type=…   (recommended email templates, see docs/auth.md;
 *                           works even if the email is opened on another device)
 *   ?code=…                (default PKCE redirect; same browser only)
 * On success the session cookie is set and the customer goes to `next`.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  const code = params.get("code");
  const next = safeNextPath(params.get("next"));

  const supabase = await createClient();
  let ok = false;

  if (supabase && tokenHash && type && OTP_TYPES.includes(type)) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    ok = !error;
  } else if (supabase && code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  }

  const target = ok ? next : `${ROUTES.login}?error=link`;
  return NextResponse.redirect(new URL(target, request.url));
}
