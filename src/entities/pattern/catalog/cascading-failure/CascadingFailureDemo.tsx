import { useRef, useState } from "react";
import { Link } from "react-router";

import { findPatternBySlug } from "@/entities/pattern/catalog";
import { COPY } from "@/entities/pattern/catalog/cascading-failure/copy";
import {
  CascadingFailureSimulation,
  CONFIG_NAMES,
  CRASH_QUEUE,
  DEFAULT_PARAMS,
  TICK_MS,
  type SimulationParams,
} from "@/entities/pattern/catalog/cascading-failure/simulation";
import {
  checkQueue,
  DownClock,
  isPanicking,
  laneDots,
  perSecond,
  queueTone,
  recentBuckets,
  recentSuccess,
  recentTotals,
  replicaLane,
  replicaTone,
  stagePhase,
  stepTones,
  TRIGGER_MS,
} from "@/entities/pattern/catalog/cascading-failure/stage";
import { patternPath } from "@/entities/pattern/model/pattern";
import { useLocale } from "@/shared/i18n/locale";
import { BandRow, Legend, LineStrip, StripAxis } from "@/shared/sim/charts";
import {
  Cells,
  Diagram,
  Label,
  Lane,
  loadWeight,
  LoopMark,
  Meter,
  Node,
  Packet,
  StepBadge,
  ValueLabel,
} from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import {
  ActionButton,
  ChoiceControl,
  ControlColumn,
  ControlColumns,
  InfoTip,
  RangeControl,
  SwitchControl,
} from "@/shared/sim/panel";
import type { Tone } from "@/shared/sim/palette";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

const CHART_BUCKETS = 60; // 30 s of 0.5 s buckets
const THREAD_CELLS = 26; // 5 threads per cell
const SHED_QUEUE = 10;
/**
 * ChoiceControl wraps its label line in a grid item that keeps its min-content width, so a long
 * config name pushes the line past a narrow column. Letting that item shrink truncates the name
 * instead.
 */
const CHOICE_FIT = "[&_span[id]]:min-w-0";
const RELATED = [
  "load-shedding",
  "bulkhead",
  "circuit-breaker",
  "retry-storm",
  "metastable-failure",
] as const;

/** The settings the controls change; the rest of the model keeps DEFAULT_PARAMS. */
interface Settings {
  readonly numRetries: number;
  readonly maxRequests: number;
  readonly healthyPanicThreshold: number;
  readonly isShedding: boolean;
}

const DEFAULT_SETTINGS: Settings = {
  numRetries: DEFAULT_PARAMS.numRetries,
  maxRequests: DEFAULT_PARAMS.maxRequests,
  healthyPanicThreshold: DEFAULT_PARAMS.healthyPanicThreshold,
  isShedding: false,
};

function paramsOf(settings: Settings, searchPerSecond: number): SimulationParams {
  return {
    ...DEFAULT_PARAMS,
    searchPerSecond,
    numRetries: settings.numRetries,
    maxRequests: settings.maxRequests,
    healthyPanicThreshold: settings.healthyPanicThreshold,
    shedQueue: settings.isShedding ? SHED_QUEUE : null,
  };
}

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Positions for one diagram size. The failure spreads from the servers toward the users. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly nodeFont: number;
  readonly glyphScale: number;
  readonly serverGlyph: number;
  readonly caption: number;
  readonly small: number;
  readonly packetR: number;
  readonly badgeR: number;
  readonly labelled: boolean;
  readonly replicas: readonly Box[];
  /** Load balancer to each replica. */
  readonly fan: readonly (readonly Point[])[];
  readonly meters: readonly Box[];
  readonly queueLabels: readonly { at: Point; anchor: "start" | "middle" }[];
  readonly crashes: { at: Point; size: number; anchor: "middle" | "end" };
  readonly balancer: Box;
  readonly healthNote: Point | null;
  /** Frontend to load balancer. */
  readonly call: readonly Point[];
  readonly retryMark: Point;
  readonly retryLabel: { at: Point; anchor: "start" | "middle" };
  readonly inFlight: { at: Point; anchor: "end" | "middle" };
  readonly frontend: Box;
  readonly pool: Box;
  readonly threads: { at: Point; size: number; anchor: "start" | "middle" };
  readonly users: Box;
  readonly searchLane: readonly Point[];
  readonly profileLane: readonly Point[];
  readonly search: { at: Point; size: number; anchor: "start" | "middle" };
  readonly profile: { at: Point; size: number; anchor: "end" | "middle" };
  /** Steps 1 to 5, in reading order. */
  readonly badges: readonly Point[];
}

