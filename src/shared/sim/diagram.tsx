import type { ReactNode } from "react";

import { pathD, pointAt, type Point } from "@/shared/sim/geometry";
import {
  FAINT,
  GRID,
  INK,
  MUTED,
  PAPER,
  ROLE_FILL,
  STATE,
  toneColor,
  toneInk,
  WIRE,
  type Role,
  type Tone,
} from "@/shared/sim/palette";

/*
 * SVG primitives for stage diagrams and thumbnails (see README.md). All coordinates are in the
 * user units of the enclosing <Diagram>; components draw what the caller computed and keep no
 * state. Sizes default to the detail stage (about 1000 units wide); thumbnails pass smaller ones.
 */

/** The SVG root. Scales to its container's width; `title` is the accessible name. */
export function Diagram({
  width,
  height,
  title,
  className,
  children,
}: {
  readonly width: number;
  readonly height: number;
  readonly title: string;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={title}
      className={`block h-auto w-full font-sans ${className ?? ""}`}
    >
      {children}
    </svg>
  );
}

/* ---------- Text ---------- */

/** Short text on the diagram: lane names, units, captions. */
export function Label({
  x,
  y,
  children,
  size = 13,
  tone = "idle",
  anchor = "middle",
  weight = 400,
  mono = false,
}: {
  readonly x: number;
  readonly y: number;
  readonly children: ReactNode;
  readonly size?: number;
  /** `idle` is the muted caption grey; other tones colour it like a value. */
  readonly tone?: Tone;
  readonly anchor?: "start" | "middle" | "end";
  readonly weight?: number;
  readonly mono?: boolean;
}) {
  return (
    <text
      x={x}
      y={y}
      fontSize={size}
      fontWeight={weight}
      textAnchor={anchor}
      dominantBaseline="middle"
      fill={tone === "idle" ? MUTED : toneInk(tone)}
      className={mono ? "font-mono tabular-nums" : undefined}
    >
      {children}
    </text>
  );
}

/**
 * The number a reader should look at, placed next to what it measures: a small caption above,
 * the value in large mono, an optional line below. `tone` colours the value only.
 */
export function ValueLabel({
  x,
  y,
  value,
  caption,
  sub,
  tone = "on",
  subTone,
  size = 36,
  captionSize = 13,
  anchor = "middle",
}: {
  readonly x: number;
  /** Baseline centre of the value. */
  readonly y: number;
  readonly value: ReactNode;
  readonly caption?: ReactNode;
  readonly sub?: ReactNode;
  readonly tone?: Tone;
  readonly subTone?: Tone;
  readonly size?: number;
  readonly captionSize?: number;
  readonly anchor?: "start" | "middle" | "end";
}) {
  return (
    <g>
      {caption ? (
        <text
          x={x}
          y={y - size * 0.77 - captionSize * 0.7}
          fontSize={captionSize}
          textAnchor={anchor}
          dominantBaseline="middle"
          fill={MUTED}
        >
          {caption}
        </text>
      ) : null}
      <text
        x={x}
        y={y}
        fontSize={size}
        fontWeight={650}
        textAnchor={anchor}
        dominantBaseline="middle"
        letterSpacing="-0.02em"
        fill={toneInk(tone)}
        className="font-mono tabular-nums"
      >
        {value}
      </text>
      {sub ? (
        <text
          x={x}
          y={y + size * 0.62 + captionSize * 0.7}
          fontSize={captionSize}
          fontWeight={500}
          textAnchor={anchor}
          dominantBaseline="middle"
          fill={subTone ? toneInk(subTone) : MUTED}
          className="font-mono tabular-nums"
        >
          {sub}
        </text>
      ) : null}
    </g>
  );
}

/* ---------- Nodes and glyphs ---------- */

export type GlyphKind =
  "client" | "users" | "service" | "database" | "queue" | "cache" | "worker" | "clock" | "breaker";

/** The breaker switch: lever flat (closed), raised (open), dashed half-raised (half-open). */
export type SwitchState = "closed" | "open" | "half";

/**
 * A component glyph drawn in a 28-unit box centred on (x, y). `tone` colours the breaker
 * lever; other glyphs stay ink.
 */
