"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type RefObject } from "react";
import { formSnapshot, isFormChanged } from "@/lib/admin-workers";

type Guard = {
  /** The form's values when it opened; null until its fields have rendered. */
  start: string | null;
  /** Photos waiting in the browser to be uploaded. */
  waiting: number;
  /** Set after saving or discarding: nothing is held any more. */
  released: boolean;
};

function snapshotOf(form: HTMLFormElement | null): string {
  return form ? formSnapshot(new FormData(form)) : "";
}

function hasChanges(form: HTMLFormElement | null, guard: Guard): boolean {
  if (guard.released || guard.start === null) return false;
  return isFormChanged(guard.start, snapshotOf(form), guard.waiting);
}

/**
 * Warns before unsaved changes to a form are lost (spec 0012).
 *
 * - Reloading or closing the tab: the browser's own "Leave site?" prompt.
 * - Clicking any link on the page (sidebar, Back to Workers): the click is
 *   held, and `leaving` names where it would go, so the page can ask
 *   "Discard changes?". `discard()` goes there; `stay()` keeps editing.
 *
 * Next.js only offers `onNavigate` on each `<Link>`, and the sidebar's links
 * live elsewhere, so clicks are caught once for the whole page. The browser's
 * Back button is not held: the App Router gives no reliable way to.
 *
 * Call `release()` before navigating after a successful save.
 */
export function useUnsavedChanges(form: RefObject<HTMLFormElement | null>, waitingPhotos: number) {
  const router = useRouter();
  const guard = useRef<Guard>({ start: null, waiting: waitingPhotos, released: false });
  const [leaving, setLeaving] = useState<string | null>(null);

  useEffect(() => {
    guard.current.waiting = waitingPhotos;
  }, [waitingPhotos]);

  useEffect(() => {
    // The values the form opened with, once its fields have rendered.
    guard.current.start = snapshotOf(form.current);

    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (!hasChanges(form.current, guard.current)) return;
      event.preventDefault();
      // Older browsers need returnValue set to show the prompt.
      event.returnValue = "";
    }

    // Capture phase on the document runs before React's own click handlers,
    // so stopping it here also stops a <Link> from navigating.
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      if (link.target === "_blank" || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      const here = new URL(window.location.href);
      // A jump within this page (#review) loses nothing.
      if (url.origin === here.origin && url.pathname === here.pathname && url.search === here.search) return;
      if (!hasChanges(form.current, guard.current)) return;
      event.preventDefault();
      event.stopPropagation();
      setLeaving(url.origin === here.origin ? `${url.pathname}${url.search}${url.hash}` : url.href);
    }

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [form]);

  function go(href: string) {
    if (/^https?:/.test(href)) window.location.assign(href);
    else router.push(href);
  }

  return {
    leaving,
    /** Leave to `href` now, asking first when something changed. */
    leave(href: string) {
      if (hasChanges(form.current, guard.current)) setLeaving(href);
      else go(href);
    },
    discard() {
      guard.current.released = true;
      setLeaving(null);
      if (leaving) go(leaving);
    },
    stay() {
      setLeaving(null);
    },
    /** Stop guarding, for example after saving. */
    release() {
      guard.current.released = true;
    },
  };
}
