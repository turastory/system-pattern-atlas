import { useRef, useState } from "react";

import { COPY } from "@/entities/pattern/catalog/load-shedding/copy";
import {
  CONFIG_NAMES,
  THUMBNAIL_SCENARIO,
  TICK_MS,
  type LoadSheddingSimulation,
  type Mode,
  type SimulationParams,
} from "@/entities/pattern/catalog/load-shedding/simulation";
import {
  capacityRps,
  flowDots,
  goodputTone,
  latencyTone,
  LIMIT_SAMPLES,
  LimitHistory,
  LoadPlan,
  MODES,
  newRuns,
  queueCells,
  recentRates,
  WARMUP_MS,
  workerPermits,
} from "@/entities/pattern/catalog/load-shedding/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Legend, LineStrip, StripAxis } from "@/shared/sim/charts";
import {
  Cells,
  Diagram,
  Label,
  Lane,
  loadWeight,
  Node,
  Packet,
  StepBadge,
  ValueLabel,
} from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import {
  ActionButton,
  ControlColumn,
  ControlColumns,
  InfoTip,
  RangeControl,
} from "@/shared/sim/panel";
import type { Tone } from "@/shared/sim/palette";
import { PermitPool } from "@/shared/sim/permits";
import { Sparkline } from "@/shared/sim/sparkline";
import { ClockGlyph } from "@/shared/sim/timeline";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** The thumbnail scenario's server, client and Envoy settings (envoy.yaml). */
const DEFAULT_PARAMS: SimulationParams = THUMBNAIL_SCENARIO.base;
const HISTORY_BUCKETS = 40;
/** How long a request takes to cross a lane on the stage (drawing only). */
const HOP_MS = 400;

interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  /** Centre line of each run's row. */
  readonly rows: Record<Mode, number>;
  readonly title: { readonly x: number; readonly dy: number; readonly size: number };
  /** Where the lane into each row starts. */
  readonly entry: (mode: Mode) => Point[];
  readonly gate: { readonly x: number; readonly w: number; readonly h: number };
  readonly queue: { readonly x: number; readonly w: number; readonly h: number; slots: number };
  readonly workers: { readonly x: number; readonly w: number; readonly h: number };
  readonly outEnd: number;
  readonly goodput: { readonly x: number; readonly dy: number; readonly size: number };
  readonly p90: { readonly x: number; readonly dy: number; readonly size: number };
  readonly spark: {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
  };
  readonly small: number;
  readonly caption: number;
  readonly badgeR: number;
  readonly packetR: number;
}

const WIDE_ROWS: Record<Mode, number> = {
  none: 64,
  "queue-timeout": 148,
  "adaptive-concurrency": 232,
};

const WIDE: Layout = {
  width: 1000,
  height: 314,
  wide: true,
  rows: WIDE_ROWS,
  title: { x: 150, dy: -36, size: 13 },
  entry: (mode) => {
    const offset = { none: -14, "queue-timeout": 0, "adaptive-concurrency": 14 }[mode];
    return [
      [96, WIDE_ROWS["queue-timeout"] + offset],
      [140, WIDE_ROWS[mode]],
    ];
  },
  gate: { x: 225, w: 92, h: 50 },
  queue: { x: 300, w: 220, h: 24, slots: 20 },
  workers: { x: 556, w: 140, h: 30 },
  outEnd: 772,
  goodput: { x: 790, dy: 10, size: 28 },
  p90: { x: 892, dy: 10, size: 26 },
  spark: { x: 400, y: 280, w: 290, h: 28 },
  small: 11.5,
  caption: 12,
  badgeR: 9,
  packetR: 4,
};

const NARROW_ROWS: Record<Mode, number> = {
  none: 76,
  "queue-timeout": 180,
  "adaptive-concurrency": 284,
};

const NARROW: Layout = {
  width: 400,
  height: 382,
  wide: false,
  rows: NARROW_ROWS,
  title: { x: 0, dy: -36, size: 12 },
  entry: (mode) => [
    [0, NARROW_ROWS[mode]],
    [6, NARROW_ROWS[mode]],
  ],
  gate: { x: 33, w: 42, h: 40 },
  queue: { x: 62, w: 130, h: 20, slots: 10 },
  workers: { x: 214, w: 84, h: 24 },
  outEnd: 306,
  goodput: { x: 312, dy: 2, size: 20 },
  p90: { x: 312, dy: 40, size: 15 },
  spark: { x: 62, y: 344, w: 236, h: 26 },
  small: 10,
  caption: 9.5,
  badgeR: 7,
  packetR: 3,
};

