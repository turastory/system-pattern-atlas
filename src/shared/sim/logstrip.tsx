import type { ReactNode } from "react";

import { FAINT, GRID, INK, MUTED, PAPER, toneColor, WIRE, type Tone } from "@/shared/sim/palette";

/*
 * An append-only log drawn as a row of cells with positions between them: a database commit log
 * (binlog, WAL), a Kafka topic partition. Readers' positions are markers on the boundaries, so
 * "resume from here" points between the last entry handled and the next one, the way log offsets
 * work. Change Data Capture is the reference (connector read position and recorded offset on
 * the binlog, consumer offset on the topic).
 */

export interface LogCell {
  /** `on` fills neutral grey, a state tone fills with its colour. */
  readonly tone: Tone;
  /** Short text inside the cell (an op letter, a key). */
  readonly text?: ReactNode;
  /** An entry with no value (a tombstone): dashed outline, no fill; a state tone colours it. */
  readonly dashed?: boolean;
  /** Read and dropped by its reader (a duplicate it skipped): a line across the cell. */
  readonly struck?: boolean;
  /** Hover text. */
  readonly title?: string;
}

export interface LogMarker {
  /** Boundary index: 0 is before the first slot, `slots` after the last. */
  readonly at: number;
  /** Above the strip points down at it; below points up. */
  readonly side: "above" | "below";
  readonly tone?: Tone;
  /** Short mono text beyond the triangle. */
  readonly label?: ReactNode;
  readonly title?: string;
}

/** x of boundary `at` for a strip of `slots` cells across `w` with `gap` between them. */
export function logBoundaryX(x: number, w: number, slots: number, gap: number, at: number) {
  const cell = (w - gap * (slots - 1)) / slots;
  if (at <= 0) return x;
  if (at >= slots) return x + w;
  return x + at * (cell + gap) - gap / 2;
}

/**
 * The strip: `cells[i]` fills slot i (slots past the list are empty), `labels[i]` sits under
 * slot i in small mono (positions, offsets), markers point at boundaries from above or below.
 */
export function LogStrip({
  x,
  y,
  w,
  h,
  slots,
  cells,
  labels,
  markers = [],
  gap = 2,
  textSize = 11,
  labelSize = 10,
  markerSize = 8,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly slots: number;
  readonly cells: readonly (LogCell | undefined)[];
  readonly labels?: readonly ReactNode[];
  readonly markers?: readonly LogMarker[];
  readonly gap?: number;
  readonly textSize?: number;
  readonly labelSize?: number;
  readonly markerSize?: number;
}) {
  const cell = Math.max(1, (w - gap * (slots - 1)) / slots);
  const labelY = y + h + labelSize * 0.9;
  const belowTip = labels ? labelY + labelSize * 0.75 : y + h + 2;
  return (
    <g>
      {Array.from({ length: slots }, (_, index) => {
        const entry = cells[index];
        const cx = x + index * (cell + gap);
        const filled = entry !== undefined && !entry.dashed && entry.tone !== "idle";
        const fill = !entry || entry.dashed ? PAPER : filled ? cellFill(entry.tone) : PAPER;
        const stroke = !entry
          ? GRID
          : entry.dashed
            ? entry.tone === "on" || entry.tone === "idle"
              ? WIRE
              : toneColor(entry.tone)
            : filled
              ? "none"
              : GRID;
        const ink = entry?.dashed ? MUTED : entry && strongTone(entry.tone) ? PAPER : INK;
        return (
          <g key={index} data-tone={entry?.tone}>
            {entry?.title ? <title>{entry.title}</title> : null}
            <rect
              x={cx}
              y={y}
              width={cell}
              height={h}
              rx={Math.min(2.5, cell / 4)}
              fill={fill}
              stroke={stroke}
              strokeDasharray={entry?.dashed ? "3 2" : undefined}
            />
            {entry?.text !== undefined ? (
              <text
                x={cx + cell / 2}
                y={y + h / 2}
                fontSize={textSize}
                fontWeight={600}
                textAnchor="middle"
                dominantBaseline="central"
                fill={ink}
                className="font-mono"
              >
                {entry.text}
              </text>
            ) : null}
            {entry?.struck ? (
              <path
                data-strike
                d={`M${cx + 1.5} ${y + h - 1.5}L${cx + cell - 1.5} ${y + 1.5}`}
                stroke={INK}
                strokeWidth={1.3}
              />
            ) : null}
            {labels?.[index] !== undefined ? (
              <text
                x={cx + cell / 2}
                y={labelY}
                fontSize={labelSize}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={MUTED}
                className="font-mono tabular-nums"
              >
                {labels[index]}
              </text>
            ) : null}
          </g>
        );
      })}
      {markers.map((marker, index) => {
        const mx = logBoundaryX(x, w, slots, gap, marker.at);
        const s = markerSize;
        const color = toneColor(marker.tone ?? "on");
        const above = marker.side === "above";
        const tip = above ? y - 1.5 : belowTip;
        const base = above ? tip - s : tip + s;
        return (
          <g key={index} data-marker={marker.side}>
            {marker.title ? <title>{marker.title}</title> : null}
            <path
              d={`M${mx} ${tip}L${mx - s * 0.6} ${base}L${mx + s * 0.6} ${base}Z`}
              fill={color}
            />
            {marker.label !== undefined ? (
              <text
                x={mx}
                y={above ? base - labelSize * 0.8 : base + labelSize * 0.85}
                fontSize={labelSize}
                fontWeight={600}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={color}
                className="font-mono tabular-nums"
              >
                {marker.label}
              </text>
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

const strongTone = (tone: Tone) => tone === "fail" || tone === "probe";

function cellFill(tone: Tone): string {
  return tone === "on" ? FAINT : toneColor(tone);
}
