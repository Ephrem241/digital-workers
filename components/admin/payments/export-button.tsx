"use client";

import { useState, type FormEvent } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";

const t = ADMIN_TEXT.payments.exportCsv;

/**
 * Downloads every payment that matches the current filters as CSV. The server
 * checks the permission and the limits. Without JavaScript it is a plain form.
 */
export function ExportButton({ params, disabled }: { params: Readonly<Record<string, string>>; disabled: boolean }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = new URLSearchParams(params);
    setPending(true);
    setError(null);
    try {
      const response = await fetch(ROUTES.adminPaymentsExport, { method: "POST", body, redirect: "manual" });
      // Signed out: the site redirects to the login page, which must not be saved as the file.
      if (response.type === "opaqueredirect") {
        setError(t.signedOut);
        return;
      }
      const type = response.headers.get("content-type") ?? "";
      if (!response.ok || !type.startsWith("text/csv")) {
        // Our own refusals are one line of plain text.
        const plain = !response.ok && type.startsWith("text/plain");
        setError((plain && (await response.text())) || t.failed);
        return;
      }
      const name = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1];
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = name ?? "transactions.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast(t.done);
    } catch {
      setError(t.failed);
    } finally {
      setPending(false);
    }
  }

  return (
    <form method="post" action={ROUTES.adminPaymentsExport} onSubmit={submit} className="flex flex-col items-end gap-1">
      {Object.entries(params).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Button
        type="submit"
        variant="outline"
        size="md"
        loading={pending}
        disabled={disabled}
        leadingIcon={<Download aria-hidden="true" />}
      >
        {pending ? t.pending : t.button}
      </Button>
      {error && (
        <p role="alert" className="max-w-xs text-right text-small font-medium text-error">
          {error}
        </p>
      )}
    </form>
  );
}
