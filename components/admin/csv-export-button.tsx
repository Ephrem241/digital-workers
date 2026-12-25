"use client";

import type { FormEvent } from "react";
import { Download } from "lucide-react";
import { useDownload } from "@/components/admin/use-download";
import { Button } from "@/components/ui/button";

type Text = { button: string; pending: string; done: string; failed: string; signedOut: string };

/**
 * Downloads every row that matches the current filters as CSV. The server
 * checks the permission and the limits. Without JavaScript it is a plain form.
 */
export function CsvExportButton({
  url,
  text,
  params,
  disabled,
}: {
  url: string;
  text: Text;
  params: Readonly<Record<string, string>>;
  disabled: boolean;
}) {
  const { pending, error, download } = useDownload(url, text);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void download(params);
  }

  return (
    <form method="post" action={url} onSubmit={submit} className="flex flex-col items-end gap-1">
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
        {pending ? text.pending : text.button}
      </Button>
      {error && (
        <p role="alert" className="max-w-xs text-right text-small font-medium text-error">
          {error}
        </p>
      )}
    </form>
  );
}
