import type { ReactNode } from "react";

import { COPY } from "@/entities/pattern/catalog/metric-types/copy";
import {
  COUNTER,
  DIST,
  INSTANCES,
  LOAD_S,
  perBucket,
  SCENE_TIMING,
  type SceneId,
  SCRAPE_S,
  SERIES,
  SPIKE,
} from "@/entities/pattern/catalog/metric-types/simulation";
import {
  axisX,
  count,
  ESTIMATE,
  INSTANCE_COLOR,
  ms1,
  rebin,
  SERVED,
  TRUE,
  WRONG,
} from "@/entities/pattern/catalog/metric-types/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const X0 = 8;
const X1 = 344;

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

function Swatch({ x, y, color, text }: { x: number; y: number; color: string; text: string }) {
  return (
    <g>
      <rect x={x} y={y - 3} width={6} height={6} fill={color} />
      <Label x={x + 9} y={y} anchor="start" size={8.5} mono>
        {text}
      </Label>
    </g>
  );
}

/** Time axis from -1 s to 65 s of the load. */
const T0 = -1_000;
const T1 = 65_000;
const tx = (atMs: number) => axisX(atMs, T0, T1, X0, X1);

function TimeAxis({ copy, y }: { copy: Copy; y: number }) {
  return (
    <g>
      <line x1={X0} x2={X1} y1={y} y2={y} stroke={WIRE} strokeWidth={0.8} />
      {[0, 30, 60].map((s) => (
        <Label key={s} x={tx(s * 1000)} y={y + 9} size={8.5} mono>
          {copy.axisS(s)}
        </Label>
      ))}
    </g>
  );
}

/** Chapter 1: what was served each second, and what a gauge sampled every 5 s saw of it. */
function GaugeScene({ copy, progress }: { copy: Copy; progress: number }) {
  const base = 112;
  const H = 72;
  const peak = Math.max(...COUNTER.okPerSecond);
  const now = T0 + progress * (T1 - T0);
  const y = (v: number) => base - (v / peak) * H;
  const shown = COUNTER.gauge.filter(
    (s) => s.ms <= now && s.ms > 0 && s.ms <= LOAD_S * 1000 + 1000,
  );
  return (
    <Frame copy={copy} scene="gauge" height={146}>
      <Swatch x={X0} y={24} color={SERVED} text={copy.served} />
      <Swatch x={X0 + 84} y={24} color={ESTIMATE} text={copy.gaugeLine} />
      <Swatch x={X0 + 180} y={24} color={WRONG} text={copy.caught} />
      {COUNTER.okPerSecond.map((n, sec) => {
        if (sec * 1000 > now) return null;
        const isCaught = COUNTER.burstsSeen.includes(sec);
        return (
          <rect
            key={sec}
            x={tx(sec * 1000)}
            y={y(n)}
            width={Math.max(1, tx(1000) - tx(0) - 1)}
            height={base - y(n)}
            fill={isCaught ? WRONG : SERVED}
          />
        );
      })}
      {shown.map((s) => (
        <g key={s.ms}>
          <line
            x1={tx(s.ms - SCRAPE_S * 1000)}
            x2={tx(s.ms)}
            y1={y(s.value)}
            y2={y(s.value)}
            stroke={ESTIMATE}
            strokeWidth={1.4}
          />
          <circle cx={tx(s.ms)} cy={y(s.value)} r={2.2} fill={ESTIMATE} />
        </g>
      ))}
      <TimeAxis copy={copy} y={base} />
      {progress >= 1 ? (
        <Label x={X0} y={138} anchor="start" size={9.5} mono weight={700} tone="fail">
          {copy.gaugeOutcome(count(COUNTER.gaugeEstimate), count(COUNTER.ok))}
        </Label>
      ) : null}
    </Frame>
  );
}

