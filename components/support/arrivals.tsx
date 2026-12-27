"use client";

import { useEffect, useState } from "react";
import { SUPPORT_TEXT } from "@/lib/constants";

/** Says politely that a message from the other side came in while the page was open. Focus never moves. */
export function Arrivals({ newest, ids }: { newest: number; ids: readonly number[] }) {
  const [seen, setSeen] = useState(newest);
  const [message, setMessage] = useState("");
  if (newest > seen) {
    setMessage(SUPPORT_TEXT.conversation.arrived(Math.max(1, ids.filter((id) => id > seen && id <= newest).length)));
    setSeen(newest);
  }
  // Cleared, so the same words are announced again next time.
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 5000);
    return () => clearTimeout(timer);
  }, [message]);
  return (
    <span role="status" className="sr-only">
      {message}
    </span>
  );
}
