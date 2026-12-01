import { useRef, useState } from "react";

import { COPY } from "@/entities/pattern/catalog/circuit-breaker/copy";
import {
  CircuitBreakerSimulation,
  type SimulationParams,
} from "@/entities/pattern/catalog/circuit-breaker/simulation";
import {
  bandCell,
  barSegments,
  hopPackets,
  hopTones,
  recentTransition,
  STATE_TONE,
  SWITCH_STATE,
  type Hop,
} from "@/entities/pattern/catalog/circuit-breaker/stage";
import type { CircuitBreakerConfig } from "@/snippets/circuit-breaker/circuitBreaker";
import { useLocale } from "@/shared/i18n/locale";
import {
  BandRow,
  BarStrip,
  Legend,
  StateDiagram,
  StripAxis,
  type EdgeSpec,
} from "@/shared/sim/charts";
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
import { curve, quad, type Point } from "@/shared/sim/geometry";
import { ActionButton, ControlColumn, ControlColumns, RangeControl } from "@/shared/sim/panel";
import type { Tone } from "@/shared/sim/palette";
import { useStageClock } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

const CALLS_PER_SECOND = 5;
const DEFAULT_CONFIG: CircuitBreakerConfig = {
  failureRateThreshold: 50,
  slidingWindowSize: 10,
  minimumNumberOfCalls: 10,
  waitDurationInOpenStateMs: 5000,
  permittedNumberOfCallsInHalfOpenState: 3,
};

function createSimulation(config: CircuitBreakerConfig) {
  const params: SimulationParams = { config, callsPerSecond: CALLS_PER_SECOND };
  return new CircuitBreakerSimulation(params);
}

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Positions for one diagram size. `[x, y]` pairs are centres. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly client: Box;
  readonly breaker: Box;
  readonly service: Box;
  readonly lanes: Record<Hop, readonly Point[]>;
  readonly badges: Record<Hop, Point>;
  readonly badgeR: number;
  readonly packetR: number;
  readonly nodeFont: number;
  readonly glyphScale: number;
  readonly caption: number;
  readonly state: { at: Point; size: number };
  readonly rate: { at: Point; size: number; meter: Box };
  readonly window: Box & { labelY: number };
  readonly clientRate: Point;
  readonly serviceStatus: Point;
  readonly reached: { at: Point; size: number };
  readonly rejected: { at: Point; size: number };
}

const WIDE: Layout = {
  width: 1000,
  height: 404,
  client: { x: 130, y: 182, w: 150, h: 96 },
  breaker: { x: 500, y: 182, w: 184, h: 112 },
  service: { x: 870, y: 182, w: 150, h: 96 },
  lanes: {
    request: [
      [205, 182],
      [406, 182],
    ],
    call: [
      [592, 162],
      [793, 162],
    ],
    response: [
      [795, 202],
      [594, 202],
    ],
    reject: curve([470, 238], [470, 346], [130, 346], [130, 234]),
  },
  badges: { request: [305, 182], call: [692, 162], response: [692, 202], reject: [300, 318] },
  badgeR: 13,
  packetR: 7,
  nodeFont: 15,
  glyphScale: 1.25,
  caption: 13,
  state: { at: [500, 72], size: 36 },
  rate: { at: [700, 64], size: 44, meter: { x: 640, y: 96, w: 120, h: 3 } },
  window: { x: 606, y: 246, w: 182, h: 14, labelY: 274 },
  clientRate: [130, 120],
  serviceStatus: [870, 248],
  reached: { at: [870, 310], size: 26 },
  rejected: { at: [300, 384], size: 30 },
};

