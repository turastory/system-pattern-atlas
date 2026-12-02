import { FAINT, GRID, toneColor, type Tone } from "@/shared/sim/palette";

/* ---------- Time strip ---------- */

/** Fill for a bar segment or band cell: `on` is the neutral grey of healthy counts. */
function stripColor(tone: Tone): string {
  return tone === "on" ? "#c9ccd1" : tone === "idle" ? GRID : toneColor(tone);
}

export interface BarColumn {
  /** Stacked from the bottom. */
  readonly segments: readonly { readonly value: number; readonly tone: Tone }[];
}

/** One stacked bar per bucket, oldest at the left. `max` is the top of the scale. */
export function BarStrip({
  columns,
  max,
  title,
  height = 44,
  gap = 3,
}: {
  readonly columns: readonly (BarColumn | null)[];
  readonly max: number;
  readonly title: string;
  readonly height?: number;
  readonly gap?: number;
}) {
  return (
    <div role="img" aria-label={title} className="flex items-stretch" style={{ height, gap }}>
      {columns.map((column, index) => (
        <div key={index} className="flex min-w-0 flex-1 flex-col-reverse">
          {column?.segments.map((segment, part) => (
            <span
              key={part}
              className="block w-full"
              style={{
                height: `${(Math.min(segment.value, max) / max) * 100}%`,
                background: stripColor(segment.tone),
              }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export interface LineSeries {
  readonly values: readonly number[];
  readonly tone: Tone;
  readonly weight?: number;
  readonly dashed?: boolean;
}

/**
 * Lines over time, oldest at the left. `shade[i]` tints bucket i's column behind the lines
 * (an outage, an OPEN period).
 */
export function LineStrip({
  series,
  max,
  title,
  shade,
  height = 64,
}: {
  readonly series: readonly LineSeries[];
  readonly max: number;
  readonly title: string;
  readonly shade?: readonly (Tone | undefined)[];
  readonly height?: number;
}) {
  const width = 600;
  const count = Math.max(2, series[0]?.values.length ?? 2);
  const x = (index: number) => (index / (count - 1)) * width;
  const y = (value: number) => height - 2 - (Math.min(value, max) / max) * (height - 4);
  const column = width / (count - 1);
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={title}
      className="block w-full"
      style={{ height }}
    >
      {shade?.map((tone, index) =>
        tone ? (
          <rect
            key={index}
            x={x(index) - column / 2}
            y={0}
            width={column + 0.5}
            height={height}
            fill={toneColor(tone)}
            opacity={0.12}
          />
        ) : null,
      )}
      {series.map((line, index) => (
        <path
          key={index}
          d={line.values
            .map((value, at) => `${at === 0 ? "M" : "L"}${x(at).toFixed(1)} ${y(value).toFixed(1)}`)
            .join("")}
          fill="none"
          stroke={line.tone === "idle" ? FAINT : toneColor(line.tone)}
          strokeWidth={line.weight ?? 1.6}
          strokeDasharray={line.dashed ? "4 3" : undefined}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}

/**
 * A thin row of cells under a strip: the breaker state per second, the share of failed user
 * requests per bucket. `strength` (0 to 1) fades a cell toward white.
 */
export function BandRow({
  cells,
  title,
  height = 4,
  gap = 3,
}: {
  readonly cells: readonly ({ readonly tone: Tone; readonly strength?: number } | null)[];
  readonly title?: string;
  readonly height?: number;
  readonly gap?: number;
}) {
  return (
    <div
      role={title ? "img" : undefined}
      aria-label={title}
      className="grid"
      style={{ height, gap, gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }}
    >
      {cells.map((cell, index) => (
        <span
          key={index}
          className="block rounded-[1px]"
          style={{
            background: cell ? stripColor(cell.tone) : "transparent",
            opacity: cell?.strength === undefined ? 1 : 0.3 + 0.7 * cell.strength,
          }}
        />
      ))}
    </div>
  );
}
