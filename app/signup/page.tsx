import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/coming-soon";
import { COMING_SOON_TEXT } from "@/lib/constants";

export const metadata: Metadata = { title: COMING_SOON_TEXT.pages.signup.title };

// Placeholder until authentication (build step 4) is implemented.
export default function SignupPage() {
  return <ComingSoon page="signup" />;
}
