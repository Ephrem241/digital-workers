"use client";

import { useRouter } from "next/navigation";
import { useLiveSignal } from "./use-live-signal";

/**
 * Reads the Support page again when a ticket changes (spec 0019). What is
 * being typed stays: a refresh keeps the state of the form.
 */
export function LiveRefresh({ topic }: { topic: "support-admin" | "support-customer" }) {
  const router = useRouter();
  useLiveSignal(
    (userId) => (topic === "support-admin" ? topic : `${topic}:${userId}`),
    () => router.refresh(),
  );
  return null;
}
