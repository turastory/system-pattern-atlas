import { useRef, useState } from "react";
import { Link } from "react-router";

import { findPatternBySlug } from "@/entities/pattern/catalog";
import { COPY } from "@/entities/pattern/catalog/connection-pool-exhaustion/copy";
import {
  CONFIG_NAMES,
  ConnectionPoolSimulation,
  DEFAULT_PARAMS,
  TICK_MS,
  type SimulationParams,
  type Trigger,
} from "@/entities/pattern/catalog/connection-pool-exhaustion/simulation";
import {
  formatMs,
  inUse,
  laneDots,
  latencySeries,
  latencyTone,
  ordersLatency,
  permitsOf,
  PG_MAX_CONNECTIONS,
  PG_SUPERUSER_RESERVED,
  recentBuckets,
  recentTotals,
  stagePhase,
  stepTones,
  TRIGGER_MS,
  waitingOn,
} from "@/entities/pattern/catalog/connection-pool-exhaustion/stage";
import { patternPath } from "@/entities/pattern/model/pattern";
import { useLocale } from "@/shared/i18n/locale";
import { BandRow, Legend, LineStrip, StripAxis } from "@/shared/sim/charts";
import {
  Cells,
  Diagram,
  Label,
  Lane,
  Meter,
  Node,
  Packet,
  StepBadge,
  ValueLabel,
} from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import {
  ChoiceControl,
  ControlColumn,
  ControlColumns,
  InfoTip,
  RangeControl,
  SwitchControl,
} from "@/shared/sim/panel";
import type { Tone } from "@/shared/sim/palette";
import { PermitPool } from "@/shared/sim/permits";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

const CHART_BUCKETS = 60; // 30 s of 0.5 s buckets
const QUEUE_CELLS = 12;
const REPORT_POOL_SIZE = 3;
/** A ChoiceControl header whose config name may shrink instead of leaving its column. */
const CHOICE_FIT = "[&_span[id]]:min-w-0";
const RELATED = ["bulkhead", "timeout", "cascading-failure"] as const;

type FaultKind = "slow" | "leak";
const TRIGGER_OF: Record<FaultKind, Trigger> = { slow: "slow-report", leak: "leak" };

/** The settings the controls change; the rest of the model keeps DEFAULT_PARAMS. */
interface Settings {
  readonly maximumPoolSize: number;
  readonly connectionTimeout: number;
  readonly leakDetectionThreshold: number;
  readonly statementTimeout: number;
  readonly isSplit: boolean;
  readonly fault: FaultKind;
}

const DEFAULT_SETTINGS: Settings = {
  maximumPoolSize: DEFAULT_PARAMS.maximumPoolSize,
  connectionTimeout: DEFAULT_PARAMS.connectionTimeout,
  leakDetectionThreshold: DEFAULT_PARAMS.leakDetectionThreshold,
  statementTimeout: DEFAULT_PARAMS.statementTimeout,
  isSplit: false,
  fault: "slow",
};

function paramsOf(settings: Settings): SimulationParams {
  return {
    ...DEFAULT_PARAMS,
    maximumPoolSize: settings.maximumPoolSize,
    connectionTimeout: settings.connectionTimeout,
    leakDetectionThreshold: settings.leakDetectionThreshold,
    statementTimeout: settings.statementTimeout,
    reportPoolSize: settings.isSplit ? REPORT_POOL_SIZE : null,
  };
}

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface Text {
  readonly at: Point;
  readonly anchor: "start" | "middle" | "end";
}

