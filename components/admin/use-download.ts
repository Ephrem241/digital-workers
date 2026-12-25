"use client";

import { useState } from "react";
import { useToast } from "@/components/ui/toast";

type Messages = { done: string; failed: string; signedOut: string };

/**
 * Downloads a file that a POST route builds. The route checks the permission
 * and the limits; its refusals are one line of plain text, shown as `error`.
 */
export function useDownload(url: string, text: Messages) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  async function download(params: Readonly<Record<string, string>>) {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(url, { method: "POST", body: new URLSearchParams(params), redirect: "manual" });
      // Signed out: the site redirects to the login page, which must not be saved as the file.
      if (response.type === "opaqueredirect") {
        setError(text.signedOut);
        return;
      }
      const name = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1];
      if (!response.ok || !name) {
        const plain = !response.ok && (response.headers.get("content-type") ?? "").startsWith("text/plain");
        setError((plain && (await response.text())) || text.failed);
        return;
      }
      const file = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = file;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(file), 10_000);
      toast(text.done);
    } catch {
      setError(text.failed);
    } finally {
      setPending(false);
    }
  }

  return { pending, error, download };
}
