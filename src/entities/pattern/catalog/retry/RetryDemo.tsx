import { useRef, useState } from "react";

import { COPY } from "@/entities/pattern/catalog/retry/copy";
import {
  CONFIG_NAMES,
  RetrySimulation,
  STEP_MS,
  THUMBNAIL_SCENARIO,
  type SimulationParams,
} from "@/entities/pattern/catalog/retry/simulation";
import {
  attemptSuccessShare,
  attemptsPerRequest,
  BREAKER,
  FAULTS,
  lanePackets,
  LINGER_MS,
  requestRow,
  requestViews,
  stepTones,
  successShare,
  type FaultId,
  type RequestView,
} from "@/entities/pattern/catalog/retry/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Legend } from "@/shared/sim/charts";
import {
  Diagram,
  Glyph,
  Label,
  Lane,
  LoopMark,
  Node,
  Packet,
  StepBadge,
  TxLane,
  ValueLabel,
  type SwitchState,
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
import { PAPER, type Tone } from "@/shared/sim/palette";
import { SlotTracker } from "@/shared/sim/slots";
import {
  Deadline,
  TimeAxis,
  TimeRow,
  timeRowEndExtent,
  type TimeScale,
} from "@/shared/sim/timeline";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** The application.yml retry with a 1 s deadline, the same run the card thumbnail replays. */
const DEFAULT_PARAMS: SimulationParams = THUMBNAIL_SCENARIO.params;
const AXIS_MS = 1500;
const ROWS = 7;

type MethodMode = "get" | "post" | "unsafe";

const formatMs = (ms: number) =>
  ms >= 1000 ? `${(ms / 1000).toFixed(ms % 1000 === 0 ? 0 : 1)}s` : `${Math.round(ms)}ms`;
const formatShare = (share: number) => `${Math.round(share * 100)}%`;

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

type Step = "attempt" | "reply" | "retry" | "result";
type LaneId = "request" | "result" | "attempt" | "reply";

/** Positions for one diagram size. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly nodes: { readonly caller: Box; readonly retry: Box; readonly service: Box };
  readonly lanes: Record<LaneId, readonly Point[]>;
  readonly badges: Record<Step, { at: Point; labelAt: "above" | "below" }>;
  readonly badgeR: number;
  readonly nodeFont: number;
  readonly glyphScale: number;
  readonly packetR: number;
  readonly caption: number;
  readonly loopSize: number;
  readonly breaker: { at: Point; scale: number; labelY: number };
  readonly success: { at: Point; size: number; anchor: "start" | "middle" };
  readonly perRequest: { at: Point; size: number; anchor: "end" | "middle" };
  readonly below: { x: number; y: number; gap: number; anchor: "end" | "middle" };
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
  height: 352,
  nodes: {
    caller: { x: 110, y: 104, w: 150, h: 64 },
    retry: { x: 470, y: 104, w: 150, h: 64 },
    service: { x: 860, y: 104, w: 150, h: 64 },
  },
  lanes: {
    request: [
      [189, 91],
      [391, 91],
    ],
    result: [
      [391, 118],
      [189, 118],
    ],
    attempt: [
      [549, 91],
      [781, 91],
    ],
    reply: [
      [781, 118],
      [549, 118],
    ],
  },
  badges: {
    attempt: { at: [610, 91], labelAt: "above" },
    reply: { at: [665, 118], labelAt: "below" },
    retry: { at: [470, 58], labelAt: "above" },
    result: { at: [290, 118], labelAt: "below" },
  },
  badgeR: 11,
  nodeFont: 14,
  glyphScale: 1,
  packetR: 6,
  caption: 13,
  loopSize: 22,
  breaker: { at: [722, 89], scale: 0.9, labelY: 68 },
  success: { at: [110, 43], size: 30, anchor: "middle" },
  perRequest: { at: [860, 43], size: 30, anchor: "middle" },
  below: { x: 860, y: 154, gap: 17, anchor: "middle" },
  scale: { x: 64, w: 840, maxMs: AXIS_MS },
  sinceStart: [64, 192],
  rowY: (index) => 214 + index * 17,
  rowH: 8,
  chip: { x: 12, w: 40, font: 9.5 },
  deadline: { y1: 200, y2: 324 },
  axisY: 328,
  ticks: [0, 250, 500, 750, 1000, 1250, 1500],
  endSize: 12,
};

const NARROW: Layout = {
  width: 400,
  height: 372,
  nodes: {
    caller: { x: 48, y: 112, w: 84, h: 66 },
    retry: { x: 200, y: 112, w: 84, h: 66 },
    service: { x: 352, y: 112, w: 84, h: 66 },
  },
  lanes: {
    request: [
      [94, 100],
      [154, 100],
    ],
    result: [
      [154, 124],
      [94, 124],
    ],
    attempt: [
      [246, 100],
      [306, 100],
    ],
    reply: [
      [306, 124],
      [246, 124],
    ],
  },
  badges: {
    attempt: { at: [262, 100], labelAt: "above" },
    reply: { at: [276, 124], labelAt: "below" },
    retry: { at: [200, 64], labelAt: "above" },
    result: { at: [124, 124], labelAt: "below" },
  },
  badgeR: 9,
  nodeFont: 12,
  glyphScale: 0.85,
  packetR: 4,
  caption: 11,
  loopSize: 17,
  breaker: { at: [291, 98], scale: 0.5, labelY: 84 },
  success: { at: [6, 44], size: 22, anchor: "start" },
  perRequest: { at: [394, 44], size: 22, anchor: "end" },
  below: { x: 394, y: 158, gap: 14, anchor: "end" },
  scale: { x: 38, w: 300, maxMs: AXIS_MS },
  sinceStart: [38, 200],
  rowY: (index) => 222 + index * 17,
  rowH: 7,
  chip: { x: 4, w: 30, font: 8.5 },
  deadline: { y1: 208, y2: 336 },
  axisY: 340,
  ticks: [0, 500, 1000, 1500],
  endSize: 10,
};

function newRun(params: SimulationParams) {
  return {
    sim: new RetrySimulation(params),
    slots: new SlotTracker<RequestView>(ROWS),
  };
}

const BREAKER_SWITCH: Record<string, SwitchState> = {
  CLOSED: "closed",
  OPEN: "open",
  HALF_OPEN: "half",
};

export function RetryDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState(DEFAULT_PARAMS);
  const [faultId, setFaultId] = useState<FaultId>("healthy");
  // The model is mutable; `frame` re-renders after each change to it.
  const [run, setRun] = useState(() => newRun(DEFAULT_PARAMS));
  const [, setFrame] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;
  const { sim, slots } = run;
  const { config } = sim.params;

  const breakerState = sim.breaker?.getState() ?? null;
  const status: StageStatus | null =
    breakerState === "OPEN"
      ? { text: copy.status.open, tone: "block" }
      : faultId === "healthy"
        ? null
        : { text: copy.status[faultId], tone: "fail" };

  // The model moves in whole 10 ms steps; frames are not whole steps, so carry the remainder.
  const carry = useRef(0);
  useStageClock(
    (ms) => {
      carry.current += ms;
      const whole = Math.floor(carry.current / STEP_MS) * STEP_MS;
      carry.current -= whole;
      if (whole > 0) {
        sim.advance(whole, FAULTS[faultId]);
        slots.update(requestViews(sim));
      }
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
    carry.current = 0;
  };
  const methodMode: MethodMode =
    params.postShare === 0 ? "get" : params.retryPosts ? "unsafe" : "post";

  const L = narrow ? NARROW : WIDE;
  const tones = stepTones(sim);
  const laneTone: Record<LaneId, Tone> = {
    request: sim.inFlight.length > 0 ? "on" : "idle",
    attempt: tones.attempt,
    reply: tones.reply,
    result: tones.result,
  };
  const attemptLane = L.lanes.attempt;
  const breakerShare =
    (L.breaker.at[0] - (attemptLane[0]?.[0] ?? 0)) /
    ((attemptLane[1]?.[0] ?? 1) - (attemptLane[0]?.[0] ?? 0));
  const packets = lanePackets(sim, breakerShare);

  const success = successShare(sim);
  const perRequest = attemptsPerRequest(sim);
  const attemptOk = attemptSuccessShare(sim);
  const { duplicates, rejectedByBreaker } = sim.counters;
  const amplified = perRequest !== null && perRequest > 1.05;
  const unbounded = config.timeoutMs === 0;
  const recentlyCut = sim.recent.some(
    (item) => item.result === "budget-exhausted" && sim.now - item.endedAt < 400,
  );
  const breakerTone: Tone =
    breakerState === "OPEN" ? "block" : breakerState === "HALF_OPEN" ? "probe" : "on";

  return (
    <section aria-label={copy.title} className="grid w-full gap-3 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[960px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Lanes */}
          {(Object.keys(L.lanes) as LaneId[]).map((lane) => (
            <Lane key={lane} points={L.lanes[lane]} tone={laneTone[lane]} />
          ))}

          {/* Nodes */}
          <Node
            {...L.nodes.caller}
            role="client"
            glyph="client"
            label={copy.caller}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
          />
          <Node {...L.nodes.retry} role="gate" label={copy.retry} fontSize={L.nodeFont}>
            <LoopMark
              x={L.nodes.retry.x}
              y={L.nodes.retry.y - L.nodeFont * 0.55}
              size={L.loopSize}
              tone={tones.retry === "idle" ? "on" : "probe"}
            />
          </Node>
          <Node
            {...L.nodes.service}
            role="service"
            glyph="service"
            label={copy.service}
            tone={faultId === "healthy" ? undefined : "fail"}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
          />
          {breakerState ? (
            <g>
              <rect
                x={L.breaker.at[0] - 28 * L.breaker.scale}
                y={L.breaker.at[1] - 12 * L.breaker.scale}
                width={56 * L.breaker.scale}
                height={24 * L.breaker.scale}
                fill={PAPER}
              />
              <Glyph
                kind="breaker"
                x={L.breaker.at[0]}
                y={L.breaker.at[1]}
                scale={L.breaker.scale}
                state={BREAKER_SWITCH[breakerState] ?? "closed"}
                tone={breakerTone}
              />
              {rejectedByBreaker > 0 ? (
                <Label
                  x={L.breaker.at[0]}
                  y={L.breaker.labelY}
                  size={L.caption - 1}
                  weight={600}
                  tone="block"
                  mono
                >
                  {copy.rejected(rejectedByBreaker)}
                </Label>
              ) : null}
            </g>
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
          {(["attempt", "reply", "retry", "result"] as const).map((step, index) => (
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

          {/* The two numbers: what the caller gets, what the service pays */}
          <ValueLabel
            x={L.success.at[0]}
            y={L.success.at[1]}
            size={L.success.size}
            anchor={L.success.anchor}
            captionSize={L.caption}
            caption={copy.success}
            value={success === null ? "-" : formatShare(success)}
            tone={success === null ? "idle" : success >= 0.95 ? "on" : "fail"}
          />
          <ValueLabel
            x={L.perRequest.at[0]}
            y={L.perRequest.at[1]}
            size={L.perRequest.size}
            anchor={L.perRequest.anchor}
            captionSize={L.caption}
            caption={copy.perRequest}
            value={perRequest === null ? "-" : `×${perRequest.toFixed(2)}`}
            tone={perRequest === null ? "idle" : amplified ? "block" : "on"}
          />
          {attemptOk !== null && attemptOk < 1 ? (
            <Label
              x={L.below.x}
              y={L.below.y}
              anchor={L.below.anchor}
              size={L.caption - 1}
              weight={600}
              tone="fail"
              mono
            >
              {copy.attemptSuccess(formatShare(attemptOk))}
            </Label>
          ) : null}
          {duplicates > 0 ? (
            <Label
              x={L.below.x}
              anchor={L.below.anchor}
              y={L.below.y + L.below.gap}
              size={L.caption - 1}
              weight={600}
              tone="fail"
              mono
            >
              {copy.duplicates(duplicates)}
            </Label>
          ) : null}

          {/* Calls in progress, on time since each started */}
          <Label x={L.sinceStart[0]} y={L.sinceStart[1]} anchor="start" size={L.caption - 1}>
            {copy.sinceStart}
          </Label>
          {slots.holders.map((holder, index) => {
            const y = L.rowY(index);
            const age = holder?.endedAt == null ? 0 : sim.now - holder.endedAt;
            const shown = holder !== null && age <= LINGER_MS;
            const row = shown ? requestRow(holder, sim.now, sim.params.perTryTimeoutMs) : null;
            const running = holder?.endedAt === null;
            const failed = holder?.result != null && holder.result !== "success";
            const end =
              row && holder && !running
                ? holder.duplicate
                  ? copy.duplicate
                  : failed && holder.result
                    ? copy.stop[holder.result]
                    : "200"
                : undefined;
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
                  label={shown ? holder.method : ""}
                  role="client"
                  {...(shown && holder.duplicate ? { tone: "fail" as const } : {})}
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
                    endTone={holder.duplicate || failed ? "fail" : "idle"}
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
              mono
            >
              {copy.noTimeout}
            </Label>
          ) : (
            <Deadline
              scale={L.scale}
              at={config.timeoutMs}
              y1={L.deadline.y1}
              y2={L.deadline.y2}
              label={copy.totalTimeout(formatMs(config.timeoutMs))}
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
              { label: copy.legendAttempt, tone: "on" },
              { label: copy.legendRetry, tone: "probe" },
              { label: copy.legendWait, tone: "probe", shape: "dashed" },
              { label: copy.legendFail, tone: "fail", shape: "dot" },
              { label: copy.legendCut, tone: "block", shape: "line" },
            ]}
          />
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
            {copy.modelSpec}
            <InfoTip text={copy.modelTip} />
          </span>
        </div>

        <div className="mt-4 border-t border-slate-300/70 pt-4">
          <ControlColumns template="minmax(0, 24fr) minmax(0, 50fr) minmax(0, 26fr)">
            <ControlColumn title={copy.serviceTitle} className="max-sm:order-first">
              <ChoiceControl<FaultId>
                label={copy.fault}
                value={faultId}
                options={(["healthy", "flaky", "slow", "down"] as const).map((id) => ({
                  value: id,
                  label: copy.serviceState[id],
                }))}
                onChange={setFaultId}
              />
            </ControlColumn>
            <ControlColumn title={copy.retryTitle} restarts>
              <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                <RangeControl
                  label={copy.maxAttempts}
                  param={CONFIG_NAMES.maxAttempts}
                  tip={copy.maxAttemptsTip}
                  value={params.config.maxAttempts}
                  min={1}
                  max={5}
                  onChange={(value) => restart({}, { maxAttempts: value })}
                />
                <RangeControl
                  label={copy.wait}
                  param={CONFIG_NAMES.waitDurationMs}
                  tip={copy.waitTip}
                  value={params.config.waitDurationMs}
                  min={0}
                  max={400}
                  step={50}
                  format={(value) => `${value}ms`}
                  onChange={(value) => restart({}, { waitDurationMs: value })}
                />
                <RangeControl
                  label={copy.timeout}
                  param={CONFIG_NAMES.timeoutMs}
                  tip={copy.timeoutTip}
                  value={params.config.timeoutMs}
                  min={0}
                  max={1500}
                  step={250}
                  format={(value) => (value === 0 ? `0 ${copy.off}` : formatMs(value))}
                  onChange={(value) => restart({}, { timeoutMs: value })}
                />
                <SwitchControl
                  label={copy.breaker}
                  spec={copy.breakerSpec}
                  tip={copy.breakerTip}
                  checked={params.breaker !== null}
                  onChange={(checked) => restart({ breaker: checked ? BREAKER : null })}
                />
              </div>
            </ControlColumn>
            <ControlColumn title={copy.callTitle} restarts>
              <ChoiceControl<MethodMode>
                label={copy.method}
                tip={copy.methodTip}
                value={methodMode}
                options={(["get", "post", "unsafe"] as const).map((mode) => ({
                  value: mode,
                  label: copy.methods[mode],
                }))}
                onChange={(mode) =>
                  restart({
                    postShare: mode === "get" ? 0 : 0.5,
                    retryPosts: mode === "unsafe",
                  })
                }
              />
            </ControlColumn>
          </ControlColumns>
        </div>
      </div>
    </section>
  );
}
