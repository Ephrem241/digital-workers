"use client";

import { useState } from "react";
import { useClerk } from "@clerk/nextjs";
import { LoaderCircle, LogOut } from "lucide-react";
import { ACCOUNT_TEXT, ROUTES } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * "Logout" in the sidebar, the drawer and the account menu. Ends the Clerk
 * session on this device, then goes home. Render it only when Clerk is
 * configured (useClerk needs ClerkProvider).
 */
export function AccountLogout({ look }: { look: "nav" | "menu" }) {
  const { signOut } = useClerk();
  const [pending, setPending] = useState(false);
  const Icon = pending ? LoaderCircle : LogOut;

  return (
    <button
      type="button"
      disabled={pending}
      aria-busy={pending || undefined}
      onClick={async () => {
        setPending(true);
        try {
          await signOut({ redirectUrl: ROUTES.home });
        } finally {
          setPending(false);
        }
      }}
      className={cn(
        "flex w-full items-center gap-3.5 text-left font-medium transition-colors disabled:cursor-wait",
        look === "nav"
          ? "min-h-12 rounded-xl px-4 text-body text-white/90 hover:bg-white/10 hover:text-white"
          : "min-h-11 rounded-control px-3 text-small text-navy hover:bg-surface-muted",
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn("shrink-0", look === "nav" ? "size-5.5" : "size-4.5", pending && "animate-spin motion-reduce:animate-none")}
      />
      {ACCOUNT_TEXT.nav.logout}
    </button>
  );
}
