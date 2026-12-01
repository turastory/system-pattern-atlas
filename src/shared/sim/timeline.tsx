import type { ReactNode } from "react";

import {
  FAINT,
  GRID,
  INK,
  MUTED,
  PAPER,
  toneColor,
  toneInk,
  WIRE,
  type Tone,
} from "@/shared/sim/palette";

/*
 * Request timelines (see README.md): one row per request or per worker, on an axis of time
 * since that request started, so every row's deadline lines up. Draw a row's attempts with
 * TimeRow, the shared deadlines with Deadline and the scale with TimeAxis. Coordinates are in
 * the user units of the enclosing <Diagram>.
 */

/** Where the axis sits: `x` is 0 ms, `x + w` is `maxMs`. */
export interface TimeScale {
  readonly x: number;
  readonly w: number;
  readonly maxMs: number;
}

/** The x of `ms` on `scale`, clamped to the axis. */
export function timeX(scale: TimeScale, ms: number): number {
  return scale.x + scale.w * Math.min(1, Math.max(0, ms / scale.maxMs));
}

/**
 * A stretch of time on a row. `bar` is work that holds the resource (waiting for a reply),
 * `thin` a lighter phase (connecting), `dashed` a pause (backoff). Healthy (`on`) bars are
 * neutral grey; state tones colour them.
 */
export interface TimeSpan {
  readonly from: number;
  readonly to: number;
  readonly tone?: Tone;
  readonly style?: "bar" | "thin" | "dashed";
}

/**
 * A moment on a row: `cut` (a timer ended the attempt), `dot` (a reply arrived), `due` (a
 * timer that will fire, drawn as a faint dashed tick).
 */
export interface TimeMark {
  readonly at: number;
  readonly shape: "cut" | "dot" | "due";
  readonly tone?: Tone;
}

function spanColor(tone: Tone): string {
  return tone === "on" ? "#c9ccd1" : tone === "idle" ? GRID : toneColor(tone);
}

/** Where a row's `end` text starts: after the last span, past the overflow arrow if any. */
function endTextX(scale: TimeScale, spans: readonly TimeSpan[], h: number): number {
  const last = Math.max(0, ...spans.map((span) => span.to));
  const endX = timeX(scale, last);
  return endX + (last > scale.maxMs ? h * 0.7 + 4 : 5 + h * 0.5);
}

/**
 * The x range a row's `end` text covers (mono, estimated from its length), with `pad` on both
 * sides, or null without text. Pass it to `TxLane`'s `gaps` so the lane line stops short of it.
 */
export function timeRowEndExtent({
  scale,
  spans,
  h = 10,
  end,
  endSize = 12,
  pad = 3,
}: {
  readonly scale: TimeScale;
  readonly spans: readonly TimeSpan[];
  readonly h?: number;
  readonly end?: string | number | null;
  readonly endSize?: number;
  readonly pad?: number;
}): readonly [number, number] | null {
  if (end === undefined || end === null || end === "") return null;
  const x = endTextX(scale, spans, h);
  return [x - pad, x + String(end).length * endSize * 0.62 + pad];
}

/**
 * One request on the axis. A span past `maxMs` stops at the axis end with an arrow, so a wait
 * without a limit reads as running off the stage. `end` is short text after the row (a status
 * code, the elapsed time); `fade` (0 to 1) dims a finished row.
 */
export function TimeRow({
  scale,
  y,
  h = 10,
  spans,
  marks = [],
  end,
  endTone = "on",
  endSize = 12,
  fade = 1,
}: {
  readonly scale: TimeScale;
  readonly y: number;
  readonly h?: number;
  readonly spans: readonly TimeSpan[];
  readonly marks?: readonly TimeMark[];
  readonly end?: ReactNode;
  readonly endTone?: Tone;
  readonly endSize?: number;
  readonly fade?: number;
}) {
  const last = Math.max(0, ...spans.map((span) => span.to));
  const overflow = last > scale.maxMs;
  const endX = timeX(scale, last);
  const arrow = h * 0.7;
  return (
    <g opacity={fade}>
      {spans.map((span, index) => {
        const x1 = timeX(scale, span.from);
        const x2 = Math.max(x1 + 0.5, timeX(scale, span.to));
        const tone = span.tone ?? "on";
        if (span.style === "dashed" || span.style === "thin") {
          return (
            <path
              key={index}
              d={`M${x1} ${y}H${x2}`}
              stroke={tone === "on" ? MUTED : tone === "idle" ? WIRE : toneColor(tone)}
              strokeWidth={span.style === "thin" ? Math.max(1.2, h / 4) : 1.3}
              strokeDasharray={span.style === "dashed" ? "3 2.5" : undefined}
            />
          );
        }
        return (
          <rect
            key={index}
            x={x1}
            y={y - h / 2}
            width={x2 - x1}
            height={h}
            rx={Math.min(2, h / 4)}
            fill={spanColor(tone)}
          />
        );
      })}
      {overflow ? (
        <path
          d={`M${endX} ${y - h / 2 - 1}L${endX + arrow} ${y}L${endX} ${y + h / 2 + 1}Z`}
          fill={spanColor(spans.at(-1)?.tone ?? "on")}
        />
      ) : null}
      {marks.map((mark, index) => {
        const x = timeX(scale, mark.at);
        const tone = mark.tone ?? "on";
        if (mark.shape === "due") {
          return (
            <path
              key={index}
              d={`M${x} ${y - h}V${y + h}`}
              stroke={tone === "on" ? FAINT : toneColor(tone)}
              strokeWidth={1.2}
              strokeDasharray="2 2"
            />
          );
        }
        if (mark.shape === "dot") {
          return (
            <circle
              key={index}
              cx={x}
              cy={y}
              r={h * 0.42}
              fill={PAPER}
              stroke={tone === "on" ? INK : toneColor(tone)}
              strokeWidth={1.4}
            />
          );
        }
        const s = h * 0.38;
        return (
          <g key={index} stroke={toneColor(tone === "on" ? "block" : tone)} strokeWidth={1.8}>
            <path d={`M${x} ${y - h * 0.85}V${y + h * 0.85}`} />
            <path
              d={`M${x + 2.5} ${y - h - s}l${s * 1.4} ${s * 1.4}M${x + 2.5 + s * 1.4} ${y - h - s}l${-s * 1.4} ${s * 1.4}`}
              strokeWidth={1.3}
            />
          </g>
        );
      })}
      {end !== undefined ? (
        <text
          x={endTextX(scale, spans, h)}
          y={y}
          fontSize={endSize}
          fontWeight={650}
          dominantBaseline="middle"
          fill={toneInk(endTone)}
          className="font-mono tabular-nums"
        >
          {end}
        </text>
      ) : null}
    </g>
  );
}

