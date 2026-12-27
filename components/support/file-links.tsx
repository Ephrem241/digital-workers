"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@clerk/nextjs";
import { Download, FileText, ImageIcon } from "lucide-react";
import { SUPPORT_TEXT } from "@/lib/constants";
import type { TicketFile } from "@/lib/support";
import { supportFileLinks } from "@/lib/support-upload";

const t = SUPPORT_TEXT.files;
const LinksContext = createContext<Readonly<Record<string, string>>>({});

/** Loads the small pictures of every image inside, in one request. */
export function FileLinks({ imageIds, children }: { imageIds: readonly string[]; children: ReactNode }) {
  const { getToken } = useAuth();
  const [urls, setUrls] = useState<Record<string, string>>({});
  const asked = useRef(new Set<string>());
  const wanted = imageIds.join(",");

  useEffect(() => {
    const ids = wanted ? wanted.split(",").filter((id) => !asked.current.has(id)) : [];
    ids.forEach((id) => asked.current.add(id));
    void supportFileLinks(ids, getToken).then((links) => setUrls((old) => ({ ...old, ...links })));
  }, [wanted, getToken]);

  return <LinksContext value={urls}>{children}</LinksContext>;
}

/** The files of one message. Each click asks for a new link, because links last 5 minutes. */
export function FileList({ files }: { files: readonly TicketFile[] }) {
  if (files.length === 0) return null;
  return (
    <ul aria-label={t.listLabel} className="flex flex-col gap-2">
      {files.map((f) => (
        <li key={f.id}>
          <FileButton file={f} />
        </li>
      ))}
    </ul>
  );
}

function FileButton({ file }: { file: TicketFile }) {
  const { getToken } = useAuth();
  const thumbnail = useContext(LinksContext)[file.id];
  const [broken, setBroken] = useState(false);
  const [state, setState] = useState<"idle" | "opening" | "failed">("idle");
  const isPdf = file.type === "application/pdf";

  async function open() {
    // Opened now: browsers block a window that opens after waiting. A PDF is only downloaded, so it needs none.
    const tab = isPdf ? null : window.open("", "_blank");
    if (tab) tab.opener = null;
    setState("opening");
    const url = (await supportFileLinks([file.id], getToken))[file.id];
    if (!url) {
      tab?.close();
      return setState("failed");
    }
    (tab ?? window).location.href = url;
    setState("idle");
  }

  return (
    <>
      <button
        type="button"
        onClick={open}
        disabled={state === "opening"}
        aria-label={t.download(file.name)}
        className="flex min-h-14 w-full max-w-sm items-center gap-3 overflow-hidden rounded-control border border-border bg-surface pr-3 text-left text-small transition-colors hover:border-green"
      >
        <span aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center bg-surface-muted text-navy [&_svg]:size-6">
          {thumbnail && !isPdf && !broken ? (
            // A signed, private, 5 minute link: next/image's loader would rewrite it and nothing may cache it.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumbnail} alt="" onError={() => setBroken(true)} className="size-full object-cover" />
          ) : isPdf ? (
            <FileText />
          ) : (
            <ImageIcon />
          )}
        </span>
        <span className="min-w-0 flex-1 py-1.5">
          <span className="block truncate font-medium text-navy">{file.name}</span>
          <span className="text-caption text-text">{state === "opening" ? t.opening : t.size(file.size)}</span>
        </span>
        <Download aria-hidden="true" className="size-5 shrink-0 text-navy" />
      </button>
      <p role="alert" className="text-small text-error empty:hidden">
        {state === "failed" ? t.openFailed : ""}
      </p>
    </>
  );
}
