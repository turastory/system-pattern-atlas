import { useRef, useState } from "react";

import { COPY } from "@/entities/pattern/catalog/exponential-backoff/copy";
import {
  BackoffSimulation,
  CONFIG_NAMES,
  STEP_MS,
  THUMBNAIL_SCENARIO,
  type SimulationParams,
} from "@/entities/pattern/catalog/exponential-backoff/simulation";
import {
  attemptsPerSecond,
  clientRow,
  formatMs,
  isDown,
  lanePackets,
  longestWait,
  stepTones,
  waitingPerRetry,
  type Outage,
} from "@/entities/pattern/catalog/exponential-backoff/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Legend } from "@/shared/sim/charts";
import {
  Diagram,
  Label,
  Lane,
  loadWeight,
  Node,
  Packet,
  StepBadge,
  TxLane,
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
} from "@/shared/sim/panel";
import type { Tone } from "@/shared/sim/palette";
import { StepBars, TimeBand } from "@/shared/sim/steps";
import { Deadline, TimeAxis, TimeRow, type TimeScale } from "@/shared/sim/timeline";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";
import type { Jitter } from "@/snippets/exponential-backoff/backoff";

/** service-config.json with gRPC's jitter, the same run the card thumbnail replays. */
const DEFAULT_PARAMS: SimulationParams = THUMBNAIL_SCENARIO.params;
/** The run starts with the thumbnail's outage: down from 1 s for 1.2 s. */
const FIRST_OUTAGE_AT = 1000;
const DEFAULT_OUTAGE_MS = 1200;
const OUTAGE_CHOICES = [500, 1200, 3000] as const;
/** The client rows show the last 2.5 s and the next 0.5 s. */
const PAST_MS = 2500;
const AXIS_MS = 3000;
const JITTER_SPREAD = [0.8, 1.2] as const;

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

type Step = "attempt" | "reply" | "grow" | "retry";

interface ValueSpot {
  readonly at: Point;
  readonly size: number;
  readonly anchor: "start" | "middle" | "end";
}

/** Positions for one diagram size. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly nodes: { readonly clients: Box; readonly service: Box };
  readonly lanes: { readonly attempt: readonly Point[]; readonly reply: readonly Point[] };
  readonly badges: Record<Step, { at: Point; labelAt: "above" | "below" }>;
  readonly badgeR: number;
  readonly nodeFont: number;
  readonly glyphScale: number;
  readonly packetR: number;
  readonly caption: number;
  readonly wait: ValueSpot;
  readonly attempts: ValueSpot;
  readonly rowsTitle: Point;
  readonly scale: TimeScale;
  readonly rowY: (index: number) => number;
  readonly rowH: number;
  readonly chip: { x: number; w: number; font: number };
  readonly band: { y1: number; y2: number };
  readonly axisY: number;
  readonly ticks: readonly number[];
  readonly curve: Box;
  readonly curveFont: number;
}

const WIDE: Layout = {
  width: 1000,
  height: 332,
  nodes: {
    clients: { x: 100, y: 110, w: 150, h: 60 },
    service: { x: 880, y: 110, w: 150, h: 60 },
  },
  lanes: {
    attempt: [
      [178, 98],
      [802, 98],
    ],
    reply: [
      [802, 122],
      [178, 122],
    ],
  },
  badges: {
    retry: { at: [290, 98], labelAt: "above" },
    attempt: { at: [420, 98], labelAt: "above" },
    reply: { at: [600, 122], labelAt: "below" },
    grow: { at: [708, 244], labelAt: "above" },
  },
  badgeR: 11,
  nodeFont: 14,
  glyphScale: 1,
  packetR: 6,
  caption: 13,
  wait: { at: [100, 40], size: 30, anchor: "middle" },
  attempts: { at: [955, 40], size: 30, anchor: "end" },
  rowsTitle: [64, 172],
  scale: { x: 64, w: 560, maxMs: AXIS_MS },
  rowY: (index) => 192 + index * 15,
  rowH: 7,
  chip: { x: 26, w: 28, font: 9.5 },
  band: { y1: 182, y2: 302 },
  axisY: 306,
  ticks: [0, 500, 1000, 1500, 2000, 2500, 3000],
  curve: { x: 756, y: 196, w: 224, h: 88 },
  curveFont: 11,
};

const NARROW: Layout = {
  width: 400,
  height: 462,
  nodes: {
    clients: { x: 60, y: 106, w: 104, h: 56 },
    service: { x: 340, y: 106, w: 104, h: 56 },
  },
  lanes: {
    attempt: [
      [114, 96],
      [286, 96],
    ],
    reply: [
      [286, 116],
      [114, 116],
    ],
  },
  badges: {
    retry: { at: [150, 96], labelAt: "above" },
    attempt: { at: [222, 96], labelAt: "above" },
    reply: { at: [250, 116], labelAt: "below" },
    grow: { at: [200, 340], labelAt: "above" },
  },
  badgeR: 9,
  nodeFont: 12,
  glyphScale: 0.85,
  packetR: 4,
  caption: 11,
  wait: { at: [6, 42], size: 22, anchor: "start" },
  attempts: { at: [394, 42], size: 22, anchor: "end" },
  rowsTitle: [30, 168],
  scale: { x: 30, w: 330, maxMs: AXIS_MS },
  rowY: (index) => 186 + index * 14,
  rowH: 6,
  chip: { x: 4, w: 22, font: 8.5 },
  band: { y1: 178, y2: 292 },
  axisY: 296,
  ticks: [0, 1000, 2000, 2500, 3000],
  curve: { x: 40, y: 362, w: 330, h: 72 },
  curveFont: 10,
};

/** An outage with the attempts each run received during it. */
interface OutageRun extends Outage {
  attempts: number;
  fixedAttempts: number;
}