function newRun(params: SimulationParams, peak: number) {
  const plan = new LoadPlan(peak);
  return { plan, runs: newRuns(params, plan.points), limits: new LimitHistory() };
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

export function LoadSheddingDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState(DEFAULT_PARAMS);
  // The models and the load plan are mutable; `frame` re-renders after each change to them.
  const [run, setRun] = useState(() => newRun(DEFAULT_PARAMS, 240));
  const [, setFrame] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const carry = useRef(0);
  const narrow = useStageWidth(diagramRef) < 640;
  const { plan, runs, limits } = run;
  const now = runs.none.now;
  const adaptive = runs["adaptive-concurrency"].controller;
  const capacity = capacityRps(params);

  const status: StageStatus | null = adaptive?.gauges.minRttCalculationActive
    ? { text: copy.status.minRtt, tone: "probe" }
    : plan.surging(now)
      ? { text: copy.status.surge(seconds(plan.remaining(now))), tone: "block" }
      : null;

  // The model steps in 10 ms ticks: carry the rest of short frames.
  useStageClock(
    (ms) => {
      carry.current += ms;
      while (carry.current >= TICK_MS) {
        carry.current -= TICK_MS;
        for (const mode of MODES) runs[mode].advance(TICK_MS);
        limits.record(runs["adaptive-concurrency"]);
      }
      setFrame((frame) => frame + 1);
    },
    now - WARMUP_MS,
    status,
  );

  /** Every setting but the load shapes requests from their start: restart the three runs. */
  const restart = (next: SimulationParams) => {
    setParams(next);
    setRun(newRun(next, plan.peak));
    carry.current = 0;
  };
  const setEnvoy = (change: Partial<SimulationParams["adaptiveConcurrency"]>) =>
    restart({ ...params, adaptiveConcurrency: { ...params.adaptiveConcurrency, ...change } });

  const L = narrow ? NARROW : WIDE;
  const offered = recentRates(runs.none).offered;

  // Time strips: the runs' 500 ms buckets, newest at the right.
  const pad = (values: number[]) => [
    ...Array<number>(Math.max(0, HISTORY_BUCKETS - values.length)).fill(0),
    ...values,
  ];
  const recent = (sim: LoadSheddingSimulation) => sim.buckets.slice(-HISTORY_BUCKETS);
  const perSecond = (count: number) => count * 2;
  const goodputSeries = (sim: LoadSheddingSimulation) =>
    pad(recent(sim).map((b) => perSecond(b.counters.ok)));
  const latencySeries = (sim: LoadSheddingSimulation) => {
    let last = 0;
    return pad(
      recent(sim).map((b) => {
        last = b.latencyP90 ?? last;
        return last;
      }),
    );
  };
  const shade = [
    ...Array<Tone | undefined>(Math.max(0, HISTORY_BUCKETS - recent(runs.none).length)).fill(
      undefined,
    ),
    ...recent(runs.none).map((b) =>
      perSecond(b.counters.offered) > capacity ? ("block" as const) : undefined,
    ),
  ];
  const goodputMax = Math.ceil((Math.max(capacity, plan.peak) * 1.1) / 40) * 40;
  const stripH = narrow ? 34 : 36;
  const lineTone: Record<Mode, Tone> = {
    none: "fail",
    "queue-timeout": "block",
    "adaptive-concurrency": "on",
  };
  const lines = (values: (sim: LoadSheddingSimulation) => number[]) =>
    MODES.map((mode) => ({
      values: values(runs[mode]),
      tone: lineTone[mode],
      weight: mode === "adaptive-concurrency" ? 2.2 : 1.6,
    }));

  return (
    <section aria-label={copy.title} className="grid w-full gap-3 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[960px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {L.wide ? (
            <>
              <Node
                x={52}
                y={WIDE_ROWS["queue-timeout"]}
                w={84}
                h={64}
                role="client"
                glyph="users"
                label={copy.clients}
                fontSize={13}
                glyphScale={0.95}
              />
              <ValueLabel
                x={52}
                y={WIDE_ROWS["queue-timeout"] - 50}
                size={22}
                captionSize={L.caption}
                caption={copy.offered}
                value={copy.perSecond(offered)}
                tone={offered > capacity ? "block" : "on"}
              />
            </>
          ) : (
            <>
              <Label x={0} y={12} anchor="start" size={L.caption}>
                {copy.offered}
              </Label>
              <Label
                x={36}
                y={12}
                anchor="start"
                size={15}
                weight={650}
                tone={offered > capacity ? "block" : "on"}
                mono
              >
                {copy.perSecond(offered)}
              </Label>
            </>
          )}
          {MODES.map((mode, index) => (
            <RunRow
              key={mode}
              mode={mode}
              sim={runs[mode]}
              layout={L}
              capacity={capacity}
              labelled={index === 0}
            />
          ))}
          {adaptive ? (
            <LimitTrace
              layout={L}
              limits={limits}
              limit={adaptive.concurrencyLimit}
              inFlight={adaptive.inFlight}
              min={params.adaptiveConcurrency.minConcurrency}
              max={params.adaptiveConcurrency.maxConcurrencyLimit}
              measuring={adaptive.gauges.minRttCalculationActive}
            />
          ) : null}
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <Legend
            items={[
              { label: copy.legendOffered, tone: "idle", shape: "dashed" },
              { label: copy.legendNone, tone: "fail", shape: "line" },
              { label: copy.legendQueue, tone: "block", shape: "line" },
              { label: copy.legendAdaptive, tone: "on", shape: "line" },
              { label: copy.legendSurge, tone: "block" },
            ]}
          />
          <Legend
            items={[
              { label: copy.legendLive, tone: "on" },
              { label: copy.legendExpiring, tone: "block" },
              { label: copy.legendAbandoned, tone: "fail" },
            ]}
          />
        </div>
        <div className="mt-1.5 grid gap-x-8 gap-y-2 sm:grid-cols-2">
          <div className="grid gap-1">
            <span className="text-[12px] font-medium text-slate-500">{copy.goodputTitle}</span>
            <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
              <StripAxis top={goodputMax} height={stripH} />
              <LineStrip
                title={copy.goodputTitle}
                max={goodputMax}
                height={stripH}
                shade={shade}
                series={[
                  {
                    values: pad(recent(runs.none).map((b) => perSecond(b.counters.offered))),
                    tone: "idle",
                    dashed: true,
                  },
                  ...lines(goodputSeries),
                ]}
              />
            </div>
          </div>
          <div className="grid gap-1">
            <span className="flex items-center justify-between gap-3 text-[12px] font-medium text-slate-500">
              {copy.latencyTitle}
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-normal whitespace-pre text-slate-400">
                {copy.modelSpec}
                <InfoTip text={copy.modelTip} />
              </span>
            </span>
            <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
              <StripAxis top={copy.ms(params.clientTimeoutMs)} height={stripH} />
              <LineStrip
                title={copy.latencyTitle}
                max={params.clientTimeoutMs}
                height={stripH}
                shade={shade}
                series={lines(latencySeries)}
              />
            </div>
          </div>
        </div>
        <div className="mt-3 border-t border-slate-300/70 pt-4">
          <ControlColumns template="minmax(0, 1fr) minmax(0, 0.8fr) minmax(0, 0.9fr) minmax(0, 1.2fr)">
            <ControlColumn title={copy.loadTitle} className="max-sm:order-first">
              <RangeControl
                label={copy.peak}
                tip={copy.peakTip}
                value={plan.peak}
                min={160}
                max={400}
                step={20}
                format={copy.perSecond}
                onChange={(value) => {
                  plan.setPeak(now, value);
                  setFrame((frame) => frame + 1);
                }}
              />
              <ActionButton
                tone="fail"
                disabled={plan.surging(now)}
                onClick={() => {
                  plan.startSurge(now);
                  setFrame((frame) => frame + 1);
                }}
              >
                {copy.surge}
              </ActionButton>
            </ControlColumn>
            <ControlColumn title={copy.clientTitle} restarts>
              <RangeControl
                label={copy.clientTimeout}
                tip={copy.clientTimeoutTip}
                value={params.clientTimeoutMs}
                min={500}
                max={2000}
                step={250}
                format={(value) => `${value}ms`}
                onChange={(value) => restart({ ...params, clientTimeoutMs: value })}
              />
            </ControlColumn>
            <ControlColumn title={copy.queueTitle} restarts>
              <RangeControl
                label={copy.maxQueue}
                param="maxQueueMs"
                tip={copy.maxQueueTip}
                value={params.maxQueueMs}
                min={100}
                max={1000}
                step={50}
                format={(value) => `${value}ms`}
                onChange={(value) => restart({ ...params, maxQueueMs: value })}
              />
            </ControlColumn>
            <ControlColumn title={copy.envoyTitle} restarts tip={copy.envoyTip}>
              <div className="grid gap-x-6 gap-y-3 lg:grid-cols-2">
                <RangeControl
                  label={copy.buffer}
                  param={CONFIG_NAMES.buffer}
                  tip={copy.bufferTip}
                  value={params.adaptiveConcurrency.buffer}
                  min={0}
                  max={100}
                  step={5}
                  format={(value) => `${value}%`}
                  onChange={(value) => setEnvoy({ buffer: value })}
                />
                <RangeControl
                  label={copy.maxLimit}
                  param={CONFIG_NAMES.maxConcurrencyLimit}
                  tip={copy.maxLimitTip}
                  value={params.adaptiveConcurrency.maxConcurrencyLimit}
                  min={25}
                  max={1000}
                  step={25}
                  onChange={(value) => setEnvoy({ maxConcurrencyLimit: value })}
                />
              </div>
            </ControlColumn>
          </ControlColumns>
        </div>
      </div>
    </section>
  );
}

