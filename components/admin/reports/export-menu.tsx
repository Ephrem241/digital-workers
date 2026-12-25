"use client";

import { useId, type FormEvent, type ReactNode } from "react";
import { Download, FileSpreadsheet, FileText, Table2 } from "lucide-react";
import { useDownload } from "@/components/admin/use-download";
import { Button } from "@/components/ui/button";
import { useDisclosure } from "@/components/ui/use-disclosure";
import { REPORT_FORMATS, type ReportFormat } from "@/lib/admin-reports";
import { ADMIN_TEXT, ROUTES } from "@/lib/constants";

const t = ADMIN_TEXT.reports.export;
const ICONS: Record<ReportFormat, ReactNode> = { pdf: <FileText />, xlsx: <FileSpreadsheet />, csv: <Table2 /> };

/** Exports the report on the page, with its period and filters, as PDF, Excel or CSV. */
export function ExportMenu({ params }: { params: Readonly<Record<string, string>> }) {
  const panelId = useId();
  const { open, setOpen, rootRef, buttonRef } = useDisclosure();
  const { pending, error, download } = useDownload(ROUTES.adminReportsExport, t);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const button = (event.nativeEvent as SubmitEvent).submitter;
    if (!(button instanceof HTMLButtonElement)) return;
    setOpen(false);
    buttonRef.current?.focus();
    void download({ ...params, format: button.value });
  }

  return (
    <div ref={rootRef} className="relative">
      <Button
        ref={buttonRef}
        size="md"
        loading={pending}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        leadingIcon={<Download aria-hidden="true" />}
      >
        {pending ? t.pending : t.button}
      </Button>
      <form
        id={panelId}
        hidden={!open}
        method="post"
        action={ROUTES.adminReportsExport}
        onSubmit={submit}
        aria-label={t.menuLabel}
        className="absolute top-full left-0 z-30 mt-2 w-60 rounded-card bg-surface p-2 shadow-card-hover ring-1 ring-border/60 sm:right-0 sm:left-auto"
      >
        {Object.entries(params).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        {REPORT_FORMATS.map((f) => (
          <button
            key={f}
            type="submit"
            name="format"
            value={f}
            className="flex min-h-11 w-full items-center gap-3 rounded-control px-3 py-2 text-left text-small text-navy hover:bg-surface-muted [&_svg]:size-5 [&_svg]:text-green"
          >
            <span aria-hidden="true" className="contents">{ICONS[f]}</span>
            <span className="flex flex-col">
              <span className="font-semibold">{t.formats[f]}</span>
              <span className="text-caption text-text">{t.formatHints[f]}</span>
            </span>
          </button>
        ))}
        <p className="border-t border-border px-3 pt-2 pb-1 text-caption text-muted">{t.note}</p>
      </form>
      {error && (
        <p role="alert" className="mt-1 max-w-xs text-small font-medium text-error sm:absolute sm:top-full sm:right-0 sm:w-72 sm:text-right">
          {error}
        </p>
      )}
    </div>
  );
}

/** Builds an earlier report again. That is a new export: checked, limited and logged. */
export function DownloadReport({ params, label }: { params: Readonly<Record<string, string>>; label: string }) {
  const { pending, error, download } = useDownload(ROUTES.adminReportsExport, t);
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        variant="secondary"
        size="sm"
        loading={pending}
        aria-label={label}
        onClick={() => void download(params)}
        leadingIcon={<Download aria-hidden="true" />}
      >
        {pending ? t.pending : ADMIN_TEXT.reports.history.download}
      </Button>
      {error && (
        <p role="alert" className="max-w-48 text-right text-caption font-medium text-error">
          {error}
        </p>
      )}
    </div>
  );
}