/** Positions for one diagram size, in user units. Boxes are centred for nodes, top-left for pools. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly nodeFont: number;
  readonly small: number;
  readonly caption: number;
  readonly valueSize: number;
  readonly packetR: number;
  readonly badgeR: number;
  readonly db: Box;
  readonly running: Point;
  readonly meter: Box;
  readonly sessions: Text;
  readonly maxConnections: Text;
  /** The shared pool alone, and the shared pool next to the /reports pool. */
  readonly pool: { readonly alone: Box; readonly split: Box };
  readonly poolRows: number;
  readonly poolCaptionY: number;
  readonly reportsPool: Box;
  readonly reportsCaption: Text;
  readonly leak: { readonly alone: Text; readonly split: Text };
  readonly queue: Box;
  /** Where the waiting count goes, or null when step 3's text carries it. */
  readonly queueCount: Text | null;
  readonly connectionTimeout: Text;
  readonly orders: Box;
  readonly reports: Box;
  readonly latency: Point;
  readonly cancelled: Text;
  /** Lanes for a given shared pool box, in the direction requests travel. */
  readonly lanes: (
    pool: Box,
    isSplit: boolean,
  ) => {
    readonly toDb: Point[];
    readonly reportsToDb: Point[];
    readonly toPool: Point[];
    readonly ordersIn: Point[];
    readonly reportsIn: Point[];
  };
  /** Steps 1 to 4, in reading order, and where their text goes (null: no text). */
  readonly badges: (pool: Box) => readonly { at: Point; text: Text | null }[];
}

const CY = 138;

/** PostgreSQL at the left, the endpoints at the right: the failure reads left to right. */
const WIDE: Layout = {
  width: 1000,
  height: 250,
  nodeFont: 14,
  small: 11.5,
  caption: 13,
  valueSize: 25,
  packetR: 4.5,
  badgeR: 11,
  db: { x: 95, y: CY, w: 120, h: 84 },
  running: [95, 37],
  meter: { x: 35, y: CY + 56, w: 120, h: 4 },
  sessions: { at: [35, CY + 72], anchor: "start" },
  maxConnections: { at: [35, CY + 88], anchor: "start" },
  pool: {
    alone: { x: 270, y: CY - 40, w: 220, h: 80 },
    split: { x: 270, y: CY - 40, w: 220, h: 80 },
  },
  poolRows: 2,
  poolCaptionY: CY - 52,
  reportsPool: { x: 270, y: CY + 76, w: 120, h: 30 },
  reportsCaption: { at: [270, CY + 64], anchor: "start" },
  leak: {
    alone: { at: [490, CY + 52], anchor: "end" },
    split: { at: [490, CY + 52], anchor: "end" },
  },
  queue: { x: 560, y: CY - 8, w: 180, h: 16 },
  queueCount: null,
  connectionTimeout: { at: [560, CY + 22], anchor: "start" },
  orders: { x: 900, y: CY - 60, w: 110, h: 50 },
  reports: { x: 900, y: CY + 60, w: 110, h: 50 },
  latency: [900, 37],
  cancelled: { at: [955, CY + 100], anchor: "end" },
  lanes: (pool) => ({
    toDb: [
      [pool.x - 4, CY],
      [159, CY],
    ],
    reportsToDb: [
      [266, CY + 91],
      [190, CY + 91],
      [190, CY + 30],
      [159, CY + 30],
    ],
    toPool: [
      [556, CY],
      [pool.x + pool.w + 4, CY],
    ],
    ordersIn: [
      [841, CY - 60],
      [790, CY - 60],
      [748, CY - 4],
    ],
    reportsIn: [
      [841, CY + 60],
      [790, CY + 60],
      [748, CY + 4],
    ],
  }),
  badges: () => [
    { at: [213, CY], text: { at: [213, CY - 21], anchor: "middle" } },
    { at: [525, CY], text: { at: [525, CY - 21], anchor: "middle" } },
    { at: [650, CY - 30], text: { at: [650, CY - 51], anchor: "middle" } },
    { at: [812, CY - 60], text: { at: [812, CY - 81], anchor: "middle" } },
  ],
};