/** Chapter 2: the counter's samples, the drop at the restart, and what each reading gives. */
function CounterScene({ copy, progress }: { copy: Copy; progress: number }) {
  const base = 104;
  const H = 70;
  const top = Math.max(...COUNTER.counter.map((s) => s.value));
  const now = T0 + progress * (T1 - T0);
  const y = (v: number) => base - (v / top) * H;
  const pts = COUNTER.counter.filter((s) => s.ms <= now);
  return (
    <Frame copy={copy} scene="counter" height={158}>
      {now >= COUNTER.restartMs ? (
        <g>
          <line
            x1={tx(COUNTER.restartMs)}
            x2={tx(COUNTER.restartMs)}
            y1={30}
            y2={base}
            stroke={WRONG}
            strokeWidth={1}
            strokeDasharray="3 2"
          />
          <Label x={tx(COUNTER.restartMs) + 3} y={28} anchor="start" size={8.5} mono tone="fail">
            {copy.restart}
          </Label>
        </g>
      ) : null}
      {pts.map((s, i) => {
        const prev = pts[i - 1];
        return (
          <g key={s.ms}>
            {prev && s.value >= prev.value ? (
              <line
                x1={tx(prev.ms)}
                x2={tx(s.ms)}
                y1={y(prev.value)}
                y2={y(s.value)}
                stroke={ESTIMATE}
                strokeWidth={1.4}
              />
            ) : null}
            <circle cx={tx(s.ms)} cy={y(s.value)} r={2.2} fill={ESTIMATE} />
          </g>
        );
      })}
      <TimeAxis copy={copy} y={base} />
      {progress >= 1 ? (
        <g>
          <Label x={X0} y={130} anchor="start" size={9.5} mono weight={700} tone="probe">
            {copy.counterOutcome(count(COUNTER.adjusted), count(COUNTER.ok))}
          </Label>
          <Label x={X0} y={146} anchor="start" size={9} mono tone="fail">
            {`${copy.naive(count(COUNTER.naive))}, ${copy.lost(COUNTER.lost)}`}
          </Label>
        </g>
      ) : null}
    </Frame>
  );
}

const MS_X0 = 112;
const MS_X1 = 330;

/** Chapter 3: each instance's summary p99, their average, and the true p99 of all requests. */
function SummaryScene({ copy, progress }: { copy: Copy; progress: number }) {
  const x = (s: number) => axisX(s, 0, 0.9, MS_X0, MS_X1);
  const rows = [
    ...INSTANCES.map((i) => ({
      label: copy.instance(i),
      value: DIST.instanceSummary[i].p99,
      color: INSTANCE_COLOR[i],
      tone: "on" as const,
    })),
    { label: copy.avgP99, value: DIST.summaryAvg.p99, color: WRONG, tone: "fail" as const },
    { label: copy.trueP99, value: DIST.allTrue.p99, color: TRUE, tone: "on" as const },
  ];
  const axisY = 30 + rows.length * 20 + 6;
  return (
    <Frame copy={copy} scene="summary" height={axisY + 18}>
      {rows.map((row, index) => {
        if (progress < index / rows.length) return null;
        const y = 34 + index * 20;
        const cx = x(row.value);
        return (
          <g key={row.label}>
            <Label x={X0} y={y} anchor="start" size={9.5} mono tone="on">
              {row.label}
            </Label>
            <line x1={MS_X0} x2={cx} y1={y} y2={y} stroke={row.color} strokeWidth={1} />
            <circle cx={cx} cy={y} r={3} fill={row.color} />
            <Label
              x={cx + (cx > 280 ? -6 : 6)}
              y={y - 7}
              anchor={cx > 280 ? "end" : "start"}
              size={8.5}
              mono
              weight={700}
              tone={row.tone}
            >
              {ms1(row.value)}
            </Label>
          </g>
        );
      })}
      <line x1={MS_X0} x2={MS_X1} y1={axisY} y2={axisY} stroke={WIRE} strokeWidth={0.8} />
      {[0, 0.3, 0.6, 0.9].map((s) => (
        <Label key={s} x={x(s)} y={axisY + 9} size={8.5} mono>
          {`${s * 1000}ms`}
        </Label>
      ))}
    </Frame>
  );
}

const HIST_BINS = Object.fromEntries(
  INSTANCES.map((i) => [i, rebin(perBucket(DIST.fineBuckets[i]), 0.01, 1)]),
) as Record<(typeof INSTANCES)[number], number[]>;

