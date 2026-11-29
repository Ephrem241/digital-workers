import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/coming-soon";
import { COMING_SOON_TEXT } from "@/lib/constants";

export const metadata: Metadata = {
  title: COMING_SOON_TEXT.pages.worker.title,
  robots: { index: false },
};

// Placeholder until worker profiles (build step 3) are implemented.
// Unlocking a contact must never be simulated here.
export default function WorkerProfilePage() {
  return <ComingSoon page="worker" />;
}