const NARROW: Layout = {
  width: 400,
  height: 410,
  client: { x: 52, y: 170, w: 84, h: 72 },
  breaker: { x: 200, y: 170, w: 112, h: 90 },
  service: { x: 348, y: 170, w: 84, h: 72 },
  lanes: {
    request: [
      [95, 170],
      [143, 170],
    ],
    call: [
      [257, 158],
      [305, 158],
    ],
    response: [
      [305, 182],
      [257, 182],
    ],
    reject: curve([182, 216], [182, 302], [52, 302], [52, 208]),
  },
  badges: { request: [119, 170], call: [281, 158], response: [281, 182], reject: [117, 280] },
  badgeR: 10,
  packetR: 5,
  nodeFont: 13,
  glyphScale: 0.95,
  caption: 12,
  state: { at: [200, 70], size: 28 },
  rate: { at: [300, 302], size: 30, meter: { x: 262, y: 326, w: 76, h: 3 } },
  window: { x: 252, y: 222, w: 96, h: 10, labelY: 244 },
  clientRate: [52, 122],
  serviceStatus: [348, 122],
  reached: { at: [336, 386], size: 20 },
  rejected: { at: [117, 362], size: 28 },
};

/** The compact state diagram's positions (292 x 128). */
const STATE_EDGES = (labels: (typeof COPY)["ko" | "en"]["edges"]): EdgeSpec[] => [
  {
    from: "CLOSED",
    to: "OPEN",
    label: labels.open,
    path: [
      [96, 22],
      [124, 22],
      [152, 22],
      [180, 22],
    ],
    labelAt: [138, 10],
  },
  {
    from: "OPEN",
    to: "HALF_OPEN",
    label: labels.wait,
    path: quad([236, 38], [232, 92], [196, 100]),
    labelAt: [240, 62],
    anchor: "start",
  },
  {
    from: "HALF_OPEN",
    to: "OPEN",
    label: labels.reopen,
    path: quad([168, 90], [196, 66], [212, 40]),
    labelAt: [184, 56],
    anchor: "end",
  },
  {
    from: "HALF_OPEN",
    to: "CLOSED",
    label: labels.close,
    path: quad([86, 100], [50, 92], [46, 40]),
    labelAt: [6, 116],
    anchor: "start",
  },
];

