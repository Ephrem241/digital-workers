import { lineRuns, smoothPath } from "@/lib/admin-dashboard";

/**
 * The line and its fading fill, drawn in a 100 by 100 box that stretches to
 * fit; the line keeps its 2px width. Colour comes from `text-*` around it.
 * A null value is a gap in the line.
 */
export function AreaPath({ id, values, max }: { id: string; values: readonly (number | null)[]; max: number }) {
  // One point has no line: draw it level across the box.
  const runs = lineRuns(values.length === 1 ? [values[0], values[0]] : values, max).filter((run) => run.length > 1);
  return (
    <>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {runs.map((run) => {
        const line = smoothPath(run);
        const [from, to] = [run[0][0], run[run.length - 1][0]];
        return (
          <g key={from}>
            <path d={`${line}L${to} 100L${from} 100Z`} fill={`url(#${id})`} />
            <path
              d={line}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </g>
        );
      })}
    </>
  );
}
