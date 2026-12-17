import { smoothPath } from "@/lib/admin-dashboard";

/**
 * The line and its fading fill, drawn in a 100 by 100 box that stretches to
 * fit; the line keeps its 2px width. Colour comes from `text-*` around it.
 */
export function AreaPath({ id, values, max }: { id: string; values: readonly number[]; max: number }) {
  // One point has no line: draw it level across the box.
  const list = values.length === 1 ? [values[0], values[0]] : values;
  const points = list.map((v, i) => [(i / Math.max(1, list.length - 1)) * 100, 100 - (max > 0 ? v / max : 0) * 100] as const);
  const line = smoothPath(points);
  return (
    <>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {line && <path d={`${line}L100 100L0 100Z`} fill={`url(#${id})`} />}
      <path
        d={line}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}