/** Servers at the left, users at the right: the failure reads left to right. */
function wideLayout(count: number): Layout {
  const ys = Array.from({ length: count }, (_, index) => 96 + index * 76);
  const replicas = ys.map((y) => ({ x: 110, y, w: 124, h: 58 }));
  const balancer = { x: 420, y: 206, w: 110, h: 60 };
  const frontend = { x: 650, y: 206, w: 120, h: 60 };
  const users = { x: 910, y: 206, w: 110, h: 60 };
  return {
    width: 1000,
    height: 372,
    nodeFont: 14,
    glyphScale: 0.85,
    serverGlyph: 0.8,
    caption: 13,
    small: 11,
    packetR: 4.5,
    badgeR: 11,
    labelled: true,
    replicas,
    fan: ys.map((y): Point[] => [
      [balancer.x - balancer.w / 2 - 4, balancer.y],
      [250, y],
      [176, y],
    ]),
    meters: ys.map((y) => ({ x: 48, y: y + 34, w: 124, h: 4 })),
    queueLabels: ys.map((y) => ({ at: [182, y + 36] as Point, anchor: "start" as const })),
    crashes: { at: [110, 40], size: 30, anchor: "middle" },
    balancer,
    healthNote: [balancer.x, balancer.y + balancer.h / 2 + 16],
    call: [
      [frontend.x - frontend.w / 2 - 4, frontend.y],
      [balancer.x + balancer.w / 2 + 6, balancer.y],
    ],
    retryMark: [532, 188],
    retryLabel: { at: [532, 166], anchor: "middle" },
    inFlight: { at: [532, 224], anchor: "middle" },
    frontend,
    pool: { x: frontend.x - 60, y: frontend.y + 40, w: 120, h: 8 },
    threads: { at: [frontend.x, 304], size: 24, anchor: "middle" },
    users,
    searchLane: [
      [users.x - users.w / 2 - 4, 190],
      [frontend.x + frontend.w / 2 + 6, 190],
    ],
    profileLane: [
      [users.x - users.w / 2 - 4, 222],
      [frontend.x + frontend.w / 2 + 6, 222],
    ],
    search: { at: [790, 132], size: 22, anchor: "middle" },
    profile: { at: [800, 306], size: 32, anchor: "middle" },
    badges: [
      [215, 96],
      [305, 64],
      [balancer.x, 152],
      [frontend.x, 152],
      [782, 222],
    ],
  };
}

/** Servers on top, users at the bottom: the failure reads top to bottom. */
function narrowLayout(count: number): Layout {
  const xs = Array.from({ length: count }, (_, index) => 60 + index * 92);
  const replicas = xs.map((x) => ({ x, y: 96, w: 76, h: 50 }));
  const balancer = { x: 200, y: 206, w: 150, h: 44 };
  const frontend = { x: 200, y: 316, w: 150, h: 50 };
  const users = { x: 200, y: 456, w: 150, h: 48 };
  return {
    width: 400,
    height: 490,
    nodeFont: 12,
    glyphScale: 0.7,
    serverGlyph: 0.55,
    caption: 11,
    small: 10,
    packetR: 3.5,
    badgeR: 10,
    labelled: false,
    replicas,
    fan: xs.map((x): Point[] => [
      [balancer.x, balancer.y - balancer.h / 2 - 3],
      [x, 148],
      [x, 125],
    ]),
    meters: xs.map((x) => ({ x: x - 36, y: 62, w: 72, h: 3 })),
    queueLabels: xs.map((x) => ({ at: [x, 54] as Point, anchor: "middle" as const })),
    crashes: { at: [392, 30], size: 22, anchor: "end" },
    balancer,
    healthNote: null,
    call: [
      [frontend.x, frontend.y - frontend.h / 2 - 3],
      [balancer.x, balancer.y + balancer.h / 2 + 5],
    ],
    retryMark: [214, 260],
    retryLabel: { at: [228, 260], anchor: "start" },
    inFlight: { at: [188, 260], anchor: "end" },
    frontend,
    pool: { x: frontend.x - 75, y: frontend.y + 32, w: 150, h: 6 },
    threads: { at: [292, 330], size: 18, anchor: "start" },
    users,
    searchLane: [
      [165, users.y - users.h / 2 - 3],
      [165, 362],
    ],
    profileLane: [
      [235, users.y - users.h / 2 - 3],
      [235, 362],
    ],
    search: { at: [8, 410], size: 20, anchor: "start" },
    profile: { at: [392, 410], size: 24, anchor: "end" },
    badges: [
      [60, 26],
      [106, 152],
      [108, balancer.y],
      [108, frontend.y],
      [235, 396],
    ],
  };
}

