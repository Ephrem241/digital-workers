"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { Check, Link2, MessageCircle, Send } from "lucide-react";
import { iconButtonClasses } from "@/components/ui/icon-button";
import { PROFILE_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { shareableUrl, shareLinks } from "@/lib/worker-profile";

const noSubscribe = () => () => {};
const readHref = () => window.location.href;
const noHref = () => null;

/**
 * Share This Profile: WhatsApp, Telegram and Copy link. The address is read in
 * the browser, so the links appear after hydration (no site URL setting).
 * Only the public profile address is shared.
 */
export function ShareProfile({ name, profession }: { name: string; profession: string }) {
  const t = PROFILE_TEXT.share;
  const href = useSyncExternalStore(noSubscribe, readHref, noHref);
  const url = href ? shareableUrl(href) : null;
  const links = url ? shareLinks(url, t.text(name, profession)) : null;
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function copy() {
    if (!url) return;
    let next: "copied" | "failed" = "copied";
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      next = "failed";
    }
    setStatus(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus("idle"), 2500);
  }

  return (
    <section
      aria-labelledby="share-title"
      className="flex flex-col gap-4 rounded-card border border-border bg-surface p-6 shadow-card"
    >
      <h2 id="share-title" className="text-h4 font-bold">
        {t.title}
      </h2>
      <div className="flex min-h-12 flex-wrap items-center gap-3">
        {links && (
          <>
            <a
              href={links.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t.whatsapp}
              className={iconButtonClasses({ tone: "primary" })}
            >
              <MessageCircle aria-hidden="true" />
            </a>
            <a
              href={links.telegram}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t.telegram}
              className={iconButtonClasses({ tone: "navy" })}
            >
              <Send aria-hidden="true" />
            </a>
          </>
        )}
        <button
          type="button"
          onClick={copy}
          disabled={!url}
          aria-label={t.copy}
          className={cn(iconButtonClasses({ tone: "surface" }), "border border-border")}
        >
          {status === "copied" ? <Check aria-hidden="true" className="text-green" /> : <Link2 aria-hidden="true" />}
        </button>
      </div>
      {/* Always mounted so screen readers announce the result. */}
      <p aria-live="polite" className={cn("text-small", status === "failed" ? "text-error" : "text-green-700", status === "idle" && "sr-only")}>
        {status === "copied" ? t.copied : status === "failed" ? t.copyFailed : ""}
      </p>
    </section>
  );
}