interface Run {
  readonly sim: BackoffSimulation;
  /** The same clients with a fixed wait of initialBackoff, for comparison; null at ×1. */
  readonly fixed: BackoffSimulation | null;
  readonly outages: OutageRun[];
}

function newRun(params: SimulationParams, outageMs: number): Run {
  const fixedParams = { ...params, policy: { ...params.policy, backoffMultiplier: 1 } };
  return {
    sim: new BackoffSimulation(params),
    fixed: params.policy.backoffMultiplier === 1 ? null : new BackoffSimulation(fixedParams),
    outages: [
      { from: FIRST_OUTAGE_AT, to: FIRST_OUTAGE_AT + outageMs, attempts: 0, fixedAttempts: 0 },
    ],
  };
}

/** Moves the run one model step, counting the attempts each run sent into the outage. */
function stepRun({ sim, fixed, outages }: Run): void {
  const outage = outages.find((item) => sim.now >= item.from && sim.now < item.to);
  const down = outage !== undefined;
  const before = sim.counters.attemptsWhileDown;
  const fixedBefore = fixed?.counters.attemptsWhileDown ?? 0;
  sim.advance(STEP_MS, down);
  fixed?.advance(STEP_MS, down);
  if (outage) {
    outage.attempts += sim.counters.attemptsWhileDown - before;
    outage.fixedAttempts += (fixed?.counters.attemptsWhileDown ?? 0) - fixedBefore;
  }
}

const MULTIPLIERS = [1, 1.5, 2, 3] as const;
const MAX_BACKOFFS = [300, 500, 1000, 5000] as const;

