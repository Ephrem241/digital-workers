import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** The list beside the details; below 1280px an open notification takes the list's place. */
export function NotificationsWorkspace({ open, list, details, preferences }: { open: boolean; list: ReactNode; details: ReactNode; preferences: ReactNode }) {
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,60fr)_minmax(0,40fr)]">
      <div className={cn("min-w-0", open && "max-xl:hidden")}>{list}</div>
      <div className="flex min-w-0 flex-col gap-4">
        {details}
        {preferences}
      </div>
    </div>
  );
}
