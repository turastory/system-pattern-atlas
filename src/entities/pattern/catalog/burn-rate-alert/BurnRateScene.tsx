import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/burn-rate-alert/copy";
import {
  between,
  CASE,
  type Case,
  CASES,
  type Interval,
  LINE,
  OUTCOME,
  type Point,
  RATIO,
  SCENE_TIMING,
  type SceneId,
  STEADY_RATIO_24H,
  type Strategy,
} from "@/entities/pattern/catalog/burn-rate-alert/simulation";
import {
  axisX,
  BAND,
  clip,
  FIRE,
  FIRE_SOFT,
  GUIDE,
  hms,
  OVER,
  pct,
  UNDER,
} from "@/entities/pattern/catalog/burn-rate-alert/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const PLOT0 = 84;

type Copy = (typeof COPY)["ko" | "en"];

function Frame({
  copy,
  scene,
  height,
  children,
}: {
  copy: Copy;
  scene: SceneId;
  height: number;
  children: ReactNode;
}) {
  return (
    <Diagram width={WIDTH} height={height} title={copy.title}>
      <Label x={X0} y={10} anchor="start" size={10} mono>
        {copy.header[scene]}
      </Label>
      {children}
    </Diagram>
  );
}

interface Axis {
  readonly from: number;
  readonly to: number;
}
const xOf = (axis: Axis, s: number) => axisX(s, axis.from, axis.to, PLOT0, X1);

/** An error ratio over time, red where it is over `line`, with `line` dashed. */
function RatioRow({
  axis,
  now,
  points,
  top,
  height,
  max,
  line,
  label,
}: {
  axis: Axis;
  now: number;
  points: readonly Point[];
  top: number;
  height: number;
  max: number;
  line?: number;
  label: string;
}) {
  const y = (v: number) => top + height - Math.min(1, v / max) * height;
  const shown = between(points, axis.from, Math.min(axis.to, now)).filter((p) =>
    Number.isFinite(p.v),
  );
  return (
    <g>
      <Label x={X0} y={top + 6} anchor="start" size={9} mono tone="on">
        {label}
      </Label>
      {line === undefined ? null : (
        <Label x={X0} y={top + 17} anchor="start" size={8} mono>
          {`> ${pct(line)}`}
        </Label>
      )}
      <line
        x1={PLOT0}
        x2={X1}
        y1={top + height}
        y2={top + height}
        stroke={WIRE}
        strokeWidth={0.6}
      />
      {line === undefined ? null : (
        <line
          x1={PLOT0}
          x2={X1}
          y1={y(line)}
          y2={y(line)}
          stroke={GUIDE}
          strokeWidth={0.8}
          strokeDasharray="3 2"
        />
      )}
      {shown.slice(1).map((p, i) => (
        <line
          key={p.s}
          x1={xOf(axis, shown[i]!.s)}
          x2={xOf(axis, p.s)}
          y1={y(shown[i]!.v)}
          y2={y(p.v)}
          stroke={line !== undefined && p.v >= line ? OVER : UNDER}
          strokeWidth={1.3}
        />
      ))}
    </g>
  );
}

/** When a strategy was firing: red blocks on a grey track, drawn up to `now`. */
function FiringRow({
  axis,
  now,
  firing,
  top,
  label,
}: {
  axis: Axis;
  now: number;
  firing: readonly Interval[];
  top: number;
  label: string;
}) {
  const h = 9;
  return (
    <g>
      <Label x={X0} y={top + h / 2} anchor="start" size={9} mono tone="on">
        {label}
      </Label>
      <rect x={PLOT0} y={top} width={X1 - PLOT0} height={h} fill="#f3f4f6" />
      {firing.map((interval) => {
        const part = clip(interval, axis.from, Math.min(axis.to, now));
        if (!part) return null;
        const a = xOf(axis, part[0]);
        const b = Math.max(a + 0.8, xOf(axis, part[1]));
        return <rect key={interval[0]} x={a} y={top} width={b - a} height={h} fill={FIRE} />;
      })}
    </g>
  );
}

function CaseBand({ axis, c, top, bottom }: { axis: Axis; c: Case; top: number; bottom: number }) {
  const a = xOf(axis, 0);
  const b = xOf(axis, CASE[c].minutes * 60);
  return <rect x={a} y={top} width={b - a} height={bottom - top} fill={BAND} />;
}

function Ticks({
  axis,
  marks,
  y,
  label,
}: {
  axis: Axis;
  marks: readonly number[];
  y: number;
  label: (s: number) => string;
}) {
  return (
    <g>
      {marks.map((s) => (
        <Label key={s} x={xOf(axis, s)} y={y} size={8.5} mono>
          {label(s)}
        </Label>
      ))}
    </g>
  );
}

