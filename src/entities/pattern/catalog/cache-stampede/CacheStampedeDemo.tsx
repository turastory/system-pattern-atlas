import { useRef, useState } from "react";
import { Link } from "react-router";

import { findPatternBySlug } from "@/entities/pattern/catalog";
import { COPY } from "@/entities/pattern/catalog/cache-stampede/copy";
import {
  CacheStampedeSimulation,
  CONFIG_NAMES,
  DEFAULT_PARAMS,
  TICK_MS,
  type Scenario,
  type SimulationParams,
} from "@/entities/pattern/catalog/cache-stampede/simulation";
import {
  chartPoints,
  freshShare,
  laneDots,
  latestBurst,
  oldestWaitMs,
  queryTone,
  recentRate,
} from "@/entities/pattern/catalog/cache-stampede/stage";
import { patternPath } from "@/entities/pattern/model/pattern";
import { useLocale } from "@/shared/i18n/locale";
import { Legend } from "@/shared/sim/charts";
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
  ChoiceControl,
  ControlColumn,
  ControlColumns,
  InfoTip,
  RangeControl,
  SwitchControl,
} from "@/shared/sim/panel";
import { toneColor, type Tone } from "@/shared/sim/palette";
import { PermitPool } from "@/shared/sim/permits";
import { Sparkline } from "@/shared/sim/sparkline";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

const CHART_BUCKETS = 80; // 20 s of 0.25 s buckets
const QUEUE_CELLS = 20;
const PER_QUEUE_CELL = 5;
/** A ChoiceControl header whose config name may shrink instead of leaving its column. */
const CHOICE_FIT = "[&_span[id]]:min-w-0";
const RELATED = ["thundering-herd", "graceful-degradation", "load-shedding"] as const;

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Positions for one diagram size, in user units. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly users: Box;
  readonly cache: Box;
  readonly db: Box;
  readonly nodeFont: number;
  readonly glyphScale: number;
  readonly inLane: Point[];
  readonly answerLane: Point[];
  readonly queryLane: Point[];
  readonly resultLane: Point[];
  readonly rateSize: number;
  readonly inRate: Point;
  readonly queryRate: Point;
  readonly small: number;
  readonly caption: number;
  readonly value: number;
  /** Value centres; captions and lines under them are placed from these. */
  readonly wait: Point;
  readonly burst: Point;
  readonly valueAnchor: { readonly wait: "middle" | "start"; readonly burst: "middle" | "end" };
  readonly spec: readonly Point[];
  readonly badgeR: number;
  readonly badges: readonly { at: Point; text: Point; anchor: "start" | "middle" | "end" }[];
  readonly pool: Box;
  readonly queue: Box;
  readonly chart: Box;
  readonly packetR: number;
}

const WIDE: Layout = (() => {
  const y = 190;
  const h = 76;
  return {
    width: 1000,
    height: 410,
    users: { x: 110, y, w: 130, h },
    cache: { x: 480, y, w: 160, h },
    db: { x: 860, y, w: 150, h },
    nodeFont: 14,
    glyphScale: 1.05,
    inLane: [
      [179, y - 12],
      [394, y - 12],
    ],
    answerLane: [
      [394, y + 12],
      [179, y + 12],
    ],
    queryLane: [
      [566, y - 12],
      [779, y - 12],
    ],
    resultLane: [
      [779, y + 12],
      [566, y + 12],
    ],
    rateSize: 22,
    inRate: [287, y - 36],
    queryRate: [672, y - 36],
    small: 13,
    caption: 13,
    value: 40,
    wait: [110, 78],
    burst: [860, 78],
    valueAnchor: { wait: "middle", burst: "middle" },
    spec: [[480, 116]],
    badgeR: 11,
    badges: [
      { at: [416, 262], text: [433, 262], anchor: "start" },
      { at: [588, 262], text: [605, 262], anchor: "start" },
      { at: [772, 259], text: [800, 302], anchor: "start" },
      { at: [58, 296], text: [75, 296], anchor: "start" },
    ],
    pool: { x: 794, y: 246, w: 136, h: 26 },
    queue: { x: 800, y: 279, w: 124, h: 9 },
    chart: { x: 70, y: 336, w: 915, h: 60 },
    packetR: 4.5,
  };
})();

