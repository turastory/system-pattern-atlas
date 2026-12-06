import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/golden-signals/copy";
import {
  between,
  CROSS,
  INCIDENTS,
  type Incident,
  PEAK,
  type Point,
  SATURATION,
  SCENE_TIMING,
  type SceneId,
  SERIES,
  SIGNAL_SERIES,
  SIGNALS,
  type Signal,
  SPLIT,
  THRESHOLD,
  WINDOW,
} from "@/entities/pattern/catalog/golden-signals/simulation";
import {
  axisX,
  BAND,
  GUIDE,
  ms,
  ms1,
  OVER,
  pct,
  segments,
  UNDER,
} from "@/entities/pattern/catalog/golden-signals/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { STATE, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;
const PLOT0 = 80;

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
      <Label x={X0} y={10} anchor="start" size={10.5} mono>
        {copy.header[scene]}
      </Label>
      {children}
    </Diagram>
  );
}

/** How a signal's value reads in a label. */
function format(signal: Signal, value: number): string {
  if (signal === "latency") return ms(value);
  if (signal === "traffic") return `${Math.round(value)}/s`;
  return pct(value);
}

interface RowProps {
  readonly points: readonly Point[];
  readonly from: number;
  readonly to: number;
  readonly now: number;
  readonly top: number;
  readonly height: number;
  readonly max: number;
  readonly threshold?: number;
  readonly color?: string;
}

/** One signal over time: the line, red past the threshold, and the dashed threshold. */
function Row({ points, from, to, now, top, height, max, threshold, color }: RowProps) {
  const x = (s: number) => axisX(s, from, to, PLOT0, X1);
  const y = (v: number) => top + height - Math.min(1, v / max) * height;
  const shown = between(points, from, Math.min(to, now));
  return (
    <g>
      <line
        x1={PLOT0}
        x2={X1}
        y1={top + height}
        y2={top + height}
        stroke={WIRE}
        strokeWidth={0.6}
      />
      {threshold === undefined ? null : (
        <line
          x1={PLOT0}
          x2={X1}
          y1={y(threshold)}
          y2={y(threshold)}
          stroke={GUIDE}
          strokeWidth={0.8}
          strokeDasharray="3 2"
        />
      )}
      {segments(shown, threshold ?? Infinity).map(({ from: a, to: b, isOver }) => (
        <line
          key={b.s}
          x1={x(a.s)}
          x2={x(b.s)}
          y1={y(a.v)}
          y2={y(b.v)}
          stroke={color ?? (isOver ? OVER : UNDER)}
          strokeWidth={1.4}
        />
      ))}
    </g>
  );
}

const ROW_TOP = 24;
const ROW_H = 22;
const ROW_GAP = 30;

function Band({ from, to, a, b, top, bottom }: Record<string, number>) {
  const x = (s: number) => axisX(s, from!, to!, PLOT0, X1);
  return <rect x={x(a!)} y={top} width={x(b!) - x(a!)} height={bottom! - top!} fill={BAND} />;
}

function TimeAxis({
  copy,
  from,
  to,
  marks,
  y,
}: {
  copy: Copy;
  from: number;
  to: number;
  marks: number[];
  y: number;
}) {
  return (
    <g>
      {marks.map((s) => (
        <Label key={s} x={axisX(s, from, to, PLOT0, X1)} y={y} size={8.5} mono>
          {copy.axisS(s)}
        </Label>
      ))}
    </g>
  );
}

/** Chapters 1, 2 and 4: all four signals around one incident; the incident's signal is named. */
function PanelScene({
  copy,
  incident,
  progress,
}: {
  copy: Copy;
  incident: Incident;
  progress: number;
}) {
  const [a, b] = WINDOW[incident];
  const from = a - 14;
  const to = b + 14;
  const now = from + progress * (to - from);
  const bottom = ROW_TOP + 3 * ROW_GAP + ROW_H;
  const crossed = SIGNALS.filter((signal) => CROSS[incident][signal] !== null);
  const first = Math.min(...crossed.map((signal) => CROSS[incident][signal]!));
  return (
    <Frame copy={copy} scene={incident} height={bottom + 32}>
      <Band from={from} to={to} a={a} b={b} top={ROW_TOP - 4} bottom={bottom} />
      {SIGNALS.map((signal, i) => {
        const top = ROW_TOP + i * ROW_GAP;
        const points = SIGNAL_SERIES[signal];
        const inWindow = between(points, from, to)
          .map((p) => p.v)
          .filter(Number.isFinite);
        const max = Math.max(THRESHOLD[signal] * 1.8, ...inWindow) * 1.05;
        const isHit = CROSS[incident][signal] !== null;
        return (
          <g key={signal}>
            <Label
              x={X0}
              y={top + 8}
              anchor="start"
              size={9}
              mono
              weight={isHit ? 700 : 400}
              tone={isHit ? "fail" : "on"}
            >
              {copy.signal[signal]}
            </Label>
            {progress >= 1 ? (
              <Label x={X0} y={top + 19} anchor="start" size={8} mono>
                {copy.max(format(signal, PEAK[incident][signal]))}
              </Label>
            ) : null}
            <Row
              points={points}
              from={from}
              to={to}
              now={now}
              top={top}
              height={ROW_H}
              max={max}
              threshold={THRESHOLD[signal]}
            />
          </g>
        );
      })}
      <TimeAxis copy={copy} from={from} to={to} marks={[a, b]} y={bottom + 9} />
      {progress >= 1 ? (
        <Label x={X0} y={bottom + 25} anchor="start" size={9.5} mono weight={700} tone="fail">
          {copy.crossed(crossed.map((signal) => copy.signal[signal]).join(", "), first)}
        </Label>
      ) : null}
    </Frame>
  );
}