/** Chapter 1: the steady case within the SLO, and every time the 10m threshold fired. */
function ThresholdScene({ copy, progress }: { copy: Copy; progress: number }) {
  const axis = { from: -3600, to: 93600 };
  const now = axis.from + progress * (axis.to - axis.from);
  const out = OUTCOME.threshold.steady;
  const shown = out.firing.filter(([a]) => a <= now).length;
  return (
    <Frame copy={copy} scene="threshold" height={150}>
      <CaseBand axis={axis} c="steady" top={22} bottom={96} />
      <RatioRow
        axis={axis}
        now={now}
        points={RATIO.steady["10m"]}
        top={26}
        height={44}
        max={0.0018}
        line={LINE.threshold}
        label={copy.ratio("10m")}
      />
      <FiringRow
        axis={axis}
        now={now}
        firing={out.firing}
        top={80}
        label={copy.strategy.threshold}
      />
      <Ticks axis={axis} marks={[0, 43200, 86400]} y={104} label={(s) => copy.axisH(s / 3600)} />
      <Label x={X0} y={122} anchor="start" size={9.5} mono weight={700} tone="fail">
        {copy.pages(shown)}
      </Label>
      {progress >= 1 ? (
        <Label x={X0} y={138} anchor="start" size={9} mono tone="probe">
          {copy.sloMet(pct(STEADY_RATIO_24H, 4))}
        </Label>
      ) : null}
    </Frame>
  );
}

/** Detect and reset labels for one strategy in one case, shown once the run is drawn. */
function outcomeText(copy: Copy, strategy: Strategy, c: Case): string {
  const out = OUTCOME[strategy][c];
  if (out.detectS === null) return copy.never;
  return `${copy.detect(out.detectS)}, ${copy.reset(out.resetS!)}`;
}

/** Chapter 2: the sharp outage against the 1h window alone. */
function SingleScene({ copy, progress }: { copy: Copy; progress: number }) {
  const axis = { from: -1800, to: 5400 };
  const now = axis.from + progress * (axis.to - axis.from);
  const out = OUTCOME.single.sharp;
  return (
    <Frame copy={copy} scene="single" height={176}>
      <CaseBand axis={axis} c="sharp" top={22} bottom={124} />
      <RatioRow
        axis={axis}
        now={now}
        points={RATIO.sharp["5m"]}
        top={26}
        height={32}
        max={0.22}
        label={copy.ratio("5m")}
      />
      <RatioRow
        axis={axis}
        now={now}
        points={RATIO.sharp["1h"]}
        top={66}
        height={32}
        max={0.11}
        line={LINE.fast}
        label={copy.ratio("1h")}
      />
      <FiringRow axis={axis} now={now} firing={out.firing} top={110} label={copy.strategy.single} />
      <Ticks axis={axis} marks={[0, 1800, 3600]} y={132} label={(s) => copy.axisMin(s / 60)} />
      {progress >= 1 ? (
        <g>
          <Label x={X0} y={150} anchor="start" size={9} mono weight={700} tone="fail">
            {outcomeText(copy, "single", "sharp")}
          </Label>
          <Label x={X0} y={165} anchor="start" size={9} mono>
            {copy.budget(pct(out.budgetAtDetect!))}
          </Label>
        </g>
      ) : null}
    </Frame>
  );
}

/** Chapter 3: the slow leak, missed by the 1h window, caught by the 6h one. */
function LeakScene({ copy, progress }: { copy: Copy; progress: number }) {
  const axis = { from: -3600, to: 36000 };
  const now = axis.from + progress * (axis.to - axis.from);
  return (
    <Frame copy={copy} scene="leak" height={188}>
      <CaseBand axis={axis} c="leak" top={22} bottom={134} />
      <RatioRow
        axis={axis}
        now={now}
        points={RATIO.leak["1h"]}
        top={26}
        height={30}
        max={0.018}
        line={LINE.fast}
        label={copy.ratio("1h")}
      />
      <RatioRow
        axis={axis}
        now={now}
        points={RATIO.leak["6h"]}
        top={64}
        height={30}
        max={0.0105}
        line={LINE.slow}
        label={copy.ratio("6h")}
      />
      <FiringRow
        axis={axis}
        now={now}
        firing={OUTCOME.single.leak.firing}
        top={104}
        label={copy.strategy.single}
      />
      <FiringRow
        axis={axis}
        now={now}
        firing={OUTCOME.multiburn.leak.firing}
        top={119}
        label={copy.strategy.multiburn}
      />
      <Ticks axis={axis} marks={[0, 14400, 28800]} y={142} label={(s) => copy.axisH(s / 3600)} />
      {progress >= 1 ? (
        <g>
          <Label x={X0} y={160} anchor="start" size={9} mono weight={700} tone="fail">
            {`${copy.strategy.multiburn}: ${copy.detect(OUTCOME.multiburn.leak.detectS!)}`}
          </Label>
          <Label x={X0} y={175} anchor="start" size={9} mono>
            {`${copy.budget(pct(OUTCOME.multiburn.leak.budgetAtDetect!))}, ${copy.strategy.single}: ${copy.never}`}
          </Label>
        </g>
      ) : null}
    </Frame>
  );
}