const percent = (share: number) => (share === -1 ? "-" : `${Math.round(share * 100)}%`);
const successTone = (share: number): Tone => (share === -1 ? "idle" : share < 0.99 ? "fail" : "on");

export function CascadingFailureDemo() {
  const copy = COPY[useLocale()];
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [searchLoad, setSearchLoad] = useState(DEFAULT_PARAMS.searchPerSecond);
  // The model is mutable; `frame` re-renders after each change to it.
  const [run, setRun] = useState(() => ({
    sim: new CascadingFailureSimulation(paramsOf(DEFAULT_SETTINGS, DEFAULT_PARAMS.searchPerSecond)),
    clock: new DownClock(),
  }));
  const { sim, clock } = run;
  const [, setFrame] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;
  const controlsRef = useRef<HTMLDivElement>(null);
  const isFourColumns = useStageWidth(controlsRef) >= 1080;

  const phase = stagePhase(sim);
  const status: StageStatus | null =
    phase.kind === "steady"
      ? null
      : phase.kind === "recovered"
        ? { text: copy.status.recovered, tone: "ok" }
        : phase.kind === "contained"
          ? { text: copy.status.contained, tone: "block" }
          : { text: copy.status[phase.kind], tone: "fail" };

  // The model moves in whole 100 ms ticks; frames are shorter, so carry the remainder. The
  // first server dies at TRIGGER_MS, as in the card's scenario.
  const carry = useRef(0);
  useStageClock(
    (ms) => {
      carry.current += ms;
      while (carry.current >= TICK_MS - 1e-9) {
        carry.current -= TICK_MS;
        sim.advance(TICK_MS);
        if (sim.triggeredAt === null && sim.now >= TRIGGER_MS - 1e-9) sim.killReplica(0);
        clock.observe(sim);
      }
      setFrame((frame) => frame + 1);
    },
    sim.now,
    status,
  );

  /** Envoy and server settings shape the cluster, so they restart the run. */
  const restart = (change: Partial<Settings>) => {
    const next = { ...settings, ...change };
    setSettings(next);
    carry.current = 0;
    setRun({
      sim: new CascadingFailureSimulation(paramsOf(next, searchLoad)),
      clock: new DownClock(),
    });
  };

  const views = sim.replicaViews();
  const L = narrow ? narrowLayout(views.length) : wideLayout(views.length);
  const check = checkQueue(sim);
  const recent = recentTotals(sim);
  const searchShare = recentSuccess(sim, "search");
  const profileShare = recentSuccess(sim, "profile");
  const attemptsRate = recent.attempts;
  const retryShare = recent.attempts > 0 ? recent.retries / recent.attempts : 0;
  const serving = views.filter((view) => view.inRotation && view.state !== "down");
  const panic = isPanicking(sim, views);
  const crashes = sim.totals().crashes;
  const poolFull = recent.poolRejected > 0 || sim.busyThreads >= sim.params.threads;
  const steps = stepTones(sim);
  const searchFailing = searchShare !== -1 && searchShare < 0.99;
  const profileFailing = profileShare !== -1 && profileShare < 0.99;

  const buckets = recentBuckets(sim, CHART_BUCKETS);
  const searchOk = buckets.map((bucket) => (bucket ? perSecond(bucket.searchOk) : 0));
  const searchFailed = buckets.map((bucket) => (bucket ? perSecond(bucket.searchFailed) : 0));
  const profileFailed = buckets.map((bucket) => (bucket ? perSecond(bucket.profileFailed) : 0));
  const top = Math.ceil(Math.max(200, ...searchOk, ...searchFailed, ...profileFailed) / 100) * 100;

  const stepLabels = [
    copy.steps.down,
    copy.steps.excluded,
    copy.steps.piled,
    copy.steps.threads,
    copy.steps.profile,
  ];

  return (
    <section aria-label={copy.title} className="grid w-full gap-5 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[1000px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Lanes and the requests on them */}
          {views.map((view, index) => {
            const lane = replicaLane(view, check);
            const points = L.fan[index] ?? [];
            const rate = view.inRotation && serving.length > 0 ? attemptsRate / serving.length : 0;
            return (
              <g key={view.id}>
                <Lane
                  points={points}
                  tone={lane.tone}
                  dashed={lane.dashed}
                  weight={lane.dashed ? 1.4 : loadWeight(rate, 30, 1.6, narrow ? 4 : 5)}
                />
                {lane.dashed
                  ? null
                  : laneDots(rate, sim.now, 20, 4).map((t, dot) => (
                      <Packet
                        key={dot}
                        points={points}
                        t={t}
                        tone={lane.tone === "fail" ? "fail" : "on"}
                        r={L.packetR}
                      />
                    ))}
              </g>
            );
          })}
          <Lane
            points={L.call}
            tone={retryShare > 0.2 ? "block" : attemptsRate > 0 ? "on" : "idle"}
            weight={loadWeight(attemptsRate, 60, 1.6, narrow ? 5 : 7)}
          />
          {laneDots(attemptsRate, sim.now, 40).map((t, dot) => (
            <Packet
              key={dot}
              points={L.call}
              t={t}
              tone={retryShare > 0.2 ? "block" : "on"}
              r={L.packetR}
            />
          ))}
          <Lane
            points={L.searchLane}
            tone={searchFailing ? "fail" : "on"}
            weight={loadWeight(sim.params.searchPerSecond, 60, 1.6, narrow ? 4 : 5)}
          />
          {laneDots(sim.params.searchPerSecond, sim.now).map((t, dot) => (
            <Packet
              key={dot}
              points={L.searchLane}
              t={t}
              tone={searchFailing && dot % 2 === 0 ? "fail" : "on"}
              r={L.packetR}
            />
          ))}
          <Lane
            points={L.profileLane}
            tone={profileFailing ? "fail" : "on"}
            weight={loadWeight(sim.params.profilePerSecond, 60, 1.6, narrow ? 4 : 5)}
          />
          {laneDots(sim.params.profilePerSecond, sim.now).map((t, dot) => (
            <Packet
              key={dot}
              points={L.profileLane}
              t={t}
              tone={profileFailing && dot % 2 === 0 ? "fail" : "on"}
              r={L.packetR}
            />
          ))}

          {/* Servers: state, restart countdown and queue against the crash point */}
          {views.map((view, index) => {
            const box = L.replicas[index] as Box;
            const meter = L.meters[index] as Box;
            const queueLabel = L.queueLabels[index] as Layout["queueLabels"][number];
            const tone = queueTone(view.queue, check);
            return (
              <g key={view.id}>
                <Node
                  {...box}
                  role="service"
                  glyph="service"
                  label={copy.server(view.id + 1)}
                  tone={replicaTone(view)}
                  fontSize={L.nodeFont}
                  glyphScale={L.serverGlyph}
                  radius={narrow ? 9 : 11}
                  countdown={clock.left(sim, view.id)}
                />
                <Meter
                  {...meter}
                  value={view.queue / CRASH_QUEUE}
                  threshold={check / CRASH_QUEUE}
                  tone={tone}
                />
                <Label
                  x={queueLabel.at[0]}
                  y={queueLabel.at[1]}
                  anchor={queueLabel.anchor}
                  size={L.small}
                  weight={500}
                  tone={view.state === "down" ? "idle" : tone === "on" ? "idle" : tone}
                  mono
                >
                  {narrow ? view.queue : copy.queue(view.queue)}
                </Label>
              </g>
            );
          })}

          {/* Load balancer */}
          <Node
            {...L.balancer}
            role="gate"
            tone={panic ? "probe" : undefined}
            radius={narrow ? 9 : 12}
          >
            <Label
              x={L.balancer.x}
              y={L.balancer.y - (panic ? L.small * 0.7 : 0)}
              size={L.nodeFont}
              weight={600}
              tone="on"
            >
              {copy.balancer}
            </Label>
            {panic ? (
              <Label
                x={L.balancer.x}
                y={L.balancer.y + L.small * 0.9}
                size={L.small}
                weight={600}
                tone="probe"
              >
                {copy.panic}
              </Label>
            ) : null}
          </Node>
          {L.healthNote ? (
            <Label x={L.healthNote[0]} y={L.healthNote[1]} size={L.small} mono>
              {copy.healthCheck((sim.params.healthCheck.timeoutMs / 1000).toFixed(1))}
            </Label>
          ) : null}

          {/* Frontend and its shared thread pool */}
          <Node
            {...L.frontend}
            role="service"
            glyph="service"
            label={copy.frontend}
            tone={poolFull ? "fail" : undefined}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
            radius={narrow ? 9 : 12}
          />
          <Cells
            {...L.pool}
            slots={THREAD_CELLS}
            gap={narrow ? 1 : 1.5}
            tones={Array.from(
              {
                length: Math.min(
                  THREAD_CELLS,
                  Math.ceil((sim.busyThreads / sim.params.threads) * THREAD_CELLS),
                ),
              },
              () => (poolFull ? "fail" : "on"),
            )}
          />
          <Node
            {...L.users}
            role="client"
            glyph="users"
            label={copy.users}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
            radius={narrow ? 9 : 12}
          />

          {/* Retries and the in-flight count on the call to the cluster */}
          {sim.params.numRetries > 0 ? (
            <>
              <LoopMark
                x={L.retryMark[0]}
                y={L.retryMark[1]}
                size={narrow ? 11 : 14}
                tone={retryShare > 0.2 ? "block" : recent.retries > 0 ? "on" : "idle"}
              />
              <Label
                x={L.retryLabel.at[0]}
                y={L.retryLabel.at[1]}
                anchor={L.retryLabel.anchor}
                size={L.small}
                weight={500}
                tone={retryShare > 0.2 ? "block" : "idle"}
                mono
              >
                {`${CONFIG_NAMES.numRetries} ${sim.params.numRetries}`}
              </Label>
            </>
          ) : null}
          <Label
            x={L.inFlight.at[0]}
            y={L.inFlight.at[1]}
            anchor={L.inFlight.anchor}
            size={10}
            weight={500}
            tone={recent.overflow > 0 ? "block" : "idle"}
            mono
          >
            {copy.inFlight(sim.backendInFlight, sim.params.maxRequests)}
          </Label>

          {/* Steps over the lanes */}
          {L.badges.map((at, index) => (
            <StepBadge
              key={index}
              x={at[0]}
              y={at[1]}
              n={index + 1}
              r={L.badgeR}
              tone={steps[index] ?? "idle"}
              {...(L.labelled
                ? {
                    label: stepLabels[index],
                    labelAt: index === 4 ? ("below" as const) : ("above" as const),
                  }
                : {})}
            />
          ))}

          {/* Values next to what they measure */}
          <ValueLabel
            x={L.crashes.at[0]}
            y={L.crashes.at[1]}
            size={L.crashes.size}
            captionSize={L.caption}
            caption={copy.crashes}
            anchor={L.crashes.anchor}
            value={crashes}
            tone={crashes > 1 ? "fail" : "on"}
          />
          <ValueLabel
            x={L.threads.at[0]}
            y={L.threads.at[1]}
            size={L.threads.size}
            captionSize={L.caption}
            caption={copy.threads}
            anchor={L.threads.anchor}
            value={`${sim.busyThreads}/${sim.params.threads}`}
            tone={poolFull ? "fail" : sim.busyThreads >= sim.params.threads * 0.8 ? "block" : "on"}
          />
          <ValueLabel
            x={L.search.at[0]}
            y={L.search.at[1]}
            size={L.search.size}
            captionSize={L.caption}
            caption={copy.searchSuccess}
            anchor={L.search.anchor}
            value={percent(searchShare)}
            tone={successTone(searchShare)}
          />
          <ValueLabel
            x={L.profile.at[0]}
            y={L.profile.at[1]}
            size={L.profile.size}
            captionSize={L.caption}
            caption={copy.profileSuccess}
            anchor={L.profile.anchor}
            value={percent(profileShare)}
            tone={successTone(profileShare)}
          />
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3.5 gap-y-1.5">
          <StripAxis top={`${top}/s`} height={60} />
          <div className="grid gap-1">
            <LineStrip
              title={copy.chartTitle}
              max={top}
              height={60}
              series={[
                { values: searchFailed, tone: "fail", weight: 2.2 },
                { values: profileFailed, tone: "fail", weight: 1.6, dashed: true },
                { values: searchOk, tone: "on", weight: 1.6 },
              ]}
            />
            <BandRow
              cells={buckets.map((bucket) =>
                bucket && bucket.crashes > 0 ? { tone: "fail" } : null,
              )}
              height={6}
              gap={1}
            />
          </div>
          <span />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Legend
              items={[
                { label: copy.legendSearchOk, tone: "on", shape: "line" },
                { label: copy.legendSearchFailed, tone: "fail", shape: "line" },
                { label: copy.legendProfileFailed, tone: "fail", shape: "dashed" },
                { label: copy.legendCrash, tone: "fail" },
                { label: copy.legendExcluded, tone: "block" },
              ]}
            />
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
              {copy.modelSpec}
              <InfoTip text={copy.modelTip} />
            </span>
          </div>
        </div>

        <div ref={controlsRef} className="mt-5 border-t border-slate-300/70 pt-4">
          <ControlColumns
            template={
              isFourColumns
                ? "minmax(0, 1fr) minmax(0, 0.8fr) minmax(0, 1.2fr) minmax(0, 1fr)"
                : "repeat(2, minmax(0, 1fr))"
            }
          >
            <ControlColumn title={copy.incidentTitle}>
              <RangeControl
                label={copy.searchLoad}
                tip={copy.searchLoadTip}
                value={searchLoad}
                min={60}
                max={160}
                step={10}
                format={(value) => `${value}/s`}
                onChange={(value) => {
                  setSearchLoad(value);
                  sim.setLoad({ searchPerSecond: value });
                  setFrame((frame) => frame + 1);
                }}
              />
              <div>
                <ActionButton
                  tone="fail"
                  disabled={views.every((view) => view.state === "down")}
                  onClick={() => {
                    const target = views.find((view) => view.state !== "down");
                    if (target) sim.killReplica(target.id);
                    clock.observe(sim);
                    setFrame((frame) => frame + 1);
                  }}
                >
                  {copy.kill}
                </ActionButton>
              </div>
            </ControlColumn>
            <ControlColumn title={copy.routeTitle} restarts className={CHOICE_FIT}>
              <ChoiceControl
                label={copy.retries}
                param={CONFIG_NAMES.numRetries}
                tip={copy.retriesTip}
                value={settings.numRetries}
                options={[0, 1, 2].map((value) => ({ value, label: String(value) }))}
                onChange={(value) => restart({ numRetries: value })}
              />
            </ControlColumn>
            <ControlColumn title={copy.clusterTitle} restarts className={CHOICE_FIT}>
              <ChoiceControl
                label={copy.maxRequests}
                param={CONFIG_NAMES.maxRequests}
                tip={copy.maxRequestsTip}
                value={settings.maxRequests}
                options={[1024, 40].map((value) => ({ value, label: String(value) }))}
                onChange={(value) => restart({ maxRequests: value })}
              />
              <ChoiceControl
                label={copy.panicThreshold}
                param={CONFIG_NAMES.healthyPanicThreshold}
                tip={copy.panicThresholdTip}
                value={settings.healthyPanicThreshold}
                options={[
                  { value: 0, label: `0% ${copy.off}` },
                  { value: 50, label: "50%" },
                ]}
                onChange={(value) => restart({ healthyPanicThreshold: value })}
              />
            </ControlColumn>
            <ControlColumn title={copy.serverTitle} restarts>
              <SwitchControl
                label={copy.shed}
                spec={copy.shedSpec}
                tip={copy.shedTip}
                checked={settings.isShedding}
                onChange={(checked) => restart({ isShedding: checked })}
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