/** One run: its lane in, the shedding check, the queue, the workers and its two values. */
function RunRow({
  mode,
  sim,
  layout: L,
  capacity,
  labelled,
}: {
  readonly mode: Mode;
  readonly sim: LoadSheddingSimulation;
  readonly layout: Layout;
  readonly capacity: number;
  readonly labelled: boolean;
}) {
  const copy = COPY[useLocale()];
  const cy = L.rows[mode];
  const { now, params } = sim;
  const rates = recentRates(sim);
  const cells = queueCells(sim, L.queue.slots);
  const gated = mode === "adaptive-concurrency";
  const controller = sim.controller;
  const queueRight = L.queue.x + L.queue.w;
  const workersRight = L.workers.x + L.workers.w;
  const gateLeft = L.gate.x - L.gate.w / 2;
  const gateRight = L.gate.x + L.gate.w / 2;
  const shedding = rates.shed > 0;
  const busy = sim.workers.some((r) => r !== null);
  const wasting = sim.workers.some((r) => r?.abandoned);

  const entry = L.entry(mode);
  const inLane: Point[] = [...entry, [gated ? gateLeft : L.queue.x, cy]];
  const gateLane: Point[] = [
    [gateRight, cy],
    [L.queue.x, cy],
  ];
  const workLane: Point[] = [
    [queueRight, cy],
    [L.workers.x, cy],
  ];
  const outLane: Point[] = [
    [workersRight, cy],
    [L.outEnd, cy],
  ];
  const shedX = gated ? L.gate.x : queueRight + (L.workers.x - queueRight) / 2;
  const shedTop = gated ? cy + L.gate.h / 2 : cy + 2;
  const shedLane: Point[] = [
    [shedX, shedTop],
    [shedX, cy + (L.wide ? 36 : 28)],
  ];
  const admitted = gated ? rates.offered - rates.shed : rates.offered;
  const inWeight = loadWeight(rates.offered, 60, 1.4, 5);
  const answerTone: Tone = rates.ok === 0 && rates.timeout > 0 ? "fail" : "on";
  const queueTone: Tone =
    cells.stale > 0
      ? "fail"
      : cells.expiring > 0
        ? "block"
        : cells.tones.some((t) => t !== "idle")
          ? "on"
          : "idle";

  const goodput = goodputTone(rates, capacity);
  const latency = latencyTone(rates.latencyP90, params.clientTimeoutMs);
  const titleSuffix = mode === "queue-timeout" ? ` maxQueueMs ${params.maxQueueMs}` : "";

  const badges: { n: number; at: Point; tone: Tone; label: string; labelAt: "above" | "below" }[] =
    [
      {
        n: 1,
        at: L.wide ? [160, cy] : [L.queue.x - 12, cy - L.queue.h / 2 - 10],
        tone: rates.offered > 0 ? "on" : "idle",
        label: copy.steps.admit,
        labelAt: "below",
      },
      {
        n: 2,
        at: [L.queue.x + L.queue.w * 0.4, cy - L.queue.h / 2 - L.badgeR - 4],
        tone: queueTone,
        label: copy.steps.wait,
        labelAt: "above",
      },
      {
        n: 3,
        at: [L.workers.x + L.badgeR, cy - L.workers.h / 2 - L.badgeR - 4],
        tone: wasting ? "fail" : busy ? "on" : "idle",
        label: copy.steps.work,
        labelAt: "above",
      },
      {
        n: 4,
        at: [workersRight + (L.outEnd - workersRight) / 2, cy],
        tone: rates.ok > 0 || rates.timeout > 0 ? answerTone : "idle",
        label: copy.steps.answer,
        labelAt: "below",
      },
    ];

  return (
    <g data-run={mode}>
      <Label
        x={L.title.x}
        y={cy + L.title.dy}
        anchor="start"
        size={L.title.size}
        weight={650}
        tone="on"
      >
        {copy.runs[mode]}
        {titleSuffix ? (
          <tspan
            className="font-mono"
            fontSize={L.small}
            fontWeight={500}
            fill="var(--color-stage-muted, #6b7079)"
          >
            {"  "}
            {titleSuffix.trim()}
          </tspan>
        ) : null}
      </Label>

      {/* Lanes */}
      <Lane points={inLane} tone={rates.offered > 0 ? "on" : "idle"} weight={inWeight} />
      {gated ? (
        <Lane
          points={gateLane}
          tone={admitted > 0 ? "on" : "idle"}
          weight={loadWeight(admitted, 60, 1.4, 5)}
        />
      ) : null}
      <Lane
        points={workLane}
        tone={busy ? (wasting ? "fail" : "on") : "idle"}
        weight={1.6}
        arrow={false}
      />
      <Lane
        points={outLane}
        tone={rates.ok > 0 || rates.timeout > 0 ? answerTone : "idle"}
        weight={loadWeight(rates.ok, 60, 1.4, 5)}
      />
      {mode !== "none" ? (
        <Lane
          points={shedLane}
          tone={shedding ? "block" : "idle"}
          weight={loadWeight(rates.shed, 30, 1.4, 4)}
        />
      ) : null}

      {/* Nodes */}
      {gated && controller ? (
        <g>
          <Node
            x={L.gate.x}
            y={cy}
            w={L.gate.w}
            h={L.gate.h}
            role="gate"
            radius={10}
            {...(shedding ? { tone: "block" as const } : {})}
          />
          <Label x={L.gate.x} y={cy - L.gate.h * 0.2} size={L.small} weight={600} tone="on">
            Envoy
          </Label>
          <Label
            x={L.gate.x}
            y={cy + L.gate.h * 0.2}
            size={L.wide ? 13 : 11}
            weight={650}
            tone={controller.inFlight >= controller.concurrencyLimit ? "block" : "on"}
            mono
          >
            {`${controller.inFlight}/${controller.concurrencyLimit}`}
          </Label>
        </g>
      ) : null}
      <Cells
        x={L.queue.x}
        y={cy - L.queue.h / 2}
        w={L.queue.w}
        h={L.queue.h}
        slots={L.queue.slots}
        tones={cells.tones}
      />
      <Label
        x={queueRight}
        y={cy - L.queue.h / 2 - L.small * 0.9}
        anchor="end"
        size={L.small}
        weight={600}
        tone={cells.stale > 0 ? "fail" : cells.overflow > 0 ? "block" : "idle"}
        mono
      >
        {copy.waiting(sim.queue.length)}
      </Label>
      {mode === "queue-timeout" ? (
        <ClockGlyph
          x={shedX}
          y={cy - L.queue.h / 2 - (L.wide ? 10 : 8)}
          scale={L.wide ? 0.6 : 0.45}
          share={0.75}
          tone={shedding ? "block" : "on"}
        />
      ) : null}
      <PermitPool
        x={L.workers.x}
        y={cy - L.workers.h / 2}
        w={L.workers.w}
        h={L.workers.h}
        size={params.workers}
        permits={workerPermits(sim)}
        pad={L.wide ? 5 : 3}
        gap={L.wide ? 3 : 2}
        {...(wasting ? { tone: "fail" as const } : {})}
      />
      {L.wide ? (
        <Label
          x={workersRight}
          y={cy - L.workers.h / 2 - L.small * 0.9}
          anchor="end"
          size={L.small}
          mono
        >
          {copy.workers(params.workers)}
        </Label>
      ) : null}
      {rates.wasted > 0 ? (
        <Label
          x={workersRight}
          y={cy + L.workers.h / 2 + L.small * 0.9}
          anchor="end"
          size={L.small}
          weight={600}
          tone="fail"
          mono
        >
          {copy.wasted(rates.wasted)}
        </Label>
      ) : null}
      {mode !== "none" ? (
        <Label
          x={shedX + 6}
          y={shedLane[1]![1] - 2}
          anchor="start"
          size={L.small}
          weight={600}
          tone={shedding ? "block" : "idle"}
          mono
        >
          {copy.shed(rates.shed)}
        </Label>
      ) : null}

      {/* Packets: dots at the rate of each flow */}
      {flowDots(rates.offered, now, HOP_MS).map((t, i) => (
        <Packet key={`in${i}`} points={inLane} t={t} r={L.packetR} />
      ))}
      {gated
        ? flowDots(admitted, now, HOP_MS * 0.5).map((t, i) => (
            <Packet key={`g${i}`} points={gateLane} t={t} r={L.packetR} />
          ))
        : null}
      {flowDots(rates.ok, now, HOP_MS * 0.6).map((t, i) => (
        <Packet key={`o${i}`} points={outLane} t={t} r={L.packetR} />
      ))}
      {mode !== "none"
        ? flowDots(rates.shed, now, HOP_MS * 0.6, 30, 3).map((t, i) => (
            <Packet key={`s${i}`} points={shedLane} t={t} tone="block" mark="x" r={L.packetR} />
          ))
        : null}

      {/* Step badges over the packets */}
      {badges.map((badge) => (
        <StepBadge
          key={badge.n}
          x={badge.at[0]}
          y={badge.at[1]}
          n={badge.n}
          r={L.badgeR}
          tone={badge.tone}
          {...(labelled && L.wide ? { label: badge.label, labelAt: badge.labelAt } : {})}
        />
      ))}

      {/* The two values that matter, next to the answers they measure */}
      <ValueLabel
        x={L.goodput.x}
        y={cy + L.goodput.dy}
        size={L.goodput.size}
        captionSize={L.caption}
        caption={copy.goodput}
        anchor="start"
        value={copy.perSecond(rates.ok)}
        tone={goodput}
      />
      <ValueLabel
        x={L.p90.x}
        y={cy + L.p90.dy}
        size={L.p90.size}
        captionSize={L.caption}
        caption={copy.p90}
        anchor="start"
        value={copy.ms(rates.latencyP90)}
        tone={latency}
      />
    </g>
  );
}