const NARROW: Layout = (() => {
  const y = 140;
  const h = 58;
  return {
    width: 400,
    height: 352,
    users: { x: 42, y, w: 68, h },
    cache: { x: 196, y, w: 96, h },
    db: { x: 344, y, w: 90, h },
    nodeFont: 11,
    glyphScale: 0.7,
    inLane: [
      [79, y - 9],
      [145, y - 9],
    ],
    answerLane: [
      [145, y + 9],
      [79, y + 9],
    ],
    queryLane: [
      [247, y - 9],
      [296, y - 9],
    ],
    resultLane: [
      [296, y + 9],
      [247, y + 9],
    ],
    rateSize: 13,
    inRate: [112, y - 21],
    queryRate: [271, y - 21],
    small: 11,
    caption: 11,
    value: 24,
    wait: [8, 48],
    burst: [392, 48],
    valueAnchor: { wait: "start", burst: "end" },
    spec: [
      [196, 76],
      [196, 90],
    ],
    badgeR: 8,
    badges: [
      { at: [16, 192], text: [29, 192], anchor: "start" },
      { at: [16, 213], text: [29, 213], anchor: "start" },
      { at: [16, 234], text: [29, 234], anchor: "start" },
      { at: [16, 255], text: [29, 255], anchor: "start" },
    ],
    pool: { x: 300, y: 184, w: 90, h: 20 },
    queue: { x: 303, y: 210, w: 84, h: 7 },
    chart: { x: 34, y: 282, w: 356, h: 56 },
    packetR: 3,
  };
})();

/** The settings the controls change; each change restarts the run. */
type Settings = Pick<
  SimulationParams,
  | "scenario"
  | "requestsPerSecond"
  | "proxyCacheValidMs"
  | "proxyCacheLock"
  | "proxyCacheLockTimeoutMs"
  | "useStaleUpdating"
  | "recomputeMs"
  | "dbPool"
>;

const DEFAULT_SETTINGS: Settings = {
  scenario: DEFAULT_PARAMS.scenario,
  requestsPerSecond: DEFAULT_PARAMS.requestsPerSecond,
  proxyCacheValidMs: DEFAULT_PARAMS.proxyCacheValidMs,
  proxyCacheLock: DEFAULT_PARAMS.proxyCacheLock,
  proxyCacheLockTimeoutMs: DEFAULT_PARAMS.proxyCacheLockTimeoutMs,
  useStaleUpdating: DEFAULT_PARAMS.useStaleUpdating,
  recomputeMs: DEFAULT_PARAMS.recomputeMs,
  dbPool: DEFAULT_PARAMS.dbPool,
};

const newSim = (settings: Settings) =>
  new CacheStampedeSimulation({ ...DEFAULT_PARAMS, ...settings });

