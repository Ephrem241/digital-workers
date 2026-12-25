import type { ReactNode } from "react";
import { formatCell, type CellType, type ReportTable as Table } from "@/lib/admin-report-tables";
import { cn } from "@/lib/utils";

const isNumber = (type: CellType) => !["text", "step", "datetime"].includes(type);

/**
 * A report table, drawn from the same data as the exported files. Where the
 * columns do not fit, each row becomes a card. `cell` can draw a cell in its
 * own way, for example as a link; null keeps the plain text.
 */
export function ReportTable({
  table,
  caption,
  cell,
  wide = false,
  scroll = false,
}: {
  table: Table;
  caption: string;
  cell?: (row: number, key: string, text: string) => ReactNode | null;
  /** Many columns: needs more room before it is a table. */
  wide?: boolean;
  /** A long list without pages scrolls in its own box. */
  scroll?: boolean;
}) {
  const { columns, rows, view } = table;
  const show = (r: number, c: number) => {
    const text = formatCell(columns[c].type, rows[r][c], view);
    return cell?.(r, columns[c].key, text) ?? text;
  };
  const box = scroll ? "max-h-112 overflow-y-auto" : "";
  return (
    <div className="@container">
      <div className={box} {...(scroll && { tabIndex: 0, role: "region", "aria-label": caption })}>
        <table className={cn("w-full text-small text-text", wide ? "@max-[46rem]:hidden" : "@max-[32rem]:hidden")}>
          <caption className="sr-only">{caption}</caption>
          <thead className={cn("bg-navy-50 text-navy", scroll && "sticky top-0")}>
            <tr>
              {columns.map((c, i) => (
                <th
                  key={c.key}
                  scope="col"
                  className={cn("px-3 py-2.5 font-semibold", isNumber(c.type) ? "text-right" : "text-left", i === 0 && "rounded-l-lg", i === columns.length - 1 && "rounded-r-lg")}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((_, r) => (
              <tr key={r} className="[&>*]:border-b [&>*]:border-border last:[&>*]:border-b-0">
                {columns.map((c, i) => {
                  const look = cn("px-3 py-2.5", isNumber(c.type) ? "text-right whitespace-nowrap tabular-nums" : "text-left break-words", c.type === "etb" && "font-semibold text-navy");
                  return i === 0 ? (
                    <th key={c.key} scope="row" className={cn(look, "font-medium text-navy")}>{show(r, i)}</th>
                  ) : (
                    <td key={c.key} className={look}>{show(r, i)}</td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <ul className={cn("flex flex-col gap-3", wide ? "@min-[46rem]:hidden" : "@min-[32rem]:hidden")}>
          {rows.map((_, r) => (
            <li key={r} className="flex min-w-0 flex-col gap-2 rounded-card border border-border bg-surface p-4 text-small">
              <div className="font-semibold break-words text-navy">{show(r, 0)}</div>
              <dl className="flex flex-col gap-1.5">
                {columns.slice(1).map((c, i) => (
                  <div key={c.key} className="flex justify-between gap-4">
                    <dt className="text-muted">{c.label}</dt>
                    <dd className={cn("min-w-0 text-right break-words tabular-nums", c.type === "etb" ? "font-semibold text-navy" : "text-text")}>{show(r, i + 1)}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
