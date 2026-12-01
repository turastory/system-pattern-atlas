import { useRef, useState } from "react";

import { COPY } from "@/entities/pattern/catalog/timeout/copy";
import {
  CONFIG_NAMES,
  THUMBNAIL_SCENARIO,
  TimeoutSimulation,
  type SimulationParams,
} from "@/entities/pattern/catalog/timeout/simulation";
import {
  FAULTS,
  lanePackets,
  LINGER_MS,
  longestWaitMs,
  perTryMs,
  requestRow,
  requestViews,
  stepTones,
  type FaultId,
  type RequestView,
} from "@/entities/pattern/catalog/timeout/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Legend } from "@/shared/sim/charts";
import { PercentileStrip } from "@/shared/sim/distribution";
import {
  Diagram,
  Label,
  Lane,
  LoopMark,
  Node,
  Packet,
  StepBadge,
  TxLane,
  ValueLabel,
} from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import {
  ChoiceControl,
  ControlColumn,
  ControlColumns,
  InfoTip,
  RangeControl,
} from "@/shared/sim/panel";
import type { Tone } from "@/shared/sim/palette";
import { SlotTracker } from "@/shared/sim/slots";
import {
  ClockGlyph,
  Deadline,
  TimeAxis,
  TimeRow,
  timeRowEndExtent,
  type TimeScale,
} from "@/shared/sim/timeline";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** The envoy.yaml budget, the same run the card thumbnail replays. */
const DEFAULT_PARAMS: SimulationParams = THUMBNAIL_SCENARIO.params;
const AXIS_MS = 1200;
const LATENCY_MAX_MS = 800;