/**
 * A limit every row shares (a route timeout, a deadline): a vertical dashed line at `at` from
 * `y1` to `y2`, with its config name in mono above. `tone` lights it when it just fired.
 */
export function Deadline({
  scale,
  at,
  y1,
  y2,
  label,
  tone = "on",
  size = 12,
}: {
  readonly scale: TimeScale;
  readonly at: number;
  readonly y1: number;
  readonly y2: number;
  readonly label?: ReactNode;
  readonly tone?: Tone;
  readonly size?: number;
}) {
  const x = timeX(scale, at);
  const color = tone === "on" ? INK : toneColor(tone);
  return (
    <g data-tone={tone}>
      <path d={`M${x} ${y1}V${y2}`} stroke={color} strokeWidth={1.4} strokeDasharray="5 3" />
      {label ? (
        <text
          x={x}
          y={y1 - size * 0.75}
          fontSize={size}
          fontWeight={600}
          textAnchor="middle"
          dominantBaseline="middle"
          fill={tone === "on" ? INK : toneInk(tone)}
          className="font-mono"
        >
          {label}
        </text>
      ) : null}
    </g>
  );
}

/** A baseline with ticks and labels at `ticks` (ms). `format` writes each label. */
export function TimeAxis({
  scale,
  y,
  ticks,
  format = (ms) => (ms >= 1000 ? `${ms / 1000}s` : `${ms}ms`),
  size = 11,
}: {
  readonly scale: TimeScale;
  readonly y: number;
  readonly ticks: readonly number[];
  readonly format?: (ms: number) => string;
  readonly size?: number;
}) {
  return (
    <g>
      <path d={`M${scale.x} ${y}H${scale.x + scale.w}`} stroke={WIRE} strokeWidth={1} />
      {ticks.map((ms) => {
        const x = timeX(scale, ms);
        return (
          <g key={ms}>
            <path d={`M${x} ${y}V${y + 4}`} stroke={WIRE} strokeWidth={1} />
            <text
              x={x}
              y={y + 5 + size * 0.75}
              fontSize={size}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={MUTED}
              className="font-mono tabular-nums"
            >
              {format(ms)}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/**
 * A stopwatch glyph in a 28-unit box centred on (x, y), for a component that enforces a time
 * limit (a proxy with timeouts, a deadline). `share` (0 to 1) of the limit used turns the hand
 * and fills the dial in `tone`. Pass it to Node as `children` with no `glyph`.
 */
export function ClockGlyph({
  x,
  y,
  scale = 1,
  share = 0,
  tone = "on",
}: {
  readonly x: number;
  readonly y: number;
  readonly scale?: number;
  readonly share?: number;
  readonly tone?: Tone;
}) {
  const used = Math.min(1, Math.max(0, share));
  const angle = used * 2 * Math.PI - Math.PI / 2;
  const r = 9.5;
  const hand = `M0 2L${(r - 2.5) * Math.cos(angle)} ${2 + (r - 2.5) * Math.sin(angle)}`;
  const large = used > 0.5 ? 1 : 0;
  const wedge =
    used > 0 && used < 1
      ? `M0 2V${2 - r}A${r} ${r} 0 ${large} 1 ${r * Math.cos(angle)} ${2 + r * Math.sin(angle)}Z`
      : null;
  const color = tone === "on" || tone === "idle" ? INK : toneColor(tone);
  return (
    <g
      transform={`translate(${x} ${y}) scale(${scale})`}
      fill="none"
      stroke={INK}
      strokeWidth={1.5 / Math.max(scale, 0.6)}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {wedge ? <path d={wedge} fill={color} opacity={0.18} stroke="none" /> : null}
      {used >= 1 ? <circle cx={0} cy={2} r={r} fill={color} opacity={0.18} stroke="none" /> : null}
      <circle cx={0} cy={2} r={r} />
      <path d="M-2.5 -10.5H2.5M0 -10.5V-7.5M7.5 -6l1.8 -1.8" />
      <path d={hand} stroke={color} strokeWidth={1.8 / Math.max(scale, 0.6)} />
    </g>
  );
}
