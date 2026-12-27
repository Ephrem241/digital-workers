/**
 * Browser only: listens for "something changed" on private Realtime channels
 * (specs 0018 and 0019). The message is empty and the database decides who may
 * join; the page then reads its data again through the server.
 *
 * All listeners of a tab share one connection, because the plan limits how
 * many there may be. supabase-js is loaded here, when a page needs it, and
 * holds only the public key and the person's own Clerk token.
 */
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "@/lib/supabase/config";

type Listener = {
  onSignal: () => void;
  /** false while the channel is down. */
  onLive: (live: boolean) => void;
};
type Topic = { channel: RealtimeChannel; listeners: Set<Listener>; live: boolean };
type Connection = { userId: string; getToken: () => Promise<string | null>; client: SupabaseClient; topics: Map<string, Topic> };

let connection: Connection | null = null;

// Joining and leaving take time, so they wait for each other.
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work);
  queue = next.catch(() => {});
  return next;
}

async function connect(userId: string, getToken: Connection["getToken"]): Promise<Connection | null> {
  if (connection && connection.userId !== userId) {
    await connection.client.removeAllChannels();
    connection = null;
  }
  if (connection) {
    connection.getToken = getToken;
    return connection;
  }
  const config = getSupabaseConfig();
  if (!config) return null;
  const { createClient } = await import("@supabase/supabase-js");
  // With `accessToken` the client asks for a fresh token when it joins and on each heartbeat.
  const made: Connection = {
    userId,
    getToken,
    client: createClient(config.url, config.key, { accessToken: () => made.getToken() }),
    topics: new Map(),
  };
  await made.client.realtime.setAuth();
  connection = made;
  return made;
}

/** Listen to one topic. Resolves to a function that stops. */
export function listenTo(options: { userId: string; topic: string; getToken: () => Promise<string | null> } & Listener): Promise<() => void> {
  const listener: Listener = { onSignal: options.onSignal, onLive: options.onLive };
  return inTurn(async () => {
    const used = await connect(options.userId, options.getToken);
    if (!used) return () => {};
    let topic = used.topics.get(options.topic);
    if (!topic) {
      const made: Topic = {
        channel: used.client.channel(options.topic, { config: { private: true } }),
        listeners: new Set(),
        live: false,
      };
      made.channel
        .on("broadcast", { event: "changed" }, () => made.listeners.forEach((l) => l.onSignal()))
        .subscribe((status) => {
          made.live = status === "SUBSCRIBED";
          made.listeners.forEach((l) => l.onLive(made.live));
        });
      used.topics.set(options.topic, made);
      topic = made;
    }
    topic.listeners.add(listener);
    if (topic.live) listener.onLive(true);

    const joined = topic;
    return () => {
      joined.listeners.delete(listener);
      void inTurn(async () => {
        // Someone else may have joined again in the meantime.
        if (joined.listeners.size > 0 || used.topics.get(options.topic) !== joined) return;
        used.topics.delete(options.topic);
        // Also closes the connection when this was the last channel.
        await used.client.removeChannel(joined.channel);
      });
    };
  });
}