export function Glyph({
  kind,
  x,
  y,
  scale = 1,
  state = "closed",
  tone = "on",
}: {
  readonly kind: GlyphKind;
  readonly x: number;
  readonly y: number;
  readonly scale?: number;
  readonly state?: SwitchState;
  readonly tone?: Tone;
}) {
  return (
    <g
      transform={`translate(${x} ${y}) scale(${scale})`}
      fill="none"
      stroke={INK}
      strokeWidth={1.5 / Math.max(scale, 0.6)}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {GLYPHS[kind](state, tone)}
    </g>
  );
}

const GLYPHS: Record<GlyphKind, (state: SwitchState, tone: Tone) => ReactNode> = {
  client: () => (
    <>
      <rect x={-11} y={-9} width={22} height={14} rx={2} />
      <path d="M-14 8H14" />
    </>
  ),
  users: () => (
    <>
      {[-8.5, 8.5].map((dx) => (
        <g key={dx} stroke={FAINT}>
          <circle cx={dx} cy={-4} r={3} />
          <path d={`M${dx - 5} 8a5 5 0 0 1 10 0`} />
        </g>
      ))}
      <circle cx={0} cy={-6} r={3.6} fill={PAPER} />
      <path d="M-6.5 8a6.5 6.5 0 0 1 13 0" fill={PAPER} />
    </>
  ),
  service: () => (
    <>
      {[-11, -2.5, 6].map((y) => (
        <g key={y}>
          <rect x={-12} y={y} width={24} height={7} rx={1.5} />
          <circle cx={7.5} cy={y + 3.5} r={0.6} fill={INK} />
        </g>
      ))}
    </>
  ),
  database: () => (
    <>
      <ellipse cx={0} cy={-9} rx={11} ry={3.6} />
      <path d="M-11 -9V9a11 3.6 0 0 0 22 0V-9" />
      <path d="M-11 0a11 3.6 0 0 0 22 0" />
    </>
  ),
  queue: () => (
    <>
      <rect x={-13} y={-7} width={26} height={14} rx={2} />
      <path d="M-5 -7V7M3 -7V7" />
    </>
  ),
  cache: () => (
    <>
      <rect x={-12} y={-10} width={24} height={20} rx={3} />
      <path d="M1.5 -6L-3.5 1H2L-1.5 7" />
    </>
  ),
  worker: () => (
    <>
      <circle cx={0} cy={0} r={5} />
      {Array.from({ length: 8 }, (_, index) => {
        const angle = (index * Math.PI) / 4;
        return (
          <path
            key={index}
            d={`M${7 * Math.cos(angle)} ${7 * Math.sin(angle)}L${10.5 * Math.cos(angle)} ${10.5 * Math.sin(angle)}`}
          />
        );
      })}
    </>
  ),
  /** A stopwatch: a component that enforces a time limit. `ClockGlyph` animates the hand. */
  clock: () => (
    <>
      <circle cx={0} cy={2} r={9.5} />
      <path d="M-2.5 -10.5H2.5M0 -10.5V-7.5M7.5 -6l1.8 -1.8" />
      <path d="M0 2V-4" />
    </>
  ),
  breaker: (state, tone) => {
    const angle = state === "open" ? -34 : state === "half" ? -15 : 0;
    const color = toneColor(tone === "idle" ? "on" : tone);
    return (
      <>
        <path d="M-24 2H-13M13 2H24" />
        <circle cx={-11} cy={2} r={2.4} fill={INK} />
        <circle cx={11} cy={2} r={2.4} fill={PAPER} />
        <path
          d="M-11 2H10"
          stroke={color}
          strokeWidth={2.6}
          strokeDasharray={state === "half" ? "4 3" : undefined}
          transform={`rotate(${angle} -11 2)`}
        />
      </>
    );
  },
};

/** How far each glyph reaches below its centre, in glyph units. */
const GLYPH_FOOT: Record<GlyphKind, number> = {
  client: 8,
  users: 8,
  service: 13,
  database: 12.6,
  queue: 7,
  cache: 10,
  worker: 10.5,
  clock: 11.5,
  breaker: 5,
};

/**
 * A component: rounded rectangle centred on (x, y) with a role pastel, a glyph and a label.
 * `tone` (a state) replaces the role fill and outline. `children` draw extra marks on top.
 */
