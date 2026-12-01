import { FAINT, GRID, INK, PAPER, toneColor, type Tone } from "@/shared/sim/palette";

/*
 * A permit pool drawn as a box of cells (see README.md): bulkhead permits, connection pool
 * slots, worker seats. Each cell is one permit; a held permit fills with its tone and can carry
 * a short tag naming who holds it, so one pool shared by several callers shows who took it.
 * Keep cell order stable with a SlotTracker, then pass one entry per slot.
 */

export interface Permit {
  /** `idle` (or null) is a free permit; `on` a held one; a state tone a held one in that state. */
  readonly tone: Tone;
  /** A letter or two naming the holder, drawn inside the cell. */
  readonly tag?: string;
}

/**
 * The pool's outline from (x, y) with size w x h, and its cells in `rows` rows inside it, filled
 * row by row. `permits[i]` is cell i; cells past the list are free.
 */
export function PermitPool({
  x,
  y,
  w,
  h,
  size,
  permits,
  rows = 1,
  pad = 6,
  gap = 3,
  tagSize = 10,
  tone,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** Number of permits. */
  readonly size: number;
  readonly permits: readonly (Permit | null)[];
  readonly rows?: number;
  readonly pad?: number;
  readonly gap?: number;
  readonly tagSize?: number;
  /** A state tone outlines the whole pool (full, rejecting). */
  readonly tone?: Tone;
}) {
  const cols = Math.ceil(size / rows);
  const cellW = Math.max(1, (w - pad * 2 - gap * (cols - 1)) / cols);
  const cellH = Math.max(1, (h - pad * 2 - gap * (rows - 1)) / rows);
  const state = tone === "fail" || tone === "block" || tone === "probe";
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={Math.min(8, h / 4)}
        fill={PAPER}
        stroke={state ? toneColor(tone) : INK}
        strokeWidth={state ? 2 : 1.2}
      />
      {Array.from({ length: size }, (_, index) => {
        const permit = permits[index] ?? null;
        const held = permit !== null && permit.tone !== "idle";
        const cx = x + pad + (index % cols) * (cellW + gap);
        const cy = y + pad + Math.floor(index / cols) * (cellH + gap);
        const fill = !held ? PAPER : permit.tone === "on" ? FAINT : toneColor(permit.tone);
        return (
          <g key={index}>
            <rect
              x={cx}
              y={cy}
              width={cellW}
              height={cellH}
              rx={Math.min(3, cellW / 4)}
              fill={fill}
              stroke={held ? "none" : GRID}
              strokeWidth={1}
            />
            {held && permit.tag && cellW >= tagSize * 0.8 ? (
              <text
                x={cx + cellW / 2}
                y={cy + cellH / 2 + 0.5}
                fontSize={tagSize}
                fontWeight={700}
                textAnchor="middle"
                dominantBaseline="central"
                fill={permit.tone === "on" ? INK : PAPER}
                className="font-mono"
              >
                {permit.tag}
              </text>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}