/** PostgreSQL on top, the endpoints at the bottom: the failure reads top to bottom. */
const NARROW: Layout = {
  width: 400,
  height: 396,
  nodeFont: 12,
  small: 9.5,
  caption: 11,
  valueSize: 22,
  packetR: 3.5,
  badgeR: 8,
  db: { x: 250, y: 44, w: 240, h: 48 },
  running: [66, 40],
  meter: { x: 10, y: 58, w: 112, h: 3 },
  sessions: { at: [10, 72], anchor: "start" },
  maxConnections: { at: [10, 86], anchor: "start" },
  pool: {
    alone: { x: 40, y: 116, w: 320, h: 60 },
    split: { x: 40, y: 116, w: 210, h: 60 },
  },
  poolRows: 2,
  poolCaptionY: 104,
  reportsPool: { x: 266, y: 131, w: 98, h: 30 },
  reportsCaption: { at: [266, 120], anchor: "start" },
  leak: { alone: { at: [360, 188], anchor: "end" }, split: { at: [250, 188], anchor: "end" } },
  queue: { x: 120, y: 224, w: 160, h: 12 },
  queueCount: { at: [288, 230], anchor: "start" },
  connectionTimeout: { at: [380, 250], anchor: "end" },
  orders: { x: 110, y: 296, w: 150, h: 46 },
  reports: { x: 290, y: 296, w: 150, h: 46 },
  latency: [110, 372],
  cancelled: { at: [290, 333], anchor: "middle" },
  lanes: (pool) => {
    const x = pool.x + pool.w / 2;
    return {
      toDb: [
        [x, pool.y - 4],
        [x, 71],
      ],
      reportsToDb: [
        [350, 127],
        [350, 71],
      ],
      toPool: [
        [x, 220],
        [x, pool.y + pool.h + 4],
      ],
      ordersIn: [
        [165, 269],
        [165, 256],
        [x - 16, 240],
      ],
      reportsIn: [
        [235, 269],
        [235, 256],
        [x + 16, 240],
      ],
    };
  },
  badges: (pool) => {
    const x = pool.x + pool.w / 2;
    return [
      { at: [x, 90], text: null },
      { at: [x, 200], text: null },
      { at: [106, 230], text: null },
      { at: [165, 263], text: null },
    ];
  },
};

/** The /reports lane with its own pool, in each layout. */
const REPORTS_SPLIT_IN: Record<"wide" | "narrow", Point[]> = {
  wide: [
    [841, CY + 60],
    [800, CY + 60],
    [770, CY + 91],
    [394, CY + 91],
  ],
  narrow: [
    [369, 296],
    [390, 296],
    [390, 146],
    [368, 146],
  ],
};

const seconds = (ms: number) => (ms >= 1000 ? `${ms / 1000}s` : `${ms}ms`);

function newSim(settings: Settings) {
  return new ConnectionPoolSimulation(paramsOf(settings));
}