/** Chapter 3: during the fast 500s, the mean of all requests against the successful ones. */
function SplitScene({ copy, progress }: { copy: Copy; progress: number }) {
  const [a, b] = WINDOW.errors;
  const from = a - 10;
  const to = b + 10;
  const L0 = 34;
  const L1 = 214;
  const top = 26;
  const H = 104;
  const max = 0.03;
  const now = from + progress * (to - from);
  const x = (s: number) => axisX(s, from, to, L0, L1);
  const y = (v: number) => top + H - Math.min(1, v / max) * H;
  const lines = [
    {
      points: SERIES.avgOk,
      color: UNDER,
      label: `${copy.avgOk} ${ms1(SPLIT.avgOk)}`,
      at: SPLIT.avgOk,
      tone: "probe",
    },
    {
      points: SERIES.avgAll,
      color: OVER,
      label: `${copy.avgAll} ${ms1(SPLIT.avgAll)}`,
      at: SPLIT.avgAll,
      tone: "fail",
    },
    {
      points: SERIES.p50Error,
      color: STATE.block.strong,
      label: `${copy.p50Error} ${ms1(SPLIT.p50Error)}`,
      at: SPLIT.p50Error,
      tone: "block",
    },
  ] as const;
  return (
    <Frame copy={copy} scene="split" height={top + H + 26}>
      <rect x={x(a)} y={top} width={x(b) - x(a)} height={H} fill={BAND} />
      {[0, 0.01, 0.02, 0.03].map((v) => (
        <g key={v}>
          <line
            x1={L0}
            x2={L1}
            y1={y(v)}
            y2={y(v)}
            stroke={v === 0 ? WIRE : "#eceef2"}
            strokeWidth={0.6}
          />
          <Label x={L0 - 4} y={y(v) + 3} anchor="end" size={8} mono>
            {`${v * 1000}`}
          </Label>
        </g>
      ))}
      {lines.map((line) =>
        segments(between(line.points, from, Math.min(to, now)), Infinity).map(
          ({ from: p, to: q }) => (
            <line
              key={`${line.label}-${q.s}`}
              x1={x(p.s)}
              x2={x(q.s)}
              y1={y(p.v)}
              y2={y(q.v)}
              stroke={line.color}
              strokeWidth={1.4}
            />
          ),
        ),
      )}
      {progress >= 1
        ? lines.map((line) => (
            <Label
              key={line.label}
              x={L1 + 8}
              y={y(line.at) + 3}
              anchor="start"
              size={8.5}
              mono
              weight={700}
              tone={line.tone}
            >
              {line.label}
            </Label>
          ))
        : null}
      {[a, b].map((s) => (
        <Label key={s} x={x(s)} y={top + H + 10} size={8.5} mono>
          {copy.axisS(s)}
        </Label>
      ))}
      <Label x={L0 - 4} y={top + H + 20} anchor="end" size={8} mono>
        ms
      </Label>
    </Frame>
  );
}

