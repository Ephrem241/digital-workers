/**
 * Browser only: listens for "something changed" on the signed-in admin's own
 * Realtime channel (spec 0018). The message is empty and the database decides
 * who may join; the page then reads its data again through the server.
 *
 * supabase-js is loaded here, when an admin page needs it, so no other page
 * downloads it. It holds only the public key and the admin's own Clerk token.
 */
import { getSupabaseConfig } from "@/lib/supabase/config";

export async function listenForNotifications(options: {
  userId: string;
  getToken: () => Promise<string | null>;
  onSignal: () => void;
  /** false while the channel is down. */
  onLive: (live: boolean) => void;
}): Promise<() => void> {
  const config = getSupabaseConfig();
  if (!config) return () => {};
  const { createClient } = await import("@supabase/supabase-js");
  // With `accessToken` the client asks for a fresh token when it joins and on each heartbeat.
  const client = createClient(config.url, config.key, { accessToken: options.getToken });
  await client.realtime.setAuth();
  client
    .channel(`admin-notifications:${options.userId}`, { config: { private: true } })
    .on("broadcast", { event: "changed" }, options.onSignal)
    .subscribe((status) => options.onLive(status === "SUBSCRIBED"));
  return () => {
    void client.removeAllChannels();
  };
}