export function ConnectionPoolExhaustionDemo() {
  const copy = COPY[useLocale()];
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  // The model is mutable; `frame` re-renders after each change to it.
  const [sim, setSim] = useState(() => newSim(DEFAULT_SETTINGS));
  const [, setFrame] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;
  const controlsRef = useRef<HTMLDivElement>(null);
  const isFourColumns = useStageWidth(controlsRef) >= 1000;

  const phase = stagePhase(sim);
  const status: StageStatus | null =
    phase === "steady"
      ? null
      : phase === "held"
        ? { text: copy.status.held, tone: "ok" }
        : { text: copy.status[phase], tone: phase === "waiting" ? "block" : "fail" };

  // The model moves in whole 10 ms ticks; frames are shorter or longer, so carry the remainder.
  // The chosen fault starts at TRIGGER_MS, as in the card's scenario.
  const carry = useRef(0);
  useStageClock(
    (ms) => {
      carry.current += ms;
      while (carry.current >= TICK_MS - 1e-9) {
        carry.current -= TICK_MS;
        sim.advance(TICK_MS);
        if (sim.triggeredAt === null && sim.now >= TRIGGER_MS - 1e-9)
          sim.fire(TRIGGER_OF[settings.fault]);
      }
      setFrame((frame) => frame + 1);
    },
    sim.now,
    status,
  );

  /** Every setting shapes the pool or the fault, so it restarts the run. */
  const restart = (change: Partial<Settings>) => {
    const next = { ...settings, ...change };
    setSettings(next);
    carry.current = 0;
    setSim(newSim(next));
  };

  const L = narrow ? NARROW : WIDE;
  const isSplit = sim.params.reportPoolSize !== null;
  const pool = isSplit ? L.pool.split : L.pool.alone;
  const lanes = L.lanes(pool, isSplit);
  const reportsIn = isSplit ? REPORTS_SPLIT_IN[narrow ? "narrow" : "wide"] : lanes.reportsIn;
  const isLeak = settings.fault === "leak";

  const size = sim.params.maximumPoolSize;
  const used = inUse(sim, "main");
  const mainWaiting = waitingOn(sim, "main");
  const reportsUsed = inUse(sim, "reports");
  const ordersWaiting = sim.waiters().filter((wait) => wait.endpoint === "orders").length;
  const full = used >= size && mainWaiting > 0;
  const recent = recentTotals(sim);
  const totals = sim.totals();
  const latency = ordersLatency(sim);
  const ordersFailing = recent.ordersFailed > 0;
  const ordersTone: Tone = ordersFailing ? "fail" : latencyTone(latency.ms);
  const reportsSlow = sim.params.reportsQueryMs > DEFAULT_PARAMS.reportsQueryMs;
  const sessions = size + (sim.params.reportPoolSize ?? 0);
  const steps = stepTones(sim, isLeak);
  const stepText = [
    isLeak ? copy.steps.leak : copy.steps.slow,
    copy.steps.full,
    copy.steps.waiting(ordersWaiting),
    copy.steps.timeout,
  ];

  // Over the last second, so finished requests per window are requests per second.
  const ordersRate = recent.ordersOk + recent.ordersFailed;
  const queryRate = sim.runningQueries > 0 ? Math.max(ordersRate, 10) : 0;
  const queueTones = Array.from({ length: Math.min(QUEUE_CELLS, mainWaiting) }, (): Tone =>
    recent.poolTimeouts > 0 ? "fail" : "block",
  );

  const buckets = recentBuckets(sim, CHART_BUCKETS);
  const series = latencySeries(buckets);
  const top = Math.max(1, Math.ceil(Math.max(0, ...series) / 1000 / 5) * 5);
  const leakLogged = recent.leakWarnings > 0 || (totals.leakWarnings > 0 && isLeak);
  const log =
    recent.poolTimeouts > 0 && sim.lastError
      ? { text: sim.lastError, tone: "fail" as const }
      : leakLogged
        ? { text: copy.leakLog, tone: "block" as const }
        : null;

  const badges = L.badges(pool);
  // ValueLabel's own caption sits within the value's text box; this one clears it.
  const captionOffset = L.valueSize * 0.77 + L.caption * 0.7;

  return (
    <section aria-label={copy.title} className="grid w-full gap-3 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[1000px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Lanes and the requests on them */}
          <Lane
            points={lanes.toDb}
            tone={reportsSlow && !isSplit ? "fail" : sim.runningQueries > 0 ? "on" : "idle"}
            weight={1.8}
          />
          {isSplit ? (
            <Lane
              points={lanes.reportsToDb}
              tone={reportsSlow ? "fail" : reportsUsed > 0 ? "on" : "idle"}
              weight={1.6}
            />
          ) : null}
          <Lane points={lanes.toPool} tone={full ? "block" : "on"} weight={1.8} />
          <Lane
            points={lanes.ordersIn}
            tone={ordersFailing ? "fail" : ordersWaiting > 0 ? "block" : "on"}
            weight={2.2}
          />
          <Lane points={reportsIn} tone="on" weight={1.4} />
          {laneDots(100, sim.now).map((t, dot) => (
            <Packet
              key={`o${dot}`}
              points={lanes.ordersIn}
              t={t}
              tone={ordersFailing ? "fail" : ordersWaiting > 0 ? "block" : "on"}
              r={L.packetR}
            />
          ))}
          {laneDots(queryRate, sim.now, 25, 4).map((t, dot) => (
            <Packet key={`q${dot}`} points={lanes.toDb} t={t} r={L.packetR} />
          ))}

          {/* PostgreSQL: queries it runs, and its own connection ceiling */}
          <Node
            {...L.db}
            role="store"
            glyph="database"
            label={copy.db}
            fontSize={L.nodeFont}
            glyphScale={narrow ? 0.7 : 0.95}
            radius={narrow ? 9 : 12}
          />
          <Label x={L.running[0]} y={L.running[1] - captionOffset} size={L.caption}>
            {copy.running}
          </Label>
          <ValueLabel
            x={L.running[0]}
            y={L.running[1]}
            size={L.valueSize}
            value={sim.runningQueries}
            tone="on"
          />
          <Meter
            {...L.meter}
            value={sessions / PG_MAX_CONNECTIONS}
            threshold={(PG_MAX_CONNECTIONS - PG_SUPERUSER_RESERVED) / PG_MAX_CONNECTIONS}
            tone="on"
          />
          <Label
            x={L.sessions.at[0]}
            y={L.sessions.at[1]}
            anchor={L.sessions.anchor}
            size={L.small}
            weight={500}
            mono
          >
            {copy.sessions(sessions, PG_MAX_CONNECTIONS)}
          </Label>
          <Label
            x={L.maxConnections.at[0]}
            y={L.maxConnections.at[1]}
            anchor={L.maxConnections.anchor}
            size={L.small}
            mono
          >
            {copy.maxConnections(PG_MAX_CONNECTIONS)}
          </Label>

          {/* The shared pool: one cell per connection */}
          <PermitPool
            {...pool}
            size={size}
            rows={L.poolRows}
            permits={permitsOf(sim, "main")}
            tagSize={narrow ? 8.5 : 11}
            pad={narrow ? 4 : 6}
            gap={size > 14 ? 2 : 3}
            {...(full ? { tone: "block" as const } : {})}
          />
          <Label x={pool.x} y={L.poolCaptionY} anchor="start" size={L.small} mono>
            {CONFIG_NAMES.maximumPoolSize}
          </Label>
          <Label
            x={pool.x + pool.w}
            y={L.poolCaptionY}
            anchor="end"
            size={L.caption}
            weight={650}
            tone={full ? "block" : "on"}
            mono
          >
            {copy.inUse(used, size)}
          </Label>
          {totals.leakWarnings > 0 ? (
            <Label
              x={(isSplit ? L.leak.split : L.leak.alone).at[0]}
              y={(isSplit ? L.leak.split : L.leak.alone).at[1]}
              anchor={(isSplit ? L.leak.split : L.leak.alone).anchor}
              size={L.small}
              weight={600}
              tone="block"
              mono
            >
              {copy.leakWarnings(totals.leakWarnings)}
            </Label>
          ) : null}
          {isSplit ? (
            <>
              <PermitPool
                {...L.reportsPool}
                size={REPORT_POOL_SIZE}
                permits={permitsOf(sim, "reports")}
                tagSize={narrow ? 8.5 : 11}
                pad={narrow ? 4 : 5}
                {...(waitingOn(sim, "reports") > 0 ? { tone: "block" as const } : {})}
              />
              <Label
                x={L.reportsCaption.at[0]}
                y={L.reportsCaption.at[1]}
                anchor={L.reportsCaption.anchor}
                size={L.small}
                weight={500}
                tone={waitingOn(sim, "reports") > 0 ? "block" : "idle"}
                mono
              >
                {copy.reportsPool(reportsUsed, REPORT_POOL_SIZE)}
              </Label>
            </>
          ) : null}

          {/* Requests waiting for a connection */}
          <Cells {...L.queue} slots={QUEUE_CELLS} gap={narrow ? 1.5 : 2} tones={queueTones} />
          {L.queueCount ? (
            <Label
              x={L.queueCount.at[0]}
              y={L.queueCount.at[1]}
              anchor={L.queueCount.anchor}
              size={L.small}
              weight={600}
              tone={mainWaiting > 0 ? "block" : "idle"}
              mono
            >
              {copy.waiting(mainWaiting)}
            </Label>
          ) : null}
          <Label
            x={L.connectionTimeout.at[0]}
            y={L.connectionTimeout.at[1]}
            anchor={L.connectionTimeout.anchor}
            size={L.small}
            tone={recent.poolTimeouts > 0 ? "fail" : "idle"}
            mono
          >
            {copy.connectionTimeout(seconds(sim.params.connectionTimeout))}
          </Label>

          {/* Endpoints: their query time inside, /orders latency above */}
          <Node
            {...L.orders}
            role="client"
            tone={ordersFailing ? "fail" : undefined}
            radius={narrow ? 9 : 11}
          >
            <Label
              x={L.orders.x}
              y={L.orders.y - L.nodeFont * 0.55}
              size={L.nodeFont}
              weight={650}
              tone="on"
              mono
            >
              {copy.orders}
            </Label>
            <Label x={L.orders.x} y={L.orders.y + L.small * 0.95} size={L.small} weight={500} mono>
              {copy.query(formatMs(sim.params.ordersQueryMs))}
            </Label>
          </Node>
          <Node {...L.reports} role="client" radius={narrow ? 9 : 11}>
            <Label
              x={L.reports.x}
              y={L.reports.y - L.nodeFont * 0.55}
              size={L.nodeFont}
              weight={650}
              tone="on"
              mono
            >
              {copy.reports}
            </Label>
            <Label
              x={L.reports.x}
              y={L.reports.y + L.small * 0.95}
              size={L.small}
              weight={reportsSlow ? 650 : 500}
              tone={reportsSlow ? "fail" : "idle"}
              mono
            >
              {copy.query(formatMs(sim.params.reportsQueryMs))}
            </Label>
          </Node>
          {sim.params.statementTimeout > 0 ? (
            <Label
              x={L.cancelled.at[0]}
              y={L.cancelled.at[1]}
              anchor={L.cancelled.anchor}
              size={L.small}
              weight={500}
              tone={totals.statementTimeouts > 0 ? "block" : "idle"}
              mono
            >
              {copy.cancelled(totals.statementTimeouts)}
            </Label>
          ) : null}

          {/* Steps over the lanes */}
          {badges.map((badge, index) => {
            const tone = steps[index] ?? "idle";
            return (
              <g key={index}>
                <StepBadge x={badge.at[0]} y={badge.at[1]} n={index + 1} r={L.badgeR} tone={tone} />
                {badge.text ? (
                  <Label
                    x={badge.text.at[0]}
                    y={badge.text.at[1]}
                    anchor={badge.text.anchor}
                    size={L.small}
                    weight={tone === "idle" ? 400 : 600}
                    tone={tone}
                  >
                    {stepText[index]}
                  </Label>
                ) : null}
              </g>
            );
          })}

          {/* The value that matters: /orders latency, while its query stays 20 ms */}
          <Label x={L.latency[0]} y={L.latency[1] - captionOffset} size={L.caption}>
            {copy.ordersLatency}
          </Label>
          <ValueLabel
            x={L.latency[0]}
            y={L.latency[1]}
            size={L.valueSize}
            value={`${formatMs(latency.ms)}${latency.waiting ? "+" : ""}`}
            tone={ordersTone}
          />
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <p className="flex min-w-0 items-center gap-2 font-mono text-[11px] leading-tight">
          <span className="shrink-0 font-sans text-[12px] font-medium text-slate-500">
            {copy.logTitle}
          </span>
          <span
            className={`min-w-0 break-words ${log ? (log.tone === "fail" ? "text-red-700" : "text-amber-700") : "text-slate-400"}`}
            translate="no"
          >
            {log ? log.text : copy.logIdle}
          </span>
          <span className="ml-auto shrink-0">
            <InfoTip text={copy.logTip} />
          </span>
        </p>

        <div className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3.5 gap-y-1.5">
          <StripAxis top={`${top}s`} height={narrow ? 30 : 34} />
          <div className="grid gap-1">
            <LineStrip
              title={copy.chartTitle}
              max={top * 1000}
              height={narrow ? 30 : 34}
              series={[{ values: series, tone: "on", weight: 2 }]}
            />
            <BandRow
              cells={buckets.map((bucket) =>
                !bucket
                  ? null
                  : bucket.poolTimeouts > 0
                    ? { tone: "fail" }
                    : bucket.statementTimeouts > 0
                      ? { tone: "block" }
                      : bucket.leakWarnings > 0
                        ? { tone: "probe" }
                        : null,
              )}
              height={5}
              gap={1}
            />
          </div>
          <span />
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <Legend
              items={[
                { label: copy.legendLatency, tone: "on", shape: "line" },
                { label: copy.legendPoolTimeout, tone: "fail" },
                { label: copy.legendCancel, tone: "block" },
                { label: copy.legendLeak, tone: "probe" },
              ]}
            />
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
              {copy.modelSpec}
              <InfoTip text={copy.modelTip} />
            </span>
          </div>
        </div>

        <div ref={controlsRef} className="mt-3 border-t border-slate-300/70 pt-3">
          <ControlColumns
            template={
              isFourColumns
                ? "minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 0.9fr) minmax(0, 0.9fr)"
                : "repeat(2, minmax(0, 1fr))"
            }
          >
            <ControlColumn title={copy.poolTitle} restarts className={CHOICE_FIT}>
              <RangeControl
                label={copy.poolSize}
                param={CONFIG_NAMES.maximumPoolSize}
                tip={copy.poolSizeTip}
                value={settings.maximumPoolSize}
                min={4}
                max={20}
                onChange={(value) => restart({ maximumPoolSize: value })}
              />
              <ChoiceControl
                label={copy.waitLimit}
                param={CONFIG_NAMES.connectionTimeout}
                tip={copy.waitLimitTip}
                value={settings.connectionTimeout}
                options={[30_000, 5000, 1000].map((value) => ({ value, label: `${value}` }))}
                onChange={(value) => restart({ connectionTimeout: value })}
              />
            </ControlColumn>
            <ControlColumn title={copy.splitTitle} restarts>
              <SwitchControl
                label={copy.split}
                spec={copy.splitSpec}
                tip={copy.splitTip}
                checked={settings.isSplit}
                onChange={(checked) => restart({ isSplit: checked })}
              />
            </ControlColumn>
            <ControlColumn title={copy.pgTitle} restarts tip={copy.pgTip} className={CHOICE_FIT}>
              <ChoiceControl
                label={copy.statementTimeout}
                param={CONFIG_NAMES.statementTimeout}
                tip={copy.statementTimeoutTip}
                value={settings.statementTimeout}
                options={[
                  { value: 0, label: `0 ${copy.off}` },
                  { value: 2000, label: "2000" },
                ]}
                onChange={(value) => restart({ statementTimeout: value })}
              />
            </ControlColumn>
            <ControlColumn
              title={copy.faultTitle}
              restarts
              tip={copy.faultTip}
              className={CHOICE_FIT}
            >
              <ChoiceControl<FaultKind>
                label={copy.trigger}
                tip={copy.triggersTip}
                value={settings.fault}
                options={[
                  { value: "slow", label: copy.triggers.slow },
                  { value: "leak", label: copy.triggers.leak },
                ]}
                onChange={(value) => restart({ fault: value })}
              />
              <ChoiceControl
                label={copy.leak}
                param={CONFIG_NAMES.leakDetectionThreshold}
                tip={copy.leakTip}
                value={settings.leakDetectionThreshold}
                options={[
                  { value: 0, label: `0 ${copy.off}` },
                  { value: 5000, label: "5000" },
                ]}
                onChange={(value) => restart({ leakDetectionThreshold: value })}
              />
            </ControlColumn>
          </ControlColumns>
          <p className="mt-3 inline-flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-500">
            <span>{copy.related}</span>
            {RELATED.map((slug) => {
              const entry = findPatternBySlug(slug);
              return entry ? (
                <Link
                  key={slug}
                  to={patternPath(entry)}
                  className="text-slate-800 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-800"
                >
                  {copy.links[slug]}
                </Link>
              ) : null;
            })}
          </p>
        </div>
      </div>
    </section>
  );
}