export function CircuitBreakerDemo() {
  const copy = COPY[useLocale()];
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [failurePercent, setFailurePercent] = useState(0);
  // The simulation object is mutable and advanced in place; `frame` re-renders after each step.
  const [sim, setSim] = useState(() => createSimulation(DEFAULT_CONFIG));
  const [, setFrame] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  useStageClock((ms) => {
    sim.advance(ms, failurePercent / 100);
    setFrame((frame) => frame + 1);
  }, sim.now);

  const updateConfig = (change: Partial<CircuitBreakerConfig>) => {
    const next = { ...config, ...change };
    // The window and the minimum move together on this stage.
    next.minimumNumberOfCalls = next.slidingWindowSize;
    setConfig(next);
    setSim(createSimulation(next));
  };

  const L = narrow ? NARROW : WIDE;
  const state = sim.breaker.getState();
  const stateTone = STATE_TONE[state];
  const packets = hopPackets(sim.calls, sim.now);
  const tones = hopTones(packets);

  // The wait left while OPEN, or the trial calls used while HALF_OPEN.
  const openedAt = sim.openedAt() ?? 0;
  const waitLeft = Math.max(0, config.waitDurationInOpenStateMs - (sim.now - openedAt));
  const stateSub =
    state === "OPEN"
      ? copy.waitLeft((waitLeft / 1000).toFixed(1))
      : state === "HALF_OPEN"
        ? copy.trials(sim.trialsSent(), config.permittedNumberOfCallsInHalfOpenState)
        : undefined;

  // OPEN shows the rate that opened it; before the window fills, the count so far.
  const outcomes = sim.breaker.getOutcomes();
  const windowSize =
    state === "HALF_OPEN" ? config.permittedNumberOfCallsInHalfOpenState : config.slidingWindowSize;
  const liveRate = sim.breaker.getFailureRate();
  const rate = state === "OPEN" ? sim.tripRate : liveRate;
  const needed = Math.min(config.minimumNumberOfCalls, windowSize);
  const rateOver = rate >= config.failureRateThreshold;
  const rateCaption =
    state === "OPEN" ? copy.tripRate : rate === -1 ? copy.collecting : copy.failureRate;

  const totals = sim.buckets.reduce(
    (sum, bucket) => ({
      reached: sum.reached + bucket.reached,
      rejected: sum.rejected + bucket.rejected,
    }),
    { reached: 0, rejected: 0 },
  );
  const rejectingNow = sim.calls.some(
    (call) => call.outcome === "rejected" && sim.now - call.at < 1500,
  );
  const serviceTone: Tone | undefined = failurePercent >= 50 ? "fail" : undefined;
  const buckets = sim.recentBuckets();
  const fired = recentTransition(sim);

  return (
    <section aria-label={copy.title} className="grid w-full gap-5 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[1100px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Lanes, then nodes and packets, then step badges on top */}
          {(["request", "call", "response", "reject"] as const).map((hop) => (
            <Lane key={hop} points={L.lanes[hop]} tone={tones[hop]} dashed={hop === "reject"} />
          ))}
          {/* Nodes */}
          <Node
            {...L.client}
            role="client"
            glyph="client"
            label={copy.client}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
          />
          <Node
            {...L.breaker}
            role="gate"
            glyph="breaker"
            switchState={SWITCH_STATE[state]}
            label={copy.breaker}
            tone={stateTone}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale * 1.25}
            countdown={state === "OPEN" ? waitLeft / config.waitDurationInOpenStateMs : undefined}
          />
          <Node
            {...L.service}
            role="service"
            glyph="service"
            label={copy.service}
            tone={serviceTone}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
          />

          {/* Packets */}
          {packets.map((packet) => (
            <Packet
              key={`${packet.id}-${packet.hop}`}
              points={L.lanes[packet.hop]}
              t={packet.t}
              tone={packet.tone}
              mark={packet.mark}
              r={L.packetR}
            />
          ))}

          {(["request", "call", "response", "reject"] as const).map((hop, index) => (
            <StepBadge
              key={hop}
              x={L.badges[hop][0]}
              y={L.badges[hop][1]}
              n={index + 1}
              r={L.badgeR}
              tone={tones[hop]}
              label={copy.steps[hop]}
              labelAt={hop === "response" || hop === "reject" ? "below" : "above"}
            />
          ))}

          {/* Values next to what they measure */}
          <ValueLabel
            x={L.state.at[0]}
            y={L.state.at[1]}
            size={L.state.size}
            captionSize={L.caption}
            caption={copy.state}
            value={state}
            tone={stateTone}
            sub={stateSub}
            subTone={stateTone}
          />
          <ValueLabel
            x={L.rate.at[0]}
            y={L.rate.at[1]}
            size={L.rate.size}
            captionSize={L.caption}
            caption={rateCaption}
            value={rate === -1 ? `${outcomes.length}/${needed}` : `${Math.round(rate)}%`}
            tone={rate === -1 ? "idle" : rateOver ? "fail" : "on"}
          />
          <Meter
            {...L.rate.meter}
            value={rate === -1 ? 0 : rate / 100}
            threshold={config.failureRateThreshold / 100}
            thresholdLabel={copy.thresholdMark(config.failureRateThreshold)}
            tone={rateOver ? "fail" : "on"}
            labelSize={L.caption - 2}
          />
          <Cells
            {...L.window}
            slots={windowSize}
            dashed={state === "OPEN"}
            tones={outcomes.map((failed) =>
              failed ? "fail" : state === "HALF_OPEN" ? "probe" : "on",
            )}
          />
          <Label x={L.window.x} y={L.window.labelY} anchor="start" size={L.caption - 1}>
            {state === "OPEN"
              ? copy.notRecording
              : state === "HALF_OPEN"
                ? copy.trialResults(outcomes.length, windowSize)
                : copy.recent(windowSize)}
          </Label>
          <Label x={L.clientRate[0]} y={L.clientRate[1]} size={L.caption + 1} weight={500} mono>
            {CALLS_PER_SECOND}/s
          </Label>
          <Label
            x={L.serviceStatus[0]}
            y={L.serviceStatus[1]}
            size={L.caption + 1}
            weight={600}
            tone={failurePercent === 0 ? "idle" : "fail"}
            mono
          >
            {failurePercent === 0 ? copy.healthy : copy.failing(failurePercent)}
          </Label>
          <ValueLabel
            x={L.reached.at[0]}
            y={L.reached.at[1]}
            size={L.reached.size}
            captionSize={L.caption}
            caption={copy.reached}
            value={totals.reached}
          />
          <Label x={L.rejected.at[0] - 10} y={L.rejected.at[1]} anchor="end" size={L.caption}>
            {copy.rejected}
          </Label>
          <ValueLabel
            x={L.rejected.at[0]}
            y={L.rejected.at[1]}
            size={L.rejected.size}
            anchor="start"
            value={totals.rejected}
            tone={rejectingNow ? "block" : totals.rejected > 0 ? "on" : "idle"}
          />
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <ControlColumns template="minmax(0, 26fr) minmax(0, 48fr) minmax(0, 26fr)">
          <ControlColumn title={copy.stateTitle} className="max-sm:order-3">
            <div className="max-w-[280px]">
              <StateDiagram
                width={292}
                height={128}
                title={copy.stateTitle}
                current={state}
                fired={fired}
                states={[
                  { id: "CLOSED", label: "CLOSED", x: 50, y: 22, tone: "on" },
                  { id: "OPEN", label: "OPEN", x: 230, y: 22, tone: "block" },
                  { id: "HALF_OPEN", label: "HALF_OPEN", x: 140, y: 104, tone: "probe" },
                ]}
                edges={STATE_EDGES(copy.edges)}
              />
            </div>
          </ControlColumn>
          <ControlColumn title={copy.breakerTitle} restarts>
            <div className="grid gap-x-7 gap-y-3 sm:grid-cols-2">
              <RangeControl
                label={copy.threshold}
                param="failureRateThreshold"
                value={config.failureRateThreshold}
                min={10}
                max={90}
                step={10}
                format={(value) => `${value}%`}
                onChange={(value) => updateConfig({ failureRateThreshold: value })}
              />
              <RangeControl
                label={copy.wait}
                param="waitDurationInOpenState"
                value={config.waitDurationInOpenStateMs}
                min={1000}
                max={15000}
                step={1000}
                format={(value) => `${value / 1000}s`}
                onChange={(value) => updateConfig({ waitDurationInOpenStateMs: value })}
              />
              <RangeControl
                label={copy.windowSize}
                param="slidingWindowSize"
                tip={copy.windowTip}
                value={config.slidingWindowSize}
                min={4}
                max={30}
                onChange={(value) => updateConfig({ slidingWindowSize: value })}
              />
              <RangeControl
                label={copy.trialCalls}
                param="permittedNumberOfCallsInHalfOpenState"
                value={config.permittedNumberOfCallsInHalfOpenState}
                min={1}
                max={10}
                onChange={(value) => updateConfig({ permittedNumberOfCallsInHalfOpenState: value })}
              />
            </div>
          </ControlColumn>
          <ControlColumn title={copy.serviceTitle} className="max-sm:order-first">
            <RangeControl
              label={copy.serviceFailureRate}
              value={failurePercent}
              min={0}
              max={100}
              step={10}
              format={(value) => `${value}%`}
              onChange={setFailurePercent}
            />
            <div className="flex gap-1.5">
              <ActionButton tone="fail" onClick={() => setFailurePercent(100)}>
                {copy.startOutage}
              </ActionButton>
              <ActionButton onClick={() => setFailurePercent(0)}>{copy.recover}</ActionButton>
            </div>
          </ControlColumn>
        </ControlColumns>

        <div className="mt-6 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3.5 gap-y-1.5 border-t border-slate-300/70 pt-3">
          <StripAxis top={`${CALLS_PER_SECOND}/s`} height={44} />
          <div className="grid gap-1">
            <BarStrip
              title={copy.chartTitle}
              max={CALLS_PER_SECOND}
              columns={buckets.map((bucket) => (bucket ? { segments: barSegments(bucket) } : null))}
            />
            <BandRow cells={buckets.map(bandCell)} />
          </div>
          <span />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Legend
              items={[
                { label: copy.legendOk, tone: "on" },
                { label: copy.legendFailed, tone: "fail" },
                { label: copy.legendRejected, tone: "block" },
                { label: "OPEN", tone: "block", shape: "line" },
                { label: "HALF_OPEN", tone: "probe", shape: "line" },
              ]}
            />
            <span className="font-mono text-[11px] text-slate-400">{copy.chartSpan}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