const formatMs = (ms: number) =>
  ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`;

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

type Step = "connect" | "reply" | "retry" | "result";
type LaneId = "request" | "result" | "connect" | "reply";

/** Positions for one diagram size. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly nodes: { readonly client: Box; readonly envoy: Box; readonly service: Box };
  readonly lanes: Record<LaneId, readonly Point[]>;
  readonly badges: Record<Step, { at: Point; labelAt: "above" | "below" }>;
  readonly badgeR: number;
  readonly nodeFont: number;
  readonly glyphScale: number;
  readonly packetR: number;
  readonly caption: number;
  readonly loop: Point;
  readonly rate: Point;
  readonly serviceState: Point;
  readonly busy: { at: Point; size: number };
  readonly rejected: { at: Point; size: number };
  readonly longest: { at: Point; size: number };
  readonly scale: TimeScale;
  readonly sinceStart: Point;
  readonly rowY: (index: number) => number;
  readonly rowH: number;
  readonly chip: { x: number; w: number; font: number };
  readonly deadline: { y1: number; y2: number };
  readonly axisY: number;
  readonly ticks: readonly number[];
  readonly endSize: number;
}

const WIDE: Layout = {
  width: 1000,
  height: 392,
  nodes: {
    client: { x: 120, y: 70, w: 150, h: 64 },
    envoy: { x: 500, y: 70, w: 150, h: 64 },
    service: { x: 880, y: 70, w: 150, h: 64 },
  },
  lanes: {
    request: [
      [199, 57],
      [421, 57],
    ],
    result: [
      [421, 84],
      [199, 84],
    ],
    connect: [
      [579, 57],
      [801, 57],
    ],
    reply: [
      [801, 84],
      [579, 84],
    ],
  },
  badges: {
    connect: { at: [690, 57], labelAt: "above" },
    reply: { at: [690, 84], labelAt: "below" },
    retry: { at: [500, 38], labelAt: "above" },
    result: { at: [310, 84], labelAt: "below" },
  },
  badgeR: 11,
  nodeFont: 14,
  glyphScale: 1,
  packetR: 6,
  caption: 13,
  loop: [559, 52],
  rate: [120, 24],
  serviceState: [880, 24],
  busy: { at: [16, 150], size: 30 },
  rejected: { at: [118, 152], size: 13 },
  longest: { at: [984, 150], size: 30 },
  scale: { x: 64, w: 840, maxMs: AXIS_MS },
  sinceStart: [64, 176],
  rowY: (index) => 196 + index * 18,
  rowH: 8,
  chip: { x: 16, w: 34, font: 9.5 },
  deadline: { y1: 182, y2: 364 },
  axisY: 368,
  ticks: [0, 200, 400, 600, 800, 1000, 1200],
  endSize: 12,
};

const NARROW: Layout = {
  width: 400,
  height: 430,
  nodes: {
    client: { x: 62, y: 92, w: 100, h: 70 },
    envoy: { x: 200, y: 92, w: 100, h: 70 },
    service: { x: 338, y: 92, w: 100, h: 70 },
  },
  lanes: {
    request: [
      [114, 80],
      [148, 80],
    ],
    result: [
      [148, 104],
      [114, 104],
    ],
    connect: [
      [252, 80],
      [286, 80],
    ],
    reply: [
      [286, 104],
      [252, 104],
    ],
  },
  badges: {
    connect: { at: [269, 80], labelAt: "above" },
    reply: { at: [269, 104], labelAt: "below" },
    retry: { at: [200, 57], labelAt: "above" },
    result: { at: [131, 104], labelAt: "below" },
  },
  badgeR: 9,
  nodeFont: 12,
  glyphScale: 0.85,
  packetR: 4,
  caption: 11,
  loop: [237, 69],
  rate: [62, 44],
  serviceState: [338, 44],
  busy: { at: [4, 180], size: 22 },
  rejected: { at: [78, 181], size: 11 },
  longest: { at: [396, 180], size: 22 },
  scale: { x: 34, w: 300, maxMs: AXIS_MS },
  sinceStart: [34, 202],
  rowY: (index) => 222 + index * 18,
  rowH: 7,
  chip: { x: 4, w: 24, font: 9 },
  deadline: { y1: 208, y2: 400 },
  axisY: 404,
  ticks: [0, 400, 800, 1200],
  endSize: 10,
};

function newRun(params: SimulationParams) {
  return {
    sim: new TimeoutSimulation(params),
    slots: new SlotTracker<RequestView>(params.workers),
  };
}

export function TimeoutDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState(DEFAULT_PARAMS);
  const [faultId, setFaultId] = useState<FaultId>("healthy");
  // The model is mutable; `frame` re-renders after each change to it.
  const [run, setRun] = useState(() => newRun(DEFAULT_PARAMS));
  const [, setFrame] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;
  const controlsRef = useRef<HTMLDivElement>(null);
  // Four control columns leave the load values no room below this width, so they go two by two.
  const twoByTwo = useStageWidth(controlsRef) < 1000;
  const { sim, slots } = run;
  const { config, workers } = sim.params;

  const busy = sim.busyWorkers;
  const full = busy >= workers;
  const status: StageStatus | null = full
    ? { text: copy.status.full, tone: "block" }
    : faultId === "healthy"
      ? null
      : { text: copy.status[faultId], tone: "fail" };

  // The model is event-driven, so any frame length works without carrying a remainder.
  useStageClock(
    (ms) => {
      sim.advance(ms, FAULTS[faultId]);
      slots.update(requestViews(sim));
      setFrame((frame) => frame + 1);
    },
    sim.now,
    status,
  );

  /** Every setting here shapes each request from its start, so changing one restarts the run. */
  const restart = (change: Partial<SimulationParams>, configChange?: Partial<typeof config>) => {
    const next = { ...params, ...change, config: { ...params.config, ...configChange } };
    setParams(next);
    setRun(newRun(next));
  };

  const L = narrow ? NARROW : WIDE;
  const tones = stepTones(sim);
  const laneTone: Record<LaneId, Tone> = {
    request: sim.inFlight.length > 0 ? "on" : "idle",
    connect: tones.connect,
    reply: tones.reply,
    result: tones.result,
  };
  const packets = lanePackets(sim);
  const perTry = perTryMs(sim);
  const longest = longestWaitMs(sim);
  const unbounded = config.timeoutMs === 0;
  const longestTone: Tone = busy === 0 ? "idle" : unbounded && longest > AXIS_MS ? "fail" : "on";
  const recentlyCut = sim.recent.some(
    (item) => item.outcome === "timeout" && sim.now - item.endedAt < 400,
  );
  const serviceTone: Tone | undefined = faultId === "healthy" ? undefined : "fail";

  const latencies = sim.serviceLatencies;
  const percentiles = [50, 99, 99.9].map((p) => ({ p, at: sim.latencyPercentile(p) }));
  const threshold =
    perTry > 0
      ? { at: perTry, label: `${CONFIG_NAMES.perTryTimeoutMs} ${perTry}ms` }
      : config.timeoutMs > 0
        ? { at: config.timeoutMs, label: `${CONFIG_NAMES.timeoutMs} ${config.timeoutMs}ms` }
        : undefined;

  return (
    <section aria-label={copy.title} className="grid w-full gap-4 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[960px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Lanes */}
          {(Object.keys(L.lanes) as LaneId[]).map((lane) => (
            <Lane key={lane} points={L.lanes[lane]} tone={laneTone[lane]} />
          ))}

          {/* Nodes */}
          <Node
            {...L.nodes.client}
            role="client"
            glyph="client"
            label={copy.client}
            tone={full ? "block" : undefined}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
          />
          <Node
            {...L.nodes.envoy}
            role="gate"
            label={copy.envoy}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
          >
            <ClockGlyph
              x={L.nodes.envoy.x}
              y={L.nodes.envoy.y - L.nodeFont * 0.55}
              scale={L.glyphScale}
              share={unbounded ? Math.min(1, longest / AXIS_MS) : longest / config.timeoutMs}
              tone={unbounded && longest > AXIS_MS ? "fail" : recentlyCut ? "block" : "on"}
            />
          </Node>
          <Node
            {...L.nodes.service}
            role="service"
            glyph="service"
            label={copy.service}
            tone={serviceTone}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
          />
          {config.numRetries > 0 ? (
            <LoopMark
              x={L.loop[0]}
              y={L.loop[1]}
              size={narrow ? 10 : 14}
              tone={tones.retry === "idle" ? "idle" : "probe"}
            />
          ) : null}

          {/* Packets */}
          {packets.map((packet) => (
            <Packet
              key={packet.key}
              points={L.lanes[packet.lane]}
              t={packet.t}
              tone={packet.tone}
              r={L.packetR}
              {...(packet.mark ? { mark: packet.mark } : {})}
            />
          ))}

          {/* Step badges over the packets */}
          {(["connect", "reply", "retry", "result"] as const).map((step, index) => (
            <StepBadge
              key={step}
              x={L.badges[step].at[0]}
              y={L.badges[step].at[1]}
              n={index + 1}
              r={L.badgeR}
              tone={tones[step]}
              label={copy.steps[step]}
              labelAt={L.badges[step].labelAt}
            />
          ))}

          <Label x={L.rate[0]} y={L.rate[1]} size={L.caption} weight={500} mono>
            {sim.params.requestsPerSecond}/s
          </Label>
          <Label
            x={L.serviceState[0]}
            y={L.serviceState[1]}
            size={L.caption}
            weight={600}
            tone={faultId === "healthy" ? "idle" : "fail"}
          >
            {copy.serviceState[faultId]}
          </Label>

          {/* Workers: one row each, on time since the request started */}
          <ValueLabel
            x={L.busy.at[0]}
            y={L.busy.at[1]}
            size={L.busy.size}
            captionSize={L.caption}
            caption={copy.busy}
            anchor="start"
            value={`${busy}/${workers}`}
            tone={full ? "block" : "on"}
          />
          {sim.counters.rejected > 0 ? (
            <Label
              x={L.rejected.at[0]}
              y={L.rejected.at[1]}
              anchor="start"
              size={L.rejected.size}
              weight={600}
              tone="block"
              mono
            >
              {copy.rejected(sim.counters.rejected)}
            </Label>
          ) : null}
          <ValueLabel
            x={L.longest.at[0]}
            y={L.longest.at[1]}
            size={L.longest.size}
            captionSize={L.caption}
            caption={copy.longest}
            anchor="end"
            value={busy === 0 ? "-" : formatMs(longest)}
            tone={longestTone}
          />
          <Label x={L.sinceStart[0]} y={L.sinceStart[1]} anchor="start" size={L.caption - 1}>
            {copy.sinceStart}
          </Label>

          {slots.holders.map((holder, index) => {
            const y = L.rowY(index);
            const age = holder?.endedAt == null ? 0 : sim.now - holder.endedAt;
            const shown = holder !== null && age <= LINGER_MS;
            const row = shown ? requestRow(holder, sim.now, perTry) : null;
            const elapsed = holder ? (holder.endedAt ?? sim.now) - holder.startedAt : 0;
            const running = holder?.endedAt === null;
            const end = running
              ? elapsed > AXIS_MS
                ? formatMs(elapsed)
                : undefined
              : String(holder?.status);
            const endGap = row
              ? timeRowEndExtent({
                  scale: L.scale,
                  spans: row.spans,
                  h: L.rowH,
                  end,
                  endSize: L.endSize,
                })
              : null;
            return (
              <g key={index}>
                <TxLane
                  x={L.chip.x}
                  y={y}
                  w={L.scale.x + L.scale.w - L.chip.x}
                  label={index + 1}
                  role="worker"
                  chipWidth={L.chip.w}
                  fontSize={L.chip.font}
                  gaps={endGap ? [endGap] : []}
                />
                {row && holder ? (
                  <TimeRow
                    scale={L.scale}
                    y={y}
                    h={L.rowH}
                    spans={row.spans}
                    marks={row.marks}
                    {...(end === undefined ? {} : { end })}
                    endTone={running ? "fail" : holder.status === 200 ? "idle" : "fail"}
                    endSize={L.endSize}
                    fade={running ? 1 : Math.max(0.3, 1 - age / LINGER_MS)}
                  />
                ) : null}
              </g>
            );
          })}

          {unbounded ? (
            <Label
              x={L.scale.x + L.scale.w}
              y={L.deadline.y1 - 6}
              anchor="end"
              size={L.caption - 1}
              weight={600}
              tone={longestTone === "fail" ? "fail" : "idle"}
              mono
            >
              {copy.noRouteTimeout}
            </Label>
          ) : (
            <Deadline
              scale={L.scale}
              at={config.timeoutMs}
              y1={L.deadline.y1}
              y2={L.deadline.y2}
              label={copy.routeTimeout(formatMs(config.timeoutMs))}
              tone={recentlyCut ? "block" : "on"}
              size={L.caption - 1}
            />
          )}
          <TimeAxis scale={L.scale} y={L.axisY} ticks={L.ticks} size={L.caption - 2} />
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Legend
            items={[
              { label: copy.legendWait, tone: "on" },
              { label: copy.legendConnect, tone: "on", shape: "line" },
              { label: copy.legendRetry, tone: "probe" },
              { label: copy.legendBackoff, tone: "probe", shape: "dashed" },
              { label: copy.legendCut, tone: "block", shape: "line" },
            ]}
          />
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
            {copy.modelSpec(workers)}
            <InfoTip text={copy.modelTip} />
          </span>
        </div>

        <div className="mt-4 grid gap-1">
          <span className="text-[12px] font-medium text-slate-500">{copy.latencyTitle}</span>
          {latencies.length > 0 ? (
            <PercentileStrip
              title={copy.latencyTitle}
              values={latencies}
              maxMs={LATENCY_MAX_MS}
              height={narrow ? 28 : 34}
              minGap={narrow ? 0.3 : 0.14}
              markers={percentiles.map(({ p, at }) => ({ at, label: `p${p} ${Math.round(at)}ms` }))}
              {...(threshold ? { threshold } : {})}
            />
          ) : (
            <span className="font-mono text-[11px] text-slate-400">{copy.latencyEmpty}</span>
          )}
        </div>

        <div ref={controlsRef} className="mt-5 border-t border-slate-300/70 pt-4">
          <ControlColumns
            template={
              twoByTwo
                ? "repeat(2, minmax(0, 1fr))"
                : "minmax(0, 22fr) minmax(0, 44fr) minmax(0, 17fr) minmax(0, 17fr)"
            }
          >
            <ControlColumn title={copy.serviceTitle} className="max-sm:order-first">
              <ChoiceControl<FaultId>
                label={copy.fault}
                value={faultId}
                options={(["healthy", "hang", "partial", "unreachable"] as const).map((id) => ({
                  value: id,
                  label: copy.serviceState[id],
                }))}
                onChange={setFaultId}
              />
            </ControlColumn>
            <ControlColumn title={copy.routeTitle} restarts>
              <div className={`grid gap-x-6 gap-y-3 ${twoByTwo ? "" : "sm:grid-cols-2"}`}>
                <RangeControl
                  label={copy.timeout}
                  param={CONFIG_NAMES.timeoutMs}
                  tip={copy.timeoutTip}
                  value={params.config.timeoutMs}
                  min={0}
                  max={1000}
                  step={100}
                  format={(value) => (value === 0 ? `0 ${copy.off}` : `${value}ms`)}
                  onChange={(value) => restart({}, { timeoutMs: value })}
                />
                <RangeControl
                  label={copy.perTry}
                  param={CONFIG_NAMES.perTryTimeoutMs}
                  tip={copy.perTryTip}
                  value={params.config.perTryTimeoutMs}
                  min={0}
                  max={600}
                  step={50}
                  format={(value) =>
                    value === 0
                      ? copy.unset
                      : perTry === 0
                        ? `${value}ms ${copy.ignored}`
                        : `${value}ms`
                  }
                  onChange={(value) => restart({}, { perTryTimeoutMs: value })}
                />
                <RangeControl
                  label={copy.retries}
                  param={CONFIG_NAMES.numRetries}
                  tip={copy.retriesTip}
                  value={params.config.numRetries}
                  min={0}
                  max={3}
                  onChange={(value) => restart({}, { numRetries: value })}
                />
              </div>
            </ControlColumn>
            <ControlColumn title={copy.clusterTitle} restarts>
              <RangeControl
                label={copy.connect}
                param={CONFIG_NAMES.connectTimeoutMs}
                tip={copy.connectTip}
                value={params.config.connectTimeoutMs}
                min={50}
                max={500}
                step={50}
                format={(value) => `${value}ms`}
                onChange={(value) => restart({}, { connectTimeoutMs: value })}
              />
            </ControlColumn>
            <ControlColumn title={copy.loadTitle} restarts>
              <RangeControl
                label={copy.rate}
                value={params.requestsPerSecond}
                min={5}
                max={20}
                step={5}
                format={(value) => `${value}/s`}
                onChange={(value) => restart({ requestsPerSecond: value })}
              />
              <RangeControl
                label={copy.median}
                tip={copy.medianTip}
                value={params.medianLatencyMs}
                min={20}
                max={200}
                step={20}
                format={(value) => `${value}ms`}
                onChange={(value) => restart({ medianLatencyMs: value })}
              />
            </ControlColumn>
          </ControlColumns>
        </div>
      </div>
    </section>
  );
}
