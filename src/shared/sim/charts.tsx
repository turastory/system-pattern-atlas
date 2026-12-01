import type { ReactNode } from "react";

import { curve, pathD, type Point } from "@/shared/sim/geometry";
import { FAINT, GRID, INK, MUTED, PAPER, toneColor, WIRE, type Tone } from "@/shared/sim/palette";

/*
 * Secondary views of a run (see README.md): a compact state diagram and a time strip (bars or
 * lines, with a band row under them). They sit below the main diagram at level 2 or 3.
 */

/* ---------- State diagram ---------- */

export interface StateSpec {
  readonly id: string;
  readonly label: string;
  /** Centre of the pill. */
  readonly x: number;
  readonly y: number;
  /** Fill while current: `on` (ink) or a state tone. */
  readonly tone: Tone;
  readonly w?: number;
}

export interface EdgeSpec {
  readonly from: string;
  readonly to: string;
  readonly label: string;
  /** Start, two control points and end of the curve (a straight edge repeats its ends). */
  readonly path: readonly [Point, Point, Point, Point];
  readonly labelAt: Point;
  readonly anchor?: "start" | "middle" | "end";
}

/**
 * States as pills and transitions as arrows. The current state is filled; `fired` (the
 * transition that just happened) is drawn in ink for a moment so the reader sees which edge ran.
 */
export function StateDiagram({
  width,
  height,
  title,
  states,
  edges,
  current,
  fired,
  pillHeight = 24,
  fontSize = 11,
}: {
  readonly width: number;
  readonly height: number;
  readonly title: string;
  readonly states: readonly StateSpec[];
  readonly edges: readonly EdgeSpec[];
  readonly current: string;
  readonly fired?: { readonly from: string; readonly to: string };
  readonly pillHeight?: number;
  readonly fontSize?: number;
}) {
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={title}
      className="block h-auto w-full font-sans"
    >
      {edges.map((edge) => {
        const hot = fired?.from === edge.from && fired.to === edge.to;
        const points = curve(...edge.path, 12);
        const end = points.at(-1) as Point;
        const before = points.at(-2) as Point;
        const angle = Math.atan2(end[1] - before[1], end[0] - before[0]);
        const back = (offset: number) =>
          `${end[0] - 7 * Math.cos(angle + offset)} ${end[1] - 7 * Math.sin(angle + offset)}`;
        const color = hot ? INK : WIRE;
        return (
          <g key={`${edge.from}-${edge.to}`} data-fired={hot || undefined}>
            <path d={pathD(points)} fill="none" stroke={color} strokeWidth={hot ? 1.8 : 1.3} />
            <path d={`M${end[0]} ${end[1]}L${back(0.45)}L${back(-0.45)}Z`} fill={color} />
            <text
              x={edge.labelAt[0]}
              y={edge.labelAt[1]}
              fontSize={fontSize - 0.5}
              textAnchor={edge.anchor ?? "middle"}
              dominantBaseline="middle"
              fill={hot ? INK : MUTED}
            >
              {edge.label}
            </text>
          </g>
        );
      })}
      {states.map((state) => {
        const active = state.id === current;
        const w = state.w ?? state.label.length * fontSize * 0.68 + 22;
        return (
          <g key={state.id} data-state={state.id} data-current={active || undefined}>
            <rect
              x={state.x - w / 2}
              y={state.y - pillHeight / 2}
              width={w}
              height={pillHeight}
              rx={pillHeight / 2}
              fill={active ? toneColor(state.tone) : PAPER}
              stroke={active ? toneColor(state.tone) : WIRE}
              strokeWidth={1.3}
            />
            <text
              x={state.x}
              y={state.y + 0.5}
              fontSize={fontSize}
              fontWeight={active ? 700 : 500}
              textAnchor="middle"
              dominantBaseline="central"
              fill={active ? PAPER : MUTED}
              className="font-mono"
            >
              {state.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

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

/** Axis ends left of a strip: the top value and zero. */
export function StripAxis({ top, height }: { readonly top: ReactNode; readonly height: number }) {
  return (
    <div
      className="flex flex-col justify-between text-right font-mono text-[10px] leading-none text-slate-400"
      style={{ height }}
    >
      <span>{top}</span>
      <span>0</span>
    </div>
  );
}

/** Legend under a strip: a box (bars, bands), a short line (lines) or a dot (point marks) per item. */
export function Legend({
  items,
}: {
  readonly items: readonly {
    readonly label: ReactNode;
    readonly tone: Tone;
    readonly shape?: "box" | "line" | "dashed" | "dot";
  }[];
}) {
  return (
    <ul className="flex flex-wrap gap-x-3.5 gap-y-1 text-[12px] text-slate-500">
      {items.map((item, index) => (
        <li key={index} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-block w-2.5"
            style={
              item.shape === "dashed"
                ? {
                    height: 0,
                    borderTop: `2px dashed ${item.tone === "on" ? FAINT : toneColor(item.tone)}`,
                  }
                : {
                    height: item.shape === "line" ? 3 : 8,
                    width: item.shape === "dot" ? 8 : undefined,
                    borderRadius: item.shape === "dot" ? "50%" : 1,
                    background: stripColor(item.tone),
                  }
            }
          />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
