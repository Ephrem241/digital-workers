import type { Metadata } from "next";
import localFont from "next/font/local";
import { ClerkProvider } from "@clerk/nextjs";
import { isClerkConfigured } from "@/lib/clerk";
import { CLERK_APPEARANCE } from "@/lib/clerk-appearance";
import { ROUTES, SITE } from "@/lib/constants";
import "./globals.css";

// Manrope (SIL Open Font License), Latin subset, variable weight 200–800.
// Committed to the repo so builds never depend on reaching Google Fonts.
// Source: fonts.gstatic.com/s/manrope/v23. Amharic will need an Ethiopic font.
const manrope = localFont({
  src: "./fonts/manrope-latin-variable.woff2",
  variable: "--font-manrope",
  weight: "200 800",
  display: "swap",
  fallback: ["Arial", "sans-serif"],
});

export const metadata: Metadata = {
  title: {
    default: `${SITE.name} | ${SITE.tagline}`,
    template: `%s | ${SITE.name}`,
  },
  description: SITE.description,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const page = (
    <html lang="en" className={`${manrope.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
  // Without Clerk keys the site runs with accounts off (ClerkProvider would throw).
  if (!isClerkConfigured()) return page;
  return (
    <ClerkProvider
      appearance={CLERK_APPEARANCE}
      signInUrl={ROUTES.login}
      signUpUrl={ROUTES.signup}
      afterSignOutUrl={ROUTES.home}
    >
      {page}
    </ClerkProvider>
  );
}
