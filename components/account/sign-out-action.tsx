"use client";

import { useState } from "react";
import { useClerk } from "@clerk/nextjs";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/lib/constants";

/** Log out through Clerk (ends the session on this device), then go home. */
export function SignOutAction({ label }: { label: string }) {
  const { signOut } = useClerk();
  const [pending, setPending] = useState(false);

  return (
    <Button
      type="button"
      variant="ghost"
      size="md"
      fullWidth
      loading={pending}
      leadingIcon={<LogOut aria-hidden="true" className="size-4" />}
      onClick={async () => {
        setPending(true);
        try {
          await signOut({ redirectUrl: ROUTES.home });
        } finally {
          setPending(false);
        }
      }}
    >
      {label}
    </Button>
  );
}
