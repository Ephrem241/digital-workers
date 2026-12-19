import { Banknote, CirclePause, EyeOff, RotateCcw, Send, type LucideIcon } from "lucide-react";
import type { WorkerAction } from "@/lib/admin-workers";

const ICONS: Record<WorkerAction, LucideIcon> = {
  publish: Send,
  unpublish: EyeOff,
  suspend: CirclePause,
  restore: RotateCcw,
  set_price: Banknote,
};

/** Decorative: the action's name is always beside it. */
export function ActionIcon({ action }: { action: WorkerAction }) {
  const Icon = ICONS[action];
  return <Icon aria-hidden="true" />;
}