export function CacheStampedeDemo() {
  const copy = COPY[useLocale()];
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  // The model is mutable; `frame` re-renders after each change to it.
  const [sim, setSim] = useState(() => newSim(DEFAULT_SETTINGS));
  const [, setFrame] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;
  const controlsRef = useRef<HTMLDivElement>(null);
  const isFourColumns = useStageWidth(controlsRef) >= 1000;

  const tick = sim.ticks.at(-1);
  const burst = latestBurst(sim);
  const active = burst?.active ?? false;
  const cacheState = sim.cacheState();
  const waiting = tick?.waiting ?? 0;
  const staleNow = (tick?.stale ?? 0) > 0;
  // The copy served in the last tick expired when this burst's background query was issued.
  const staleAge = staleNow && tick && burst ? tick.at - burst.startAt : 0;
  const fresh = freshShare(sim);
  const freshLeft = sim.entry ? Math.max(0, sim.entry.expiresAt - sim.now) : 0;

  const status: StageStatus | null =
    active && burst && burst.queries > 1 && !staleNow
      ? { text: copy.status.stampede(burst.queries), tone: "fail" }
      : staleNow
        ? { text: copy.status.stale, tone: "block" }
        : active && waiting > 0
          ? { text: copy.status.locked(waiting), tone: "probe" }
          : active
            ? { text: copy.status.refresh, tone: "probe" }
            : burst && sim.now - burst.endAt < 2000
              ? { text: copy.status.refilled(burst.queries), tone: "ok" }
              : cacheState === "fresh"
                ? { text: copy.status.fresh(copy.seconds(freshLeft)) }
                : null;

  // The model moves in whole 50 ms ticks; frames are shorter, so carry the remainder.
  const carry = useRef(0);
  useStageClock(
    (ms) => {
      carry.current += ms;
      const whole = Math.floor(carry.current / TICK_MS) * TICK_MS;
      carry.current -= whole;
      if (whole > 0) sim.advance(whole);
      setFrame((frame) => frame + 1);
    },
    sim.now,
    status,
  );

  const restart = (change: Partial<Settings>) => {
    const next = { ...settings, ...change };
    setSettings(next);
    carry.current = 0;
    setSim(newSim(next));
  };

  const L = narrow ? NARROW : WIDE;
  const { running, queued } = sim.queries();
  const pool = sim.params.dbPool;
  const arrivals = Math.round(recentRate(sim, "arrived", 1000));
  const queryRate = Math.round(recentRate(sim, "queries", 1000));
  const answers =
    recentRate(sim, "hits", 1000) +
    recentRate(sim, "stale", 1000) +
    recentRate(sim, "answered", 1000);
  const longestWait = Math.max(sim.totals().maxLatencyMs, oldestWaitMs(sim, burst));
  const burstQueries = burst?.queries ?? 0;
  const burstTone: Tone = burstQueries > 1 ? "block" : "on";
  const queryLaneTone: Tone =
    queryRate > 0 ? (active && burstQueries > 1 ? "block" : "probe") : "idle";
  const answerTone: Tone = staleNow ? "block" : answers > 0 ? "on" : "idle";
  const missing = cacheState !== "fresh";

  const steps: { tone: Tone; text: string }[] = [
    {
      tone: missing ? "block" : "idle",
      text:
        cacheState === "empty"
          ? copy.steps.empty
          : cacheState === "expired"
            ? copy.steps.expired
            : copy.steps.fresh(copy.seconds(freshLeft)),
    },
    {
      tone: active ? (burstQueries > 1 ? "block" : "probe") : "idle",
      text: copy.steps.toDb(active ? burstQueries : 0),
    },
    {
      tone: queued.length > 0 ? "fail" : running.length > 0 ? "on" : "idle",
      text: copy.steps.dbQueue(queued.length),
    },
    staleNow
      ? { tone: "block", text: copy.steps.stale(copy.seconds(staleAge)) }
      : { tone: waiting > 0 ? "block" : "idle", text: copy.steps.waiting(waiting) },
  ];

  const points = chartPoints(sim, CHART_BUCKETS);
  const top = Math.ceil(Math.max(pool, ...points.map((p) => Math.max(p.db, p.waiting))) / 50) * 50;
  const C = L.chart;
  const step = C.w / (CHART_BUCKETS - 1);
  const offset = CHART_BUCKETS - points.length;
  const bucketX = (index: number) => C.x + (offset + index) * step;

  const queueFilled = Math.min(QUEUE_CELLS, Math.ceil(queued.length / PER_QUEUE_CELL));
  const specLines = narrow
    ? [
        `${CONFIG_NAMES.proxyCacheValidMs} ${sim.params.proxyCacheValidMs / 1000}s`,
        `${CONFIG_NAMES.proxyCacheLock} ${sim.params.proxyCacheLock ? "on" : "off"}`,
      ]
    : [
        `${CONFIG_NAMES.proxyCacheValidMs} ${sim.params.proxyCacheValidMs / 1000}s  ${CONFIG_NAMES.proxyCacheLock} ${sim.params.proxyCacheLock ? "on" : "off"}`,
      ];

  // Captions above the values and lines under them, drawn apart from ValueLabel so they clear it.
  const above = L.value * 0.77 + L.caption * 0.7;
  const below = L.value * 0.62 + L.small * 0.9;

  return (
    <section aria-label={copy.title} className="grid w-full gap-4 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[960px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Lanes and the requests on them */}
          <Lane
            points={L.inLane}
            tone="on"
            weight={loadWeight(arrivals, 90, 1.4, narrow ? 4 : 6)}
          />
          <Lane
            points={L.answerLane}
            tone={answerTone}
            weight={loadWeight(answers, 90, 1.2, narrow ? 4 : 6)}
          />
          <Lane
            points={L.queryLane}
            tone={queryLaneTone}
            weight={loadWeight(queryRate, 30, 1.4, narrow ? 4 : 7)}
          />
          <Lane points={L.resultLane} tone={running.length > 0 ? "on" : "idle"} weight={1.4} />
          {laneDots(arrivals, sim.now).map((t, dot) => (
            <Packet key={`in${dot}`} points={L.inLane} t={t} r={L.packetR} />
          ))}
          {laneDots(answers, sim.now).map((t, dot) => (
            <Packet
              key={`an${dot}`}
              points={L.answerLane}
              t={t}
              tone={staleNow ? "block" : "on"}
              r={L.packetR}
            />
          ))}
          {laneDots(queryRate, sim.now, 20).map((t, dot) => (
            <Packet key={`q${dot}`} points={L.queryLane} t={t} tone={queryLaneTone} r={L.packetR} />
          ))}

          {/* Nodes */}
          <Node
            {...L.users}
            role="client"
            glyph="users"
            label={copy.users}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
          />
          <Node
            {...L.cache}
            role="cache"
            glyph="cache"
            label={copy.cache}
            tone={missing ? "block" : undefined}
            countdown={fresh}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
          />
          <Node
            {...L.db}
            role="store"
            glyph="database"
            label={copy.db}
            tone={queued.length > 0 ? "fail" : undefined}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
          />

          {/* DB pool and queue */}
          <PermitPool
            {...L.pool}
            size={pool}
            rows={pool > 10 ? 2 : 1}
            pad={narrow ? 3 : 5}
            gap={narrow ? 1.5 : 2.5}
            permits={running.map((query) => ({ tone: queryTone(query) }))}
            {...(running.length >= pool ? { tone: "fail" as const } : {})}
          />
          <Cells
            {...L.queue}
            slots={QUEUE_CELLS}
            gap={1.2}
            tones={Array.from({ length: queueFilled }, () => "fail" as const)}
          />

          {/* Rates on the lanes and the cache settings */}
          <Label x={L.inRate[0]} y={L.inRate[1]} size={L.rateSize} weight={650} tone="on" mono>
            {copy.perSecond(arrivals)}
          </Label>
          <Label
            x={L.queryRate[0]}
            y={L.queryRate[1]}
            size={L.rateSize}
            weight={650}
            tone={queryLaneTone}
            mono
          >
            {copy.perSecond(queryRate)}
          </Label>
          {specLines.map((text, index) => (
            <Label
              key={index}
              x={L.spec[index]?.[0] ?? 0}
              y={L.spec[index]?.[1] ?? 0}
              size={L.small - 1}
              weight={500}
              mono
            >
              <tspan style={{ whiteSpace: "pre" }}>{text}</tspan>
            </Label>
          ))}

          {/* Users: the longest wait so far */}
          <Label x={L.wait[0]} y={L.wait[1] - above} anchor={L.valueAnchor.wait} size={L.caption}>
            {copy.longestWait}
          </Label>
          <ValueLabel
            x={L.wait[0]}
            y={L.wait[1]}
            size={L.value}
            anchor={L.valueAnchor.wait}
            value={copy.seconds(longestWait)}
            tone={longestWait >= 1000 ? "fail" : "on"}
          />
          <Label
            x={L.wait[0]}
            y={L.wait[1] + below}
            anchor={L.valueAnchor.wait}
            size={L.small - 1}
            weight={500}
            tone={waiting > 0 ? "block" : "idle"}
            mono
          >
            {copy.waitingNow(waiting)}
          </Label>

          {/* DB: queries for the latest expiry */}
          <Label
            x={L.burst[0]}
            y={L.burst[1] - above}
            anchor={L.valueAnchor.burst}
            size={L.caption}
          >
            {copy.burstQueries}
          </Label>
          <ValueLabel
            x={L.burst[0]}
            y={L.burst[1]}
            size={L.value}
            anchor={L.valueAnchor.burst}
            value={String(burstQueries)}
            tone={burstTone}
          />
          <Label
            x={L.burst[0]}
            y={L.burst[1] + below}
            anchor={L.valueAnchor.burst}
            size={L.small - 1}
            weight={500}
            tone={
              burst && burstQueries > 1 && burst.endAt - burst.startAt >= 1000 ? "fail" : "idle"
            }
            mono
          >
            {copy.dbBusy(copy.seconds(burst ? burst.endAt - burst.startAt : 0))}
          </Label>

          {/* Step badges with their text */}
          {steps.map((item, index) => {
            const at = L.badges[index];
            if (!at) return null;
            return (
              <g key={index}>
                <StepBadge x={at.at[0]} y={at.at[1]} n={index + 1} tone={item.tone} r={L.badgeR} />
                <Label
                  x={at.text[0]}
                  y={at.text[1]}
                  anchor={at.anchor}
                  size={L.small}
                  weight={item.tone === "idle" ? 400 : 600}
                  tone={item.tone}
                >
                  {item.text}
                </Label>
              </g>
            );
          })}

          {/* Timeline: expired or empty stretches, DB queries and waiting requests */}
          {points.map((point, index) =>
            point.missing ? (
              <rect
                key={index}
                x={Math.max(C.x, bucketX(index) - step / 2)}
                y={C.y}
                width={
                  Math.min(C.x + C.w, bucketX(index) + step / 2) -
                  Math.max(C.x, bucketX(index) - step / 2)
                }
                height={C.h}
                fill={toneColor("block")}
                opacity={0.13}
              />
            ) : null,
          )}
          <Sparkline
            x={C.x}
            y={C.y}
            w={C.w}
            h={C.h}
            min={0}
            max={top}
            length={CHART_BUCKETS}
            topLabel={String(top)}
            bottomLabel="0"
            labelSize={L.small - 2}
            series={[
              { values: points.map((point) => point.db), tone: "block", weight: 1.8 },
              { values: points.map((point) => point.waiting), tone: "on", weight: 1.4 },
              { values: points.map(() => pool), tone: "idle", weight: 1.2, dashed: true },
            ]}
          />
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Legend
            items={[
              { label: copy.legendDb, tone: "block", shape: "line" },
              { label: copy.legendWaiting, tone: "on", shape: "line" },
              { label: copy.legendPool, tone: "idle", shape: "dashed" },
              { label: copy.legendMissing, tone: "block", shape: "box" },
            ]}
          />
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
            {copy.modelSpec(
              sim.params.requestsPerSecond,
              copy.seconds(sim.params.recomputeMs),
              pool,
            )}
            <InfoTip text={copy.modelTip} />
          </span>
        </div>

        <div ref={controlsRef} className="mt-4 border-t border-slate-300/70 pt-4">
          <ControlColumns
            template={
              isFourColumns
                ? "minmax(0, 1.15fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr)"
                : "repeat(2, minmax(0, 1fr))"
            }
          >
            <ControlColumn title={copy.cacheTitle} restarts className={CHOICE_FIT}>
              <ChoiceControl<Scenario>
                label={copy.scenario}
                tip={copy.scenarioTip}
                value={settings.scenario}
                options={[
                  { value: "expiry", label: copy.scenarios.expiry },
                  { value: "cold-start", label: copy.scenarios["cold-start"] },
                ]}
                onChange={(scenario) => restart({ scenario })}
              />
              <RangeControl
                label={copy.rate}
                tip={copy.rateTip}
                value={settings.requestsPerSecond}
                min={50}
                max={400}
                step={50}
                format={copy.perSecond}
                onChange={(requestsPerSecond) => restart({ requestsPerSecond })}
              />
              <RangeControl
                label={copy.ttl}
                param={CONFIG_NAMES.proxyCacheValidMs}
                tip={copy.ttlTip}
                value={settings.proxyCacheValidMs / 1000}
                min={5}
                max={30}
                step={5}
                format={(value) => `${value}s`}
                onChange={(value) => restart({ proxyCacheValidMs: value * 1000 })}
              />
            </ControlColumn>
            <ControlColumn title={copy.lockTitle} restarts className={CHOICE_FIT}>
              <SwitchControl
                label={copy.lock}
                spec={`${CONFIG_NAMES.proxyCacheLock} on`}
                tip={copy.lockTip}
                checked={settings.proxyCacheLock}
                onChange={(proxyCacheLock) => restart({ proxyCacheLock })}
              />
              <ChoiceControl
                label={copy.lockTimeout}
                param={CONFIG_NAMES.proxyCacheLockTimeoutMs}
                tip={copy.lockTimeoutTip}
                value={settings.proxyCacheLockTimeoutMs}
                options={[1000, 5000].map((value) => ({ value, label: `${value / 1000}s` }))}
                onChange={(proxyCacheLockTimeoutMs) => restart({ proxyCacheLockTimeoutMs })}
              />
            </ControlColumn>
            <ControlColumn title={copy.staleTitle} restarts>
              <SwitchControl
                label={copy.stale}
                spec={`${CONFIG_NAMES.useStaleUpdating}  proxy_cache_background_update on`}
                tip={copy.staleTip}
                checked={settings.useStaleUpdating}
                onChange={(useStaleUpdating) => restart({ useStaleUpdating })}
              />
            </ControlColumn>
            <ControlColumn title={copy.dbTitle} restarts className={CHOICE_FIT}>
              <ChoiceControl
                label={copy.recompute}
                tip={copy.recomputeTip}
                value={settings.recomputeMs}
                options={[500, 1000, 3000, 7000].map((value) => ({
                  value,
                  label: copy.seconds(value),
                }))}
                onChange={(recomputeMs) => restart({ recomputeMs })}
              />
              <ChoiceControl
                label={copy.pool}
                tip={copy.poolTip}
                value={settings.dbPool}
                options={[5, 10, 20].map((value) => ({ value, label: String(value) }))}
                onChange={(dbPool) => restart({ dbPool })}
              />
            </ControlColumn>
          </ControlColumns>
          <p className="mt-5 inline-flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-500">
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