/** Chapter 4: the sharp outage again, long windows alone against long and short windows. */
function MultiwindowScene({ copy, progress }: { copy: Copy; progress: number }) {
  const axis = { from: -1800, to: 5400 };
  const now = axis.from + progress * (axis.to - axis.from);
  const rows: readonly Strategy[] = ["multiburn", "fastpair", "multiwindow"];
  return (
    <Frame copy={copy} scene="multiwindow" height={192}>
      <CaseBand axis={axis} c="sharp" top={22} bottom={110} />
      <RatioRow
        axis={axis}
        now={now}
        points={RATIO.sharp["5m"]}
        top={26}
        height={30}
        max={0.22}
        label={copy.ratio("5m")}
      />
      {rows.map((strategy, i) => (
        <FiringRow
          key={strategy}
          axis={axis}
          now={now}
          firing={OUTCOME[strategy].sharp.firing}
          top={66 + i * 15}
          label={copy.strategy[strategy]}
        />
      ))}
      <Ticks axis={axis} marks={[0, 1800, 3600]} y={118} label={(s) => copy.axisMin(s / 60)} />
      {progress >= 1
        ? rows.map((strategy, i) => (
            <Label
              key={strategy}
              x={X0}
              y={136 + i * 15}
              anchor="start"
              size={9}
              mono
              weight={strategy === "multiburn" ? 400 : 700}
              tone={strategy === "multiburn" ? "fail" : "probe"}
            >
              {`${copy.strategy[strategy]}: ${copy.reset(OUTCOME[strategy].sharp.resetS!)}`}
            </Label>
          ))
        : null}
    </Frame>
  );
}

/** Hours and minutes past an hour, minutes and seconds below it. */
function short(copy: Copy, seconds: number): string {
  const { h, m, s } = hms(seconds);
  return h ? copy.duration(h * 3600 + m * 60) : copy.duration(m * 60 + s);
}

/** Chapter 5: per case and strategy, time to fire and to stop, or how many times it fired. */
function MatrixScene({ copy, progress }: { copy: Copy; progress: number }) {
  const rows: readonly Strategy[] = ["threshold", "single", "multiburn", "multiwindow"];
  const C0 = 74;
  const CW = 69.5;
  const top = 44;
  const RH = 30;
  const timed = (c: Case) => c === "sharp" || c === "leak";
  return (
    <Frame copy={copy} scene="matrix" height={top + rows.length * RH + 34}>
      {CASES.map((c, j) => (
        <Label key={c} x={C0 + j * CW + CW / 2} y={top - 18} size={8.5} mono weight={700} tone="on">
          {copy.case[c]}
        </Label>
      ))}
      {rows.map((strategy, i) => {
        if (progress < i / rows.length) return null;
        const y = top + i * RH;
        return (
          <g key={strategy}>
            <Label x={X0} y={y + 4} anchor="start" size={8.5} mono tone="on">
              {copy.strategy[strategy]}
            </Label>
            {CASES.map((c, j) => {
              const out = OUTCOME[strategy][c];
              const cx = C0 + j * CW;
              const isFired = out.detectS !== null;
              const lines = !isFired
                ? [copy.none]
                : timed(c)
                  ? [short(copy, out.detectS!), short(copy, out.resetS!)]
                  : [`${copy.columns.pages} ${out.episodes}`];
              const isWanted = timed(c) === isFired;
              return (
                <g key={c}>
                  <rect
                    x={cx + 2}
                    y={y - 11}
                    width={CW - 4}
                    height={26}
                    rx={2}
                    fill={isWanted ? "#eef4fb" : FIRE_SOFT}
                  />
                  {lines.map((text, k) => (
                    <Label
                      key={k}
                      x={cx + CW / 2}
                      y={y + (lines.length === 1 ? 2 : -3 + k * 11)}
                      size={8}
                      mono
                      weight={k === 0 ? 700 : 400}
                      tone={isWanted ? "probe" : "fail"}
                    >
                      {text}
                    </Label>
                  ))}
                </g>
              );
            })}
          </g>
        );
      })}
      <Label x={X0} y={top + rows.length * RH + 6} anchor="start" size={8} mono>
        {`${copy.columns.detect} / ${copy.columns.reset}`}
      </Label>
    </Frame>
  );
}

/** One chapter's scene, looping its view of the recorded run. */
export function BurnRateScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "threshold") return <ThresholdScene copy={copy} progress={progress} />;
  if (scene === "single") return <SingleScene copy={copy} progress={progress} />;
  if (scene === "leak") return <LeakScene copy={copy} progress={progress} />;
  if (scene === "multiwindow") return <MultiwindowScene copy={copy} progress={progress} />;
  return <MatrixScene copy={copy} progress={progress} />;
}
