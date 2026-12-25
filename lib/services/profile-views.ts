import "server-only";
import { createClient } from "@/lib/supabase/server";

/**
 * Adds one anonymous view for today. It runs as the visitor, so the database
 * can skip admins, and it ignores workers who are not public. A failure is
 * only a lost count.
 */
export async function recordWorkerView(workerId: string): Promise<void> {
  const supabase = await createClient();
  await supabase?.rpc("record_worker_view", { p_worker_id: workerId });
}