export function Node({
  x,
  y,
  w,
  h,
  role,
  glyph,
  label,
  tone,
  switchState,
  fontSize = 15,
  glyphScale = 1.2,
  radius = 12,
  countdown,
  children,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly role: Role;
  readonly glyph?: GlyphKind;
  /** Leave out on thumbnails: the glyph then sits in the middle. */
  readonly label?: ReactNode;
  readonly tone?: Tone;
  /** For the breaker glyph. */
  readonly switchState?: SwitchState;
  readonly fontSize?: number;
  readonly glyphScale?: number;
  readonly radius?: number;
  /**
   * Share (0 to 1) of a wait still left, drawn as a ring around the node in its tone that
   * shrinks as time passes: an OPEN wait, a timeout, a TTL.
   */
  readonly countdown?: number;
  readonly children?: ReactNode;
}) {
  const stateTone = tone === "fail" || tone === "block" || tone === "probe" ? tone : undefined;
  const fill = stateTone ? STATE[stateTone].soft : ROLE_FILL[role];
  const stroke = stateTone ? STATE[stateTone].strong : INK;
  const labelY = y + h / 2 - fontSize * 1.05;
  // In a short node the glyph moves up so its foot stays 3 units above the label's glyph box.
  const glyphY = label
    ? Math.min(
        y - fontSize * 0.55,
        labelY - fontSize * 0.69 - 3 - (GLYPH_FOOT[glyph ?? "client"] + 0.75) * glyphScale,
      )
    : y;
  return (
    <g data-tone={stateTone}>
      {countdown !== undefined ? (
        <rect
          x={x - w / 2 - 6}
          y={y - h / 2 - 6}
          width={w + 12}
          height={h + 12}
          rx={radius + 4}
          fill="none"
          stroke={stroke}
          strokeWidth={3}
          pathLength={100}
          strokeDasharray={`${Math.min(1, Math.max(0, countdown)) * 100} 100`}
        />
      ) : null}
      <rect
        x={x - w / 2}
        y={y - h / 2}
        width={w}
        height={h}
        rx={radius}
        fill={fill}
        stroke={stroke}
        strokeWidth={stateTone ? 2 : 1.4}
      />
      {glyph ? (
        <Glyph
          kind={glyph}
          x={x}
          y={glyphY}
          scale={glyphScale}
          state={switchState}
          tone={stateTone ?? "on"}
        />
      ) : null}
      {label ? (
        <text
          x={x}
          y={labelY}
          fontSize={fontSize}
          fontWeight={600}
          textAnchor="middle"
          dominantBaseline="middle"
          fill={INK}
        >
          {label}
        </text>
      ) : null}
      {children}
    </g>
  );
}

/**
 * A transaction or actor lane for timelines (write skew, sagas): a label chip at the left and
 * a time line to the right. Place events on it with StepBadge or Packet at y.
 */
export function TxLane({
  x,
  y,
  w,
  label,
  role = "client",
  tone,
  chipWidth = 36,
  fontSize = 12,
  gaps = [],
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly label: ReactNode;
  readonly role?: Role;
  readonly tone?: Tone;
  readonly chipWidth?: number;
  readonly fontSize?: number;
  /** x ranges where the line breaks, e.g. around a row's end text (`timeRowEndExtent`). */
  readonly gaps?: readonly (readonly [number, number])[];
}) {
  const chipHeight = fontSize * 1.9;
  const stateTone = tone === "fail" || tone === "block" || tone === "probe" ? tone : undefined;
  let line = "";
  let from = x + chipWidth;
  for (const [g1, g2] of [...gaps].sort((a, b) => a[0] - b[0])) {
    if (g2 <= from || g1 >= x + w) continue;
    if (g1 > from) line += `M${from} ${y}H${g1}`;
    from = Math.max(from, g2);
  }
  if (from < x + w) line += `M${from} ${y}H${x + w}`;
  return (
    <g>
      {line ? <path d={line} stroke={WIRE} strokeWidth={1.4} /> : null}
      <rect
        x={x}
        y={y - chipHeight / 2}
        width={chipWidth}
        height={chipHeight}
        rx={chipHeight / 3}
        fill={stateTone ? STATE[stateTone].soft : ROLE_FILL[role]}
        stroke={stateTone ? STATE[stateTone].strong : INK}
        strokeWidth={1.3}
      />
      <text
        x={x + chipWidth / 2}
        y={y}
        fontSize={fontSize}
        fontWeight={700}
        textAnchor="middle"
        dominantBaseline="central"
        fill={INK}
        className="font-mono"
      >
        {label}
      </text>
    </g>
  );
}

