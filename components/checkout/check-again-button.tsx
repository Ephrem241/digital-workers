"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CHECKOUT_TEXT } from "@/lib/constants";

/** Reads the payment from the database again. It never decides the result. */
export function CheckAgainButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const t = CHECKOUT_TEXT.result;
  return (
    <Button
      loading={pending}
      onClick={() => startTransition(() => router.refresh())}
      leadingIcon={<RefreshCw aria-hidden="true" />}
    >
      {pending ? t.checking : t.checkAgain}
    </Button>
  );
}