/** Chapter 4: the three histograms stacked bin by bin, with the quantiles marked. */
function HistogramScene({ copy, progress }: { copy: Copy; progress: number }) {
  const base = 126;
  const H = 72;
  const totals = HIST_BINS.a.map((_, k) => INSTANCES.reduce((s, i) => s + HIST_BINS[i][k]!, 0));
  const peak = Math.sqrt(Math.max(...totals));
  const x = (s: number) => axisX(s, 0, 1, X0, X1);
  const w = x(0.01) - x(0) - 0.4;
  const shownBins = Math.floor(progress * totals.length);
  const lines = [
    { value: DIST.fine.p99, color: ESTIMATE, dash: "3 2", text: copy.mergedP99, tone: "probe" },
    { value: DIST.allTrue.p99, color: TRUE, dash: undefined, text: copy.trueP99, tone: "on" },
  ] as const;
  return (
    <Frame copy={copy} scene="histogram" height={166}>
      {totals.map((_, k) => {
        if (k >= shownBins) return null;
        let acc = 0;
        return (
          <g key={k}>
            {INSTANCES.map((i) => {
              const n = HIST_BINS[i][k]!;
              if (n === 0) return null;
              const y0 = base - (Math.sqrt(acc) / peak) * H;
              acc += n;
              const y1 = base - (Math.sqrt(acc) / peak) * H;
              return (
                <rect
                  key={i}
                  x={x(k * 0.01)}
                  y={y1}
                  width={w}
                  height={y0 - y1}
                  fill={INSTANCE_COLOR[i]}
                />
              );
            })}
          </g>
        );
      })}
      <line x1={X0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.8} />
      {[0, 0.5, 1].map((s) => (
        <Label key={s} x={x(s)} y={base + 9} size={8.5} mono anchor={s === 1 ? "end" : "middle"}>
          {`${s * 1000}ms`}
        </Label>
      ))}
      {progress >= 1 ? (
        <g>
          {lines.map((line, index) => (
            <g key={line.text}>
              <line
                x1={x(line.value)}
                x2={x(line.value)}
                y1={38 + index * 12}
                y2={base}
                stroke={line.color}
                strokeWidth={1}
                strokeDasharray={line.dash}
              />
              <Label
                x={x(line.value) + 4}
                y={32 + index * 12}
                anchor="start"
                size={8.5}
                mono
                weight={700}
                tone={line.tone}
              >
                {`${line.text} ${ms1(line.value)}`}
              </Label>
            </g>
          ))}
          <line
            x1={x(DIST.summaryAvg.p99)}
            x2={x(DIST.summaryAvg.p99)}
            y1={38}
            y2={base}
            stroke={WRONG}
            strokeWidth={1}
            strokeDasharray="2 2"
          />
          <Label
            x={x(DIST.summaryAvg.p99) - 4}
            y={32}
            anchor="end"
            size={8.5}
            mono
            weight={700}
            tone="fail"
          >
            {`${copy.avgP99} ${ms1(DIST.summaryAvg.p99)}`}
          </Label>
        </g>
      ) : null}
      {INSTANCES.map((i, index) => (
        <Swatch
          key={i}
          x={X0 + index * 70}
          y={148}
          color={INSTANCE_COLOR[i]}
          text={copy.instance(i)}
        />
      ))}
      <Label x={X0} y={160} anchor="start" size={8} mono>
        {copy.sqrtAxis}
      </Label>
    </Frame>
  );
}

const SP0 = 0.2;
const SP1 = 0.55;

/** Chapter 5: the narrow spike in 10 ms buckets and in the default bucket (0.25, 0.5]. */
function BucketsScene({ copy, progress }: { copy: Copy; progress: number }) {
  const base = 120;
  const H = 70;
  const x = (s: number) => axisX(s, SP0, SP1, X0, X1);
  const fine = perBucket(SPIKE.fineBuckets).filter((b) => b.lo >= SP0 - 1e-9 && b.hi <= SP1 + 1e-9);
  const peak = Math.max(...fine.map((b) => b.n));
  const coarse = perBucket(SPIKE.coarseBuckets).find((b) => b.n > 0)!;
  const coarsePer10ms = coarse.n / Math.round((coarse.hi - coarse.lo) / 0.01);
  const coarseH = (coarsePer10ms / peak) * H;
  const marks = [
    {
      value: SPIKE.true.p99,
      color: TRUE,
      text: `${copy.truth} ${ms1(SPIKE.true.p99)}`,
      tone: "on",
      dash: undefined,
    },
    {
      value: SPIKE.fine.p99,
      color: ESTIMATE,
      text: `${copy.fine} ${ms1(SPIKE.fine.p99)}`,
      tone: "probe",
      dash: "3 2",
    },
  ] as const;
  return (
    <Frame copy={copy} scene="buckets" height={160}>
      <rect
        x={x(coarse.lo)}
        y={base - coarseH}
        width={x(coarse.hi) - x(coarse.lo)}
        height={coarseH}
        fill={WRONG}
        opacity={0.35}
      />
      {fine.map((b, k) => {
        if (k / fine.length > progress) return null;
        const h = (b.n / peak) * H;
        return (
          <rect
            key={b.hi}
            x={x(b.lo) + 0.4}
            y={base - h}
            width={x(b.hi) - x(b.lo) - 0.8}
            height={h}
            fill={ESTIMATE}
            opacity={0.85}
          />
        );
      })}
      <line x1={X0} x2={X1} y1={base} y2={base} stroke={WIRE} strokeWidth={0.8} />
      {[0.25, 0.3, 0.4, 0.5].map((s) => (
        <Label key={s} x={x(s)} y={base + 9} size={8.5} mono>
          {`${Math.round(s * 1000)}ms`}
        </Label>
      ))}
      {progress >= 1 ? (
        <g>
          {marks.map((mark, index) => (
            <g key={mark.text}>
              <line
                x1={x(mark.value)}
                x2={x(mark.value)}
                y1={36 + index * 12}
                y2={base}
                stroke={mark.color}
                strokeWidth={1}
                strokeDasharray={mark.dash}
              />
              <Label
                x={x(mark.value) + 4}
                y={30 + index * 12}
                anchor="start"
                size={8.5}
                mono
                weight={700}
                tone={mark.tone}
              >
                {mark.text}
              </Label>
            </g>
          ))}
          <line
            x1={x(SPIKE.coarse.p99)}
            x2={x(SPIKE.coarse.p99)}
            y1={60}
            y2={base}
            stroke={WRONG}
            strokeWidth={1}
            strokeDasharray="2 2"
          />
          <Label
            x={x(SPIKE.coarse.p99) - 4}
            y={56}
            anchor="end"
            size={8.5}
            mono
            weight={700}
            tone="fail"
          >
            {`${copy.kinds.coarse} ${ms1(SPIKE.coarse.p99)}`}
          </Label>
        </g>
      ) : null}
      <Swatch x={X0} y={146} color={WRONG} text={copy.coarse} />
      <Swatch x={X0 + 150} y={146} color={ESTIMATE} text={copy.fine} />
    </Frame>
  );
}

