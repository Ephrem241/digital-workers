import type { Metadata } from "next";
import localFont from "next/font/local";
import { ClerkProvider } from "@clerk/nextjs";
import { isClerkConfigured } from "@/lib/clerk";
import { CLERK_APPEARANCE } from "@/lib/clerk-appearance";
import { CLERK_TEXT, ROUTES, SITE } from "@/lib/constants";
import { mediaUrl } from "@/lib/media";
import { getPublicSettings } from "@/lib/services/public-settings";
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

// Caveat (SIL Open Font License), Latin subset, variable weight 400–700.
// Only for the handwritten tagline on /login and /signup (spec 0006).
// Source: fonts.gstatic.com/s/caveat/v23.
const caveat = localFont({
  src: "./fonts/caveat-latin-variable.woff2",
  variable: "--font-caveat",
  weight: "400 700",
  display: "swap",
  preload: false,
  fallback: ["cursive"],
});

/** Name, description and tab icon come from Settings (spec 0016). */
export async function generateMetadata(): Promise<Metadata> {
  const s = await getPublicSettings();
  const favicon = mediaUrl(s.faviconKey, { baseUrl: process.env.NEXT_PUBLIC_MEDIA_BASE_URL, resize: undefined });
  return {
    title: { default: `${s.name} | ${SITE.tagline}`, template: `%s | ${s.name}` },
    description: s.description,
    // The built-in icon is in public/, not app/: a file in app/ would always win.
    icons: { icon: favicon ?? "/favicon.ico" },
  };
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  const page = (
    <html lang="en" className={`${manrope.variable} ${caveat.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
  // Without Clerk keys the site runs with accounts off (ClerkProvider would throw).
  if (!isClerkConfigured()) return page;
  return (
    <ClerkProvider
      appearance={CLERK_APPEARANCE}
      localization={CLERK_TEXT}
      signInUrl={ROUTES.login}
      signUpUrl={ROUTES.signup}
      afterSignOutUrl={ROUTES.home}
    >
      {page}
    </ClerkProvider>
  );
}