/** Chapter 5: the ramp; saturation crosses before latency, and served stops following sent. */
function SaturationScene({ copy, progress }: { copy: Copy; progress: number }) {
  const [a, b] = WINDOW.saturation;
  const from = a - 10;
  const to = b + 20;
  const now = from + progress * (to - from);
  const top0 = 40;
  const sent = SATURATION.sentPerSecond.map((v, s) => ({ s: s + 0.5, v }));
  const rows = [
    {
      label: copy.signal.saturation,
      points: SERIES.utilization,
      max: 1.05,
      threshold: THRESHOLD.saturation,
    },
    { label: copy.queued, points: SERIES.queued, max: SATURATION.queuedPeak * 1.05 },
    {
      label: copy.signal.latency,
      points: SERIES.p99Ok,
      max: PEAK.saturation.latency * 1.05,
      threshold: THRESHOLD.latency,
    },
    { label: copy.servedSent, points: SERIES.traffic, max: 450, extra: sent },
  ];
  const bottom = top0 + 3 * ROW_GAP + ROW_H;
  const x = (s: number) => axisX(s, from, to, PLOT0, X1);
  const marks = [
    {
      s: a + CROSS.saturation.saturation!,
      text: copy.crossAt(copy.signalShort.saturation, a + CROSS.saturation.saturation!),
      anchor: "end",
    },
    {
      s: a + CROSS.saturation.latency!,
      text: copy.crossAt(copy.signalShort.latency, a + CROSS.saturation.latency!),
      anchor: "start",
    },
  ] as const;
  return (
    <Frame copy={copy} scene="saturation" height={bottom + 16}>
      <Band from={from} to={to} a={a} b={b} top={top0 - 4} bottom={bottom} />
      {rows.map((row, i) => {
        const top = top0 + i * ROW_GAP;
        return (
          <g key={row.label}>
            <Label x={X0} y={top + 8} anchor="start" size={9} mono tone="on">
              {row.label}
            </Label>
            {row.extra ? (
              <Row
                points={row.extra}
                from={from}
                to={to}
                now={now}
                top={top}
                height={ROW_H}
                max={row.max}
                color={GUIDE}
              />
            ) : null}
            <Row
              points={row.points}
              from={from}
              to={to}
              now={now}
              top={top}
              height={ROW_H}
              max={row.max}
              threshold={row.threshold}
              color={row.threshold === undefined ? UNDER : undefined}
            />
          </g>
        );
      })}
      {marks.map((mark) =>
        now >= mark.s ? (
          <g key={mark.text}>
            <line
              x1={x(mark.s)}
              x2={x(mark.s)}
              y1={top0 - 6}
              y2={bottom}
              stroke={OVER}
              strokeWidth={0.8}
              strokeDasharray="2 2"
            />
            <Label
              x={x(mark.s) + (mark.anchor === "end" ? -3 : 3)}
              y={top0 - 14}
              anchor={mark.anchor}
              size={8.5}
              mono
              weight={700}
              tone="fail"
            >
              {mark.text}
            </Label>
          </g>
        ) : null,
      )}
      <TimeAxis copy={copy} from={from} to={to} marks={[a, b]} y={bottom + 10} />
    </Frame>
  );
}

/** Chapter 6: which signal crossed in which incident, and after how many seconds. */
function MatrixScene({ copy, progress }: { copy: Copy; progress: number }) {
  const C0 = 104;
  const CW = 60;
  const top = 48;
  const RH = 26;
  return (
    <Frame copy={copy} scene="matrix" height={top + INCIDENTS.length * RH + 6}>
      {SIGNALS.map((signal, j) => (
        <Label
          key={signal}
          x={C0 + j * CW + CW / 2}
          y={top - 20}
          size={9}
          mono
          weight={700}
          tone="on"
        >
          {copy.signalShort[signal]}
        </Label>
      ))}
      {INCIDENTS.map((incident, i) => {
        if (progress < i / INCIDENTS.length) return null;
        const y = top + i * RH;
        return (
          <g key={incident}>
            <Label x={X0} y={y + 4} anchor="start" size={9} mono tone="on">
              {copy.incident[incident]}
            </Label>
            {SIGNALS.map((signal, j) => {
              const s = CROSS[incident][signal];
              const cx = C0 + j * CW;
              return (
                <g key={signal}>
                  <rect
                    x={cx + 4}
                    y={y - 11}
                    width={CW - 8}
                    height={22}
                    rx={2}
                    fill={s === null ? "#f3f4f6" : STATE.fail.soft}
                  />
                  <Label
                    x={cx + CW / 2}
                    y={y + 4}
                    size={9}
                    mono
                    weight={s === null ? 400 : 700}
                    tone={s === null ? "idle" : "fail"}
                  >
                    {s === null ? copy.none : copy.seconds(s)}
                  </Label>
                </g>
              );
            })}
          </g>
        );
      })}
    </Frame>
  );
}

/** One chapter's scene, looping its view of the recorded run. */
export function GoldenSignalsScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "split") return <SplitScene copy={copy} progress={progress} />;
  if (scene === "saturation") return <SaturationScene copy={copy} progress={progress} />;
  if (scene === "matrix") return <MatrixScene copy={copy} progress={progress} />;
  return <PanelScene copy={copy} incident={scene} progress={progress} />;
}
