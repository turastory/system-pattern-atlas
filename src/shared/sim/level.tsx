import { FAINT, GRID, PAPER, toneColor, type Tone } from "@/shared/sim/palette";

/*
 * A counter against its limit as a row of cells that fill left to right, a fraction at a time
 * (see README.md): tokens left in a token bucket, requests counted in a window. Unlike Cells,
 * the level can stop inside a cell and can be split into parts, e.g. a sliding window counter's
 * weighted previous window (`faded`) followed by the current one. Drawn in Diagram units.
 */

export interface LevelPart {
  /** How many cells this part fills; fractions fill part of a cell. */
  readonly value: number;
  /** `on` fills in neutral grey ink, a state tone in its colour. */
  readonly tone: Tone;
  /** Lighter fill for a part that is an estimate or a carry-over. */
  readonly faded?: boolean;
}

export function LevelCells({
  x,
  y,
  w,
  h,
  slots,
  parts,
  gap = 2,
  tone,
}: {
  /** Top-left corner. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** The limit: one cell per unit. */
  readonly slots: number;
  /** Filled one after the other from the left; anything past `slots` is left out. */
  readonly parts: readonly LevelPart[];
  readonly gap?: number;
  /** A state tone outlines every cell (out of tokens, window full). */
  readonly tone?: Tone;
}) {
  const count = Math.max(1, Math.round(slots));
  const cellGap = count > 24 ? Math.min(gap, 1) : gap;
  const cell = Math.max(0.6, (w - cellGap * (count - 1)) / count);
  const outline = tone && tone !== "on" && tone !== "idle" ? toneColor(tone) : GRID;
  const fills: { from: number; to: number; part: LevelPart }[] = [];
  let level = 0;
  for (const part of parts) {
    const value = Math.max(0, Math.min(count - level, part.value));
    if (value > 0) fills.push({ from: level, to: level + value, part });
    level += value;
  }
  return (
    <g data-level={level.toFixed(2)}>
      {Array.from({ length: count }, (_, index) => {
        const cx = x + index * (cell + cellGap);
        return (
          <g key={index}>
            <rect
              x={cx}
              y={y}
              width={cell}
              height={h}
              rx={Math.min(2, cell / 4)}
              fill={PAPER}
              stroke={outline}
            />
            {fills.map(({ from, to, part }, k) => {
              const start = Math.max(from, index);
              const end = Math.min(to, index + 1);
              if (end <= start) return null;
              return (
                <rect
                  key={k}
                  x={cx + (start - index) * cell}
                  y={y}
                  width={(end - start) * cell}
                  height={h}
                  fill={part.tone === "on" ? FAINT : toneColor(part.tone)}
                  opacity={part.faded ? 0.4 : 1}
                />
              );
            })}
          </g>
        );
      })}
    </g>
  );
}