/* ---------- Lanes and packets ---------- */

/**
 * A wire between components. `tone` follows the traffic on it (idle grey, healthy ink, or a
 * state); `weight` is the stroke width, so load can thicken it (see `loadWeight`).
 */
export function Lane({
  points,
  tone = "idle",
  weight = 1.6,
  dashed = false,
  arrow = true,
}: {
  readonly points: readonly Point[];
  readonly tone?: Tone;
  readonly weight?: number;
  readonly dashed?: boolean;
  readonly arrow?: boolean;
}) {
  const color = toneColor(tone);
  const end = points.at(-1);
  const before = points.at(-2);
  let head: string | null = null;
  if (arrow && end && before) {
    const angle = Math.atan2(end[1] - before[1], end[0] - before[0]);
    const size = 5 + weight * 1.2;
    const back = (offset: number) =>
      `${end[0] - size * Math.cos(angle + offset)} ${end[1] - size * Math.sin(angle + offset)}`;
    head = `M${end[0]} ${end[1]}L${back(0.45)}L${back(-0.45)}Z`;
  }
  return (
    <g data-tone={tone}>
      <path
        d={pathD(points)}
        fill="none"
        stroke={color}
        strokeWidth={weight}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={dashed ? `${4 + weight} ${4 + weight}` : undefined}
      />
      {head ? <path d={head} fill={color} /> : null}
    </g>
  );
}

/** Stroke width for a lane carrying `rate`, from `min` growing by one unit per `per`, to `max`. */
export function loadWeight(rate: number, per: number, min = 1.6, max = 7): number {
  return Math.min(max, min + rate / per);
}

/**
 * A request travelling along `points`, at share `t` of the way. Healthy packets are white with
 * an ink outline; state packets are filled; `mark="x"` adds a white cross (a failed response).
 */
export function Packet({
  points,
  t,
  tone = "on",
  r = 7,
  mark,
}: {
  readonly points: readonly Point[];
  readonly t: number;
  readonly tone?: Tone;
  readonly r?: number;
  readonly mark?: "x";
}) {
  const [x, y] = pointAt(points, t);
  const healthy = tone === "on" || tone === "idle";
  const s = r * 0.45;
  return (
    <g>
      <circle
        cx={x}
        cy={y}
        r={r}
        fill={healthy ? PAPER : toneColor(tone)}
        stroke={healthy ? INK : toneColor(tone)}
        strokeWidth={Math.max(1, r / 4.5)}
      />
      {mark === "x" ? (
        <path
          d={`M${x - s} ${y - s}L${x + s} ${y + s}M${x + s} ${y - s}L${x - s} ${y + s}`}
          stroke={PAPER}
          strokeWidth={Math.max(1, r / 4.5)}
        />
      ) : null}
    </g>
  );
}

/**
 * A numbered step on a lane. It lights up (fills) while something is on its lane: ink for
 * healthy traffic, the state colour otherwise. `label` is the step's short name beside it.
 */
