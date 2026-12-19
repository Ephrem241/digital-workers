"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { ChipInput } from "@/components/forms/chip-input";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { ToastCard } from "@/components/ui/toast";
import { ActionIcon } from "./action-icon";
import { PhotoCount, PhotoDrop } from "./photo-fields";

/** Design system page only: the pieces Worker Management added, with demo text. */
export function AdminPieces() {
  const [open, setOpen] = useState(false);
  const nothing = () => {};
  return (
    <div className="grid items-start gap-8 rounded-card bg-surface p-6 shadow-card md:grid-cols-2">
      <div className="flex flex-col gap-6">
        <Input id="ap-required" label="Display Name" requiredMark placeholder="Abebe K." />
        <ChipInput id="ap-chips" name="ap-chips" label="Skills" defaultItems={["Cleaning", "Cooking"]} max={20} itemMax={40} />
        <ChipInput id="ap-chips-full" name="ap-chips-full" label="Full, with an error" defaultItems={["Amharic"]} max={1} itemMax={40} error="Too many items." />
        <Pagination currentPage={30} totalPages={63} hrefForPage={() => "#st-admin-ui"} />
      </div>
      <div className="flex flex-col gap-6">
        <PhotoDrop onFiles={nothing} disabled={false} busy={false} />
        <PhotoCount n={3} />
        <ToastCard message="Selam A. is verified." onClose={nothing} stay />
        <div className="flex items-center gap-4">
          <Button variant="danger" size="md" onClick={() => setOpen(true)}>
            Open dialog
          </Button>
          <ActionMenu
            label="More actions"
            items={[
              { key: "edit", label: "Edit", icon: <Pencil />, href: "#st-admin-ui" },
              { key: "suspend", label: "Suspend", icon: <ActionIcon action="suspend" />, danger: true, onSelect: nothing },
            ]}
          />
        </div>
      </div>
      {open && (
        <ConfirmDialog
          title="Suspend Selam A.?"
          description="Customers stop seeing the profile at once."
          confirmLabel="Suspend"
          danger
          onConfirm={() => setOpen(false)}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