/** The adaptive run's concurrency limit over the last 20 s, on a log scale, under its row. */
function LimitTrace({
  layout: L,
  limits,
  limit,
  inFlight,
  min,
  max,
  measuring,
}: {
  readonly layout: Layout;
  readonly limits: LimitHistory;
  readonly limit: number;
  readonly inFlight: number;
  readonly min: number;
  readonly max: number;
  readonly measuring: boolean;
}) {
  const copy = COPY[useLocale()];
  const S = L.spark;
  const tone: Tone = measuring ? "probe" : "on";
  return (
    <g>
      <Label x={S.x} y={S.y - L.small} anchor="start" size={L.small} weight={600} tone="on">
        {copy.limit}
      </Label>
      <Sparkline
        x={S.x}
        y={S.y}
        w={S.w}
        h={S.h}
        min={min}
        max={max}
        log
        length={LIMIT_SAMPLES}
        topLabel={L.wide ? max : undefined}
        bottomLabel={L.wide ? min : undefined}
        labelSize={L.small - 1.5}
        series={[
          { values: limits.limit, tone, weight: 1.8 },
          { values: limits.inFlight, tone: "idle", weight: 1, dashed: true },
        ]}
      />
      <Label
        x={S.x + S.w + 8}
        y={S.y + S.h * 0.35}
        anchor="start"
        size={L.wide ? 18 : 14}
        weight={650}
        tone={tone}
        mono
      >
        {limit}
      </Label>
      <Label
        x={S.x + S.w + 8}
        y={S.y + S.h * 0.35 + (L.wide ? 17 : 13)}
        anchor="start"
        size={L.small - 1}
        mono
      >
        {`${copy.inFlight} ${inFlight}`}
      </Label>
    </g>
  );
}