export function StepBadge({
  x,
  y,
  n,
  tone = "idle",
  r = 13,
  label,
  labelAt = "above",
}: {
  readonly x: number;
  readonly y: number;
  readonly n: number | string;
  readonly tone?: Tone;
  readonly r?: number;
  readonly label?: ReactNode;
  readonly labelAt?: "above" | "below";
}) {
  const lit = tone !== "idle";
  // The label clears a ring drawn at r + 4 around the current step by 3 units: its glyph box
  // runs 0.51 em below and 0.69 em above the middle baseline.
  const labelSize = r + 0.5;
  const labelY =
    labelAt === "above" ? y - r - 7.7 - labelSize * 0.51 : y + r + 7.7 + labelSize * 0.69;
  return (
    <g data-step={n} data-lit={lit || undefined}>
      <circle
        cx={x}
        cy={y}
        r={r}
        fill={lit ? toneColor(tone) : PAPER}
        stroke={lit ? toneColor(tone) : WIRE}
        strokeWidth={1.4}
      />
      <text
        x={x}
        y={y + 0.5}
        fontSize={r}
        fontWeight={700}
        textAnchor="middle"
        dominantBaseline="central"
        fill={lit ? PAPER : FAINT}
        className="font-mono"
      >
        {n}
      </text>
      {label ? (
        <text
          x={x}
          y={labelY}
          fontSize={labelSize}
          textAnchor="middle"
          dominantBaseline="middle"
          fill={lit ? (tone === "on" ? INK : toneInk(tone)) : FAINT}
        >
          {label}
        </text>
      ) : null}
    </g>
  );
}

/**
 * A circular arrow at (x, y): this component retries. Grey when it isn't retrying now, in
 * `tone` when it is.
 */
export function LoopMark({
  x,
  y,
  size = 14,
  tone = "on",
}: {
  readonly x: number;
  readonly y: number;
  readonly size?: number;
  readonly tone?: Tone;
}) {
  const s = size / 14;
  return (
    <g
      transform={`translate(${x} ${y}) scale(${s})`}
      fill="none"
      stroke={toneColor(tone)}
      strokeWidth={1.6 / Math.max(s, 0.6)}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M-5 3a6 6 0 1 0 2-7" />
      <path d="M-6 -7l1.5 3.5l3.5 -1.5" />
    </g>
  );
}

/* ---------- Gauges ---------- */

/**
 * A thin horizontal gauge: `value` and `threshold` are shares from 0 to 1. The fill takes
 * `tone`; the threshold is a short tick with an optional label under it.
 */
export function Meter({
  x,
  y,
  w,
  h = 3,
  value,
  threshold,
  thresholdLabel,
  tone = "on",
  labelSize = 11,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h?: number;
  readonly value: number;
  readonly threshold?: number;
  readonly thresholdLabel?: ReactNode;
  readonly tone?: Tone;
  readonly labelSize?: number;
}) {
  const clamp = (share: number) => Math.min(1, Math.max(0, share));
  const tick = threshold === undefined ? undefined : x + w * clamp(threshold);
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={GRID} />
      <rect x={x} y={y} width={w * clamp(value)} height={h} fill={toneColor(tone)} />
      {tick !== undefined ? (
        <>
          <rect x={tick - 0.8} y={y - h - 2} width={1.6} height={h * 3 + 4} fill={INK} />
          {thresholdLabel ? (
            <text
              x={tick}
              y={y + 2 * h + 5 + labelSize * 0.66}
              fontSize={labelSize}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={MUTED}
              className="font-mono"
            >
              {thresholdLabel}
            </text>
          ) : null}
        </>
      ) : null}
    </g>
  );
}

/**
 * A row of `slots` cells: a sliding window, a queue, a token bucket. `tones[i]` fills cell i
 * (`on` draws a neutral grey, a state tone its colour); cells past the list are empty.
 * `dashed` draws every cell as an empty dashed outline (a window that is not recording).
 */
export function Cells({
  x,
  y,
  w,
  h,
  slots,
  tones,
  gap = 2,
  dashed = false,
}: {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly slots: number;
  readonly tones: readonly Tone[];
  readonly gap?: number;
  readonly dashed?: boolean;
}) {
  const cell = Math.max(1, (w - gap * (slots - 1)) / slots);
  return (
    <g>
      {Array.from({ length: slots }, (_, index) => {
        const tone = dashed ? undefined : tones[index];
        const filled = tone !== undefined && tone !== "idle";
        return (
          <rect
            key={index}
            x={x + index * (cell + gap)}
            y={y}
            width={cell}
            height={h}
            rx={Math.min(2, cell / 4)}
            fill={!filled ? (dashed ? "none" : PAPER) : tone === "on" ? FAINT : toneColor(tone)}
            stroke={filled ? "none" : dashed ? WIRE : GRID}
            strokeDasharray={dashed ? "3 2" : undefined}
          />
        );
      })}
    </g>
  );
}