export function ExponentialBackoffDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState(DEFAULT_PARAMS);
  const [outageMs, setOutageMs] = useState(DEFAULT_OUTAGE_MS);
  // The model is mutable; `frame` re-renders after each change to it.
  const [run, setRun] = useState(() => newRun(DEFAULT_PARAMS, DEFAULT_OUTAGE_MS));
  const [, setFrame] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;
  const { sim, fixed, outages } = run;
  const { policy } = sim.params;
  const down = isDown(outages, sim.now);

  const status: StageStatus | null = down ? { text: copy.status.down, tone: "fail" } : null;

  // The model moves in whole 10 ms steps; frames are not whole steps, so carry the remainder.
  const carry = useRef(0);
  useStageClock(
    (ms) => {
      carry.current += ms;
      while (carry.current >= STEP_MS) {
        carry.current -= STEP_MS;
        stepRun(run);
      }
      setFrame((frame) => frame + 1);
    },
    sim.now,
    status,
  );

  /** The policy and the jitter shape every wait from the first, so changing one restarts. */
  const restart = (change: Partial<SimulationParams>, policyChange?: Partial<typeof policy>) => {
    const next = { ...params, ...change, policy: { ...params.policy, ...policyChange } };
    setParams(next);
    setRun(newRun(next, outageMs));
    carry.current = 0;
  };
  const startOutage = () => {
    outages.push({ from: sim.now, to: sim.now + outageMs, attempts: 0, fixedAttempts: 0 });
    setFrame((frame) => frame + 1);
  };

  const L = narrow ? NARROW : WIDE;
  const tones = stepTones(sim);
  const packets = lanePackets(sim);
  const rate = attemptsPerSecond(sim);

  const wait = longestWait(sim);
  const lastOutage = outages.filter((item) => item.from <= sim.now).at(-1) ?? null;
  const recovered = lastOutage !== null && sim.now >= lastOutage.to && sim.recoveredAt !== null;
  const recoveryWait = recovered ? Math.max(0, ...sim.recoveryWaitsMs) : 0;

  const windowStart = sim.now - PAST_MS;
  const curve = sim.curve;
  const waiting = waitingPerRetry(sim);
  const jittered = sim.params.jitter === "grpc";
  const curveTop = Math.max(...curve, 1) * (jittered ? JITTER_SPREAD[1] : 1) * 1.18;
  const attemptLaneTone: Tone = tones.retry !== "idle" ? "probe" : tones.attempt;

  const axisLabel = (ms: number) =>
    ms === PAST_MS ? copy.now : `${ms < PAST_MS ? "-" : "+"}${Math.abs(ms - PAST_MS) / 1000}s`;

  return (
    <section aria-label={copy.title} className="grid w-full gap-3 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[960px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Lanes */}
          <Lane
            points={L.lanes.attempt}
            tone={attemptLaneTone}
            weight={loadWeight(rate, 10, 1.6, 5)}
          />
          <Lane points={L.lanes.reply} tone={tones.reply} weight={loadWeight(rate, 10, 1.6, 5)} />

          {/* Nodes */}
          <Node
            {...L.nodes.clients}
            role="client"
            glyph="users"
            label={copy.clients(sim.clients.length)}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
          />
          <Node
            {...L.nodes.service}
            role="service"
            glyph="service"
            label={copy.service}
            tone={down ? "fail" : undefined}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
          />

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
          {(["attempt", "reply", "grow", "retry"] as const).map((step, index) => (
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

          {/* The two numbers: how long clients back off, what the service gets while down */}
          <ValueLabel
            x={L.wait.at[0]}
            y={L.wait.at[1]}
            size={L.wait.size}
            anchor={L.wait.anchor}
            captionSize={L.caption}
            caption={copy.longestWait}
            value={wait === null ? "-" : formatMs(wait)}
            tone={wait === null ? "idle" : "probe"}
            {...(recovered && recoveryWait > 0
              ? { sub: copy.afterRecovery(formatMs(recoveryWait)) }
              : {})}
          />
          <ValueLabel
            x={L.attempts.at[0]}
            y={L.attempts.at[1]}
            size={L.attempts.size}
            anchor={L.attempts.anchor}
            captionSize={L.caption}
            caption={copy.whileDown}
            value={lastOutage === null ? "-" : String(lastOutage.attempts)}
            tone={lastOutage === null ? "idle" : down ? "fail" : "on"}
            {...(lastOutage !== null && fixed !== null
              ? { sub: copy.fixedWouldBe(lastOutage.fixedAttempts), subTone: "block" as const }
              : {})}
          />

          {/* Each client's attempts on the wall clock, with the outages behind them */}
          <Label x={L.rowsTitle[0]} y={L.rowsTitle[1]} anchor="start" size={L.caption - 1}>
            {copy.rows}
          </Label>
          {outages.map((outage, index) => (
            <TimeBand
              key={index}
              scale={L.scale}
              from={outage.from - windowStart}
              to={Math.min(outage.to, sim.now) - windowStart}
              y1={L.band.y1}
              y2={L.band.y2}
            />
          ))}
          {sim.clients.map((client, index) => {
            const y = L.rowY(index);
            const row = clientRow(sim, client.id, windowStart);
            return (
              <g key={client.id}>
                <TxLane
                  x={L.chip.x}
                  y={y}
                  w={L.scale.x + L.scale.w - L.chip.x}
                  label={client.id + 1}
                  role="client"
                  {...(client.phase === "backoff" ? { tone: "probe" as const } : {})}
                  chipWidth={L.chip.w}
                  fontSize={L.chip.font}
                />
                <TimeRow
                  scale={L.scale}
                  y={y}
                  h={L.rowH}
                  spans={row.spans}
                  marks={row.marks.filter((mark) => mark.at <= AXIS_MS)}
                />
              </g>
            );
          })}
          <Deadline
            scale={L.scale}
            at={PAST_MS}
            y1={L.band.y1}
            y2={L.band.y2}
            label={copy.now}
            size={L.caption - 2}
          />
          <TimeAxis
            scale={L.scale}
            y={L.axisY}
            ticks={L.ticks}
            format={axisLabel}
            size={L.caption - 2}
          />

          {/* The policy's curve: the wait before each retry, and how many clients sit in it */}
          <StepBars
            {...L.curve}
            max={curveTop}
            fontSize={L.curveFont}
            spread={jittered ? JITTER_SPREAD : null}
            limit={{
              value: policy.maxBackoffMs,
              label: `${CONFIG_NAMES.maxBackoffMs} ${formatMs(policy.maxBackoffMs)}`,
            }}
            bars={curve.map((cap, index) => ({
              value: cap,
              tone: (waiting[index] ?? 0) > 0 ? "probe" : "on",
              top: formatMs(cap),
              under: copy.retryN(index + 1),
            }))}
          />
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Legend
            items={[
              { label: copy.legendFirst, tone: "on" },
              { label: copy.legendRetry, tone: "probe" },
              { label: copy.legendWait, tone: "probe", shape: "dashed" },
              { label: copy.legendFail, tone: "fail", shape: "line" },
              { label: copy.legendOutage, tone: "fail" },
            ]}
          />
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
            {copy.modelSpec}
            <InfoTip text={copy.modelTip} />
          </span>
        </div>

        <div className="mt-4 border-t border-slate-300/70 pt-4">
          <ControlColumns template="minmax(0, 24fr) minmax(0, 52fr) minmax(0, 24fr)">
            <ControlColumn title={copy.serviceTitle} className="max-sm:order-first">
              <ChoiceControl<number>
                label={copy.outageLength}
                value={outageMs}
                options={OUTAGE_CHOICES.map((ms) => ({ value: ms, label: formatMs(ms) }))}
                onChange={setOutageMs}
              />
              <div>
                <ActionButton tone="fail" disabled={down} onClick={startOutage}>
                  {copy.startOutage}
                </ActionButton>
              </div>
            </ControlColumn>
            <ControlColumn title={copy.policyTitle} restarts>
              <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                <RangeControl
                  label={copy.maxAttempts}
                  param={CONFIG_NAMES.maxAttempts}
                  tip={copy.maxAttemptsTip}
                  value={params.policy.maxAttempts}
                  min={2}
                  max={5}
                  onChange={(value) => restart({}, { maxAttempts: value })}
                />
                <RangeControl
                  label={copy.initialBackoff}
                  param={CONFIG_NAMES.initialBackoffMs}
                  tip={copy.initialBackoffTip}
                  value={params.policy.initialBackoffMs}
                  min={50}
                  max={300}
                  step={50}
                  format={formatMs}
                  onChange={(value) => restart({}, { initialBackoffMs: value })}
                />
                <ChoiceControl<number>
                  label={copy.multiplier}
                  param={CONFIG_NAMES.backoffMultiplier}
                  tip={copy.multiplierTip}
                  value={params.policy.backoffMultiplier}
                  options={MULTIPLIERS.map((value) => ({ value, label: `×${value}` }))}
                  onChange={(value) => restart({}, { backoffMultiplier: value })}
                />
                <ChoiceControl<number>
                  label={copy.maxBackoff}
                  param={CONFIG_NAMES.maxBackoffMs}
                  tip={copy.maxBackoffTip}
                  value={params.policy.maxBackoffMs}
                  options={MAX_BACKOFFS.map((value) => ({ value, label: formatMs(value) }))}
                  onChange={(value) => restart({}, { maxBackoffMs: value })}
                />
              </div>
            </ControlColumn>
            <ControlColumn title={copy.viewTitle} restarts>
              <ChoiceControl<Jitter>
                label={copy.jitter}
                tip={copy.jitterTip}
                value={params.jitter}
                options={(["grpc", "none"] as const).map((value) => ({
                  value,
                  label: copy.jitterOptions[value],
                }))}
                onChange={(value) => restart({ jitter: value })}
              />
            </ControlColumn>
          </ControlColumns>
        </div>
      </div>
    </section>
  );
}