const KINDS = ["summary", "coarse", "fine", "native"] as const;

/** Chapter 6: series per metric, and each layout's p99 on the spike. */
function NativeScene({ copy, progress }: { copy: Copy; progress: number }) {
  const maxSeries = Math.max(...KINDS.map((k) => SERIES[k]));
  const estimate = {
    summary: SPIKE.summary.p99,
    coarse: SPIKE.coarse.p99,
    fine: SPIKE.fine.p99,
    native: SPIKE.native.p99,
  };
  const ex = (s: number) => axisX(s, 0.3, 0.52, 278, X1);
  return (
    <Frame copy={copy} scene="native" height={40 + KINDS.length * 22 + 8}>
      <Label x={X0} y={28} anchor="start" size={9} mono weight={700}>
        {copy.seriesTitle}
      </Label>
      <Label x={182} y={28} anchor="start" size={9} mono weight={700}>
        {copy.estimateTitle(ms1(SPIKE.true.p99))}
      </Label>
      <line
        x1={ex(SPIKE.true.p99)}
        x2={ex(SPIKE.true.p99)}
        y1={36}
        y2={36 + KINDS.length * 22}
        stroke={TRUE}
        strokeWidth={0.8}
      />
      {KINDS.map((kind, index) => {
        if (progress < index / KINDS.length) return null;
        const y = 46 + index * 22;
        const isNative = kind === "native";
        const barW = Math.max(1.5, (SERIES[kind] / maxSeries) * 70);
        const isOff = Math.abs(estimate[kind] - SPIKE.true.p99) > 0.05;
        return (
          <g key={kind}>
            <Label x={X0} y={y} anchor="start" size={9} mono tone="on">
              {copy.kinds[kind]}
            </Label>
            <rect x={72} y={y - 4} width={barW} height={8} fill={isNative ? ESTIMATE : SERVED} />
            <Label x={72 + barW + 4} y={y} anchor="start" size={9} mono weight={700}>
              {String(SERIES[kind])}
            </Label>
            <Label x={182} y={y} anchor="start" size={9} mono tone={isOff ? "fail" : "on"}>
              {ms1(estimate[kind])}
            </Label>
            <circle cx={ex(estimate[kind])} cy={y} r={2.6} fill={isOff ? WRONG : ESTIMATE} />
          </g>
        );
      })}
    </Frame>
  );
}

/** One chapter's scene, looping its recorded run. */
export function MetricTypesScene({ scene }: { readonly scene: SceneId }) {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(SCENE_TIMING.playMs + SCENE_TIMING.holdMs, SCENE_TIMING.playMs + 1);
  const progress = Math.min(1, elapsed / SCENE_TIMING.playMs);
  if (scene === "gauge") return <GaugeScene copy={copy} progress={progress} />;
  if (scene === "counter") return <CounterScene copy={copy} progress={progress} />;
  if (scene === "summary") return <SummaryScene copy={copy} progress={progress} />;
  if (scene === "histogram") return <HistogramScene copy={copy} progress={progress} />;
  if (scene === "buckets") return <BucketsScene copy={copy} progress={progress} />;
  return <NativeScene copy={copy} progress={progress} />;
}
