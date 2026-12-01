import { useMemo, useRef, useState } from "react";
import { Link } from "react-router";

import { findPatternBySlug } from "@/entities/pattern/catalog";
import { COPY } from "@/entities/pattern/catalog/duplicate-processing/copy";
import {
  CONFIG_NAMES,
  CONSUMERS,
  DEFAULT_PARAMS,
  HORIZON_MS,
  ORDERS,
  runScenario,
  stateAt,
  type ConsumerId,
  type SimulationParams,
} from "@/entities/pattern/catalog/duplicate-processing/simulation";
import {
  chargesOf,
  endOf,
  flightsAt,
  mostCharged,
  orderTone,
  rowMarks,
  stepCounts,
  stepsOf,
  STEP_TONE,
  takeoverLeft,
  wireTone,
  type Charge,
  type StepId,
} from "@/entities/pattern/catalog/duplicate-processing/stage";
import { VERIFIED } from "@/entities/pattern/catalog/duplicate-processing/verifiedRuns";
import { patternPath } from "@/entities/pattern/model/pattern";
import { useLocale } from "@/shared/i18n/locale";
import { Legend } from "@/shared/sim/charts";
import {
  Diagram,
  Glyph,
  Label,
  Lane,
  Node,
  Packet,
  StepBadge,
  ValueLabel,
} from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LogStrip, type LogCell } from "@/shared/sim/logstrip";
import {
  ChoiceControl,
  ControlColumn,
  ControlColumns,
  InfoTip,
  RangeControl,
  SwitchControl,
} from "@/shared/sim/panel";
import {
  FAINT,
  MUTED,
  GRID,
  INK,
  PAPER,
  STATE,
  toneColor,
  toneInk,
  WIRE,
  type Tone,
} from "@/shared/sim/palette";
import { timeX, TimeAxis, type TimeScale } from "@/shared/sim/timeline";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** Time the stage keeps showing the end of a run before the clock stops. */
const END_PAUSE_MS = 800;
/** A ChoiceControl header whose config name may shrink instead of leaving its column. */
const CHOICE_FIT = "[&_span[id]]:min-w-0";
const RELATED = ["idempotency-key", "idempotent-consumer", "delivery-semantics"] as const;
const RECORD_OPTIONS = [1, 2, 3, 6] as const;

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
  readonly short: boolean;
  /** Step row: first baseline centre, line step, right edge to wrap at. */
  readonly steps: {
    readonly x: number;
    readonly y: number;
    readonly line: number;
    readonly right: number;
  };
  readonly badgeR: number;
  readonly text: number;
  readonly small: number;
  readonly kafka: Box;
  readonly payment: Box;
  readonly consumers: Record<ConsumerId, Box>;
  readonly consumerGlyph: boolean;
  readonly nodeFont: number;
  readonly glyphScale: number;
  readonly group: Box & { readonly title: Point; readonly budget: Point };
  readonly poll: Record<ConsumerId, readonly Point[]>;
  readonly charge: Record<ConsumerId, readonly Point[]>;
  readonly packetR: number;
  readonly partition: Box;
  readonly value: { readonly at: Point; readonly size: number; readonly anchor: "start" | "end" };
  readonly observed: { readonly at: Point; readonly anchor: "start" | "middle" | "end" };
  readonly scale: TimeScale;
  readonly rows: Record<ConsumerId, number>;
  readonly rowH: number;
  readonly rowLabelX: number;
  readonly axisY: number;
}

const WIDE: Layout = {
  width: 1000,
  height: 368,
  short: false,
  steps: { x: 24, y: 20, line: 26, right: 990 },
  badgeR: 11,
  text: 13,
  small: 11,
  kafka: { x: 120, y: 124, w: 130, h: 64 },
  payment: { x: 740, y: 124, w: 140, h: 64 },
  consumers: {
    c1: { x: 440, y: 92, w: 150, h: 56 },
    c2: { x: 440, y: 172, w: 150, h: 56 },
  },
  consumerGlyph: true,
  nodeFont: 14,
  glyphScale: 0.95,
  group: { x: 330, y: 38, w: 220, h: 200, title: [342, 49], budget: [440, 226] },
  poll: {
    c1: [
      [185, 112],
      [260, 92],
      [365, 92],
    ],
    c2: [
      [185, 136],
      [260, 172],
      [365, 172],
    ],
  },
  charge: {
    c1: [
      [515, 92],
      [600, 92],
      [670, 112],
    ],
    c2: [
      [515, 172],
      [600, 172],
      [670, 136],
    ],
  },
  packetR: 6,
  partition: { x: 40, y: 196, w: 170, h: 24 },
  value: { at: [836, 126], size: 46, anchor: "start" },
  observed: { at: [740, 180], anchor: "middle" },
  scale: { x: 64, w: 920, maxMs: HORIZON_MS },
  rows: { c1: 276, c2: 318 },
  rowH: 22,
  rowLabelX: 50,
  axisY: 342,
};

const NARROW: Layout = {
  width: 400,
  height: 352,
  short: true,
  steps: { x: 12, y: 14, line: 22, right: 394 },
  badgeR: 8.5,
  text: 10.5,
  small: 9,
  kafka: { x: 54, y: 132, w: 88, h: 48 },
  payment: { x: 346, y: 132, w: 80, h: 48 },
  consumers: {
    c1: { x: 214, y: 100, w: 84, h: 40 },
    c2: { x: 214, y: 166, w: 84, h: 40 },
  },
  consumerGlyph: false,
  nodeFont: 11,
  glyphScale: 0.56,
  group: { x: 162, y: 52, w: 104, h: 170, title: [168, 61], budget: [214, 208] },
  poll: {
    c1: [
      [98, 122],
      [124, 100],
      [172, 100],
    ],
    c2: [
      [98, 142],
      [124, 166],
      [172, 166],
    ],
  },
  charge: {
    c1: [
      [256, 100],
      [280, 100],
      [306, 122],
    ],
    c2: [
      [256, 166],
      [280, 166],
      [306, 142],
    ],
  },
  packetR: 4,
  partition: { x: 28, y: 192, w: 104, h: 18 },
  value: { at: [392, 194], size: 28, anchor: "end" },
  observed: { at: [12, 340], anchor: "start" },
  scale: { x: 26, w: 364, maxMs: HORIZON_MS },
  rows: { c1: 258, c2: 290 },
  rowH: 16,
  rowLabelX: 18,
  axisY: 310,
};

/** Rough width of a label, for laying the step row out without measuring the DOM. */
function textWidth(text: string, size: number): number {
  let em = 0;
  for (const char of text) {
    if (/[ㄱ-힝]/.test(char)) em += 0.98;
    else if (/[A-Z]/.test(char)) em += 0.66;
    else if (/[a-z0-9]/.test(char)) em += 0.56;
    else if (char === " ") em += 0.3;
    else em += 0.42;
  }
  return em * size;
}

const sameRun = (params: SimulationParams, config: (typeof VERIFIED.scenarios)[number]["config"]) =>
  params.maxPollRecords === config.maxPollRecords &&
  params.maxPollIntervalMs === config.maxPollIntervalMs &&
  params.chargeMs === config.chargeMs &&
  !params.crash &&
  !params.idempotencyKey;

export function DuplicateProcessingDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState<SimulationParams>(DEFAULT_PARAMS);
  const [now, setNow] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;
  const controlsRef = useRef<HTMLDivElement>(null);
  const isWideControls = useStageWidth(controlsRef) >= 900;

  const trace = useMemo(() => runScenario(params), [params]);
  const charges = useMemo(() => chargesOf(trace), [trace]);
  const steps = useMemo(() => stepsOf(trace), [trace]);
  const endAt = endOf(trace);
  const { state } = stateAt(trace, now);
  const finished = now >= endAt;

  const roles = state.consumers.map((consumer) => consumer.role);
  const duplicates = state.counters.duplicateCharges;
  const status: StageStatus | null = finished
    ? duplicates > 0
      ? { text: copy.status.duplicated(duplicates), tone: "fail" }
      : trace.drained
        ? { text: copy.status.once, tone: "ok" }
        : { text: copy.status.stuck, tone: "block" }
    : roles.includes("crashed") && takeoverLeft(trace, now) !== null
      ? { text: copy.status.crashed, tone: "fail" }
      : roles.includes("left")
        ? { text: copy.status.left, tone: "block" }
        : null;

  // The model is a fixed schedule queried at any time, so the clock moves continuously.
  useStageClock(
    (ms) => setNow((current) => Math.min(current + ms, endAt + END_PAUSE_MS)),
    now,
    status,
  );

  const restart = (change: Partial<SimulationParams>) => {
    setParams((current) => ({ ...current, ...change }));
    setNow(0);
  };

  const L = narrow ? NARROW : WIDE;
  const flights = flightsAt(trace, charges, now);
  const counts = stepCounts(trace, now);
  const most = mostCharged(state);
  const takeover = takeoverLeft(trace, now);
  const budgetMs = params.maxPollRecords * params.chargeMs;

  const stepText = (step: StepId, n: number): string =>
    step === "poll" ? copy.steps.poll(params.maxPollRecords) : copy.steps[step](n);
  const finalCounts = stepCounts(trace, endAt);
  // Lay the step row out by the widest text each step reaches, so it doesn't shift as counts grow.
  const stepSpots: { step: StepId; at: Point }[] = [];
  {
    let x = L.steps.x;
    let y = L.steps.y;
    for (const step of steps) {
      const width = L.badgeR * 2 + 6 + textWidth(stepText(step, finalCounts[step]), L.text);
      if (x + width > L.steps.right && stepSpots.length > 0) {
        x = L.steps.x;
        y += L.steps.line;
      }
      stepSpots.push({ step, at: [x + L.badgeR, y] });
      x += width + (L.short ? 14 : 26);
    }
  }
  const stepTone = (step: StepId): Tone => {
    if (counts[step] === 0) return "idle";
    if (step === "charge")
      return duplicates > 0 ? "fail" : state.counters.replayed > 0 ? "block" : "on";
    return STEP_TONE[step];
  };

  const partitionCells: LogCell[] = ORDERS.map((order, index) => {
    const times = state.timesCharged[index] ?? 0;
    return {
      tone: orderTone(times),
      text: L.short ? order.slice(2) : order,
      title: copy.timesTip(order, times),
    };
  });
  const partitionLabels = state.timesCharged.map((times) => `×${times}`);

  const observed: string | null = params.crash
    ? copy.observedCrash(copy.millis(VERIFIED.scenarios[2].crashToTakeoverMs ?? 0))
    : sameRun(params, VERIFIED.scenarios[0].config)
      ? copy.observedOverrun
      : sameRun(params, VERIFIED.scenarios[1].config)
        ? copy.observedFits
        : null;
  // In the wide layout the measured handover sits right of the crashed member's span, where its
  // row stays empty; without room there it goes under the provider like the other notes.
  const crashNoteText = `${copy.observedOn}: ${copy.millis(VERIFIED.scenarios[2].crashToTakeoverMs ?? 0)}ms`;
  const crashAt = trace.events.find((event) => event.kind === "crash")?.at;
  const takeoverEvent =
    crashAt === undefined
      ? undefined
      : trace.events.find((event) => event.kind === "assigned" && event.at > crashAt);
  const crashNoteFits =
    params.crash &&
    !L.short &&
    takeoverEvent !== undefined &&
    timeX(L.scale, takeoverEvent.at) + 8 + textWidth(crashNoteText, L.small) <=
      L.scale.x + L.scale.w;

  return (
    <section aria-label={copy.title} className="grid w-full gap-3 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[960px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* The consumer group */}
          <rect
            x={L.group.x}
            y={L.group.y}
            width={L.group.w}
            height={L.group.h}
            rx={8}
            fill="none"
            stroke={WIRE}
            strokeDasharray="4 3"
          />
          <Label
            x={L.group.title[0]}
            y={L.group.title[1]}
            anchor="start"
            size={L.small}
            weight={600}
            mono
          >
            group.id=billing
          </Label>
          <Label
            x={L.group.budget[0]}
            y={L.group.budget[1]}
            size={L.small}
            weight={600}
            tone={trace.budgetFits ? "on" : "block"}
            mono
          >
            <tspan style={{ whiteSpace: "pre" }}>
              {(L.short ? copy.budgetShort : copy.budget)(
                params.maxPollRecords,
                params.chargeMs,
                budgetMs,
                params.maxPollIntervalMs,
                trace.budgetFits,
              )}
            </tspan>
          </Label>

          {/* Wires: polls and commits between Kafka and each consumer, calls to the provider */}
          {CONSUMERS.map((consumer) => (
            <g key={consumer}>
              <Lane
                points={L.poll[consumer]}
                tone={wireTone(flights, consumer, "poll")}
                weight={1.6}
              />
              <Lane
                points={L.charge[consumer]}
                tone={wireTone(flights, consumer, "charge")}
                weight={1.6}
              />
            </g>
          ))}

          {/* Kafka, its partition and the committed offset */}
          <Node
            {...L.kafka}
            role="queue"
            glyph="queue"
            label={copy.kafka}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
          />
          <LogStrip
            {...L.partition}
            slots={ORDERS.length}
            cells={partitionCells}
            labels={partitionLabels}
            markers={[
              {
                at: state.committedOffset,
                side: "above",
                tone: "on",
                label: (L.short ? copy.committedShort : copy.committed)(state.committedOffset),
                title: copy.committedTip,
              },
            ]}
            gap={2}
            textSize={L.small}
            labelSize={L.small}
            markerSize={L.short ? 6 : 8}
          />

          {/* Consumers: their role, and the time left before max.poll.interval.ms */}
          {state.consumers.map((view) => {
            const box = L.consumers[view.id];
            const crashed = view.role === "crashed";
            const left = view.role === "left";
            const ring =
              crashed && takeover !== null
                ? takeover
                : view.role === "owner" &&
                    view.pollDeadline !== undefined &&
                    view.lastPollAt !== undefined
                  ? Math.max(0, (view.pollDeadline - now) / params.maxPollIntervalMs)
                  : undefined;
            const tone: Tone | undefined = crashed ? "fail" : left ? "block" : undefined;
            const textX = L.consumerGlyph ? box.x + 14 : box.x;
            return (
              <Node
                key={view.id}
                {...box}
                role="worker"
                radius={L.short ? 8 : 12}
                {...(tone ? { tone } : {})}
                {...(ring !== undefined ? { countdown: ring } : {})}
              >
                {L.consumerGlyph ? (
                  <Glyph
                    kind="worker"
                    x={box.x - box.w / 2 + 26}
                    y={box.y}
                    scale={L.glyphScale}
                    tone={tone ?? "on"}
                  />
                ) : null}
                <Label
                  x={textX}
                  y={box.y - L.nodeFont * 0.55}
                  size={L.nodeFont}
                  weight={650}
                  tone="on"
                  mono
                >
                  {view.id}
                </Label>
                <Label
                  x={textX}
                  y={box.y + L.nodeFont * 0.75}
                  size={L.small}
                  weight={600}
                  tone={tone ?? (view.role === "owner" ? "on" : "idle")}
                >
                  {copy.roles[view.role]}
                </Label>
              </Node>
            );
          })}

          {/* The payment provider */}
          <Node
            {...L.payment}
            role="service"
            glyph="service"
            label={copy.payment}
            fontSize={L.nodeFont}
            glyphScale={L.glyphScale}
            {...(duplicates > 0 ? { tone: "fail" as const } : {})}
          />

          {/* Polls, commits and calls in flight */}
          {flights.map((flight) => {
            const lane =
              flight.hop === "poll" ? L.poll[flight.consumer] : L.charge[flight.consumer];
            return (
              <Packet
                key={flight.id}
                points={lane}
                t={flight.reverse ? 1 - flight.t : flight.t}
                tone={flight.tone}
                r={L.packetR}
                {...(flight.failed ? { mark: "x" as const } : {})}
              />
            );
          })}

          {/* Step badges with their text */}
          {stepSpots.map(({ step, at }, index) => {
            const tone = stepTone(step);
            return (
              <g key={step}>
                <StepBadge x={at[0]} y={at[1]} n={index + 1} tone={tone} r={L.badgeR} />
                <Label
                  x={at[0] + L.badgeR + 6}
                  y={at[1]}
                  anchor="start"
                  size={L.text}
                  weight={tone === "idle" ? 400 : 600}
                  tone={tone}
                  mono={step === "commit" || step === "commitFailed" || step === "poll"}
                >
                  {stepText(step, counts[step])}
                </Label>
              </g>
            );
          })}

          {/* The provider: how often the most charged order moved money */}
          <Label
            x={L.value.at[0]}
            y={L.value.at[1] - L.value.size * 0.77 - L.text * 0.7}
            anchor={L.value.anchor}
            size={L.text}
          >
            {copy.most(most.order)}
          </Label>
          <ValueLabel
            x={L.value.at[0]}
            y={L.value.at[1]}
            anchor={L.value.anchor}
            size={L.value.size}
            value={`×${most.times}`}
            tone={most.times > 1 ? "fail" : most.times === 1 ? "on" : "idle"}
          />
          <Label
            x={L.value.at[0]}
            y={L.value.at[1] + L.value.size * 0.62 + L.text * 0.9}
            anchor={L.value.anchor}
            size={L.small}
            weight={600}
            tone={duplicates > 0 ? "fail" : state.counters.replayed > 0 ? "block" : "idle"}
            mono
          >
            {params.idempotencyKey
              ? copy.replayed(state.counters.replayed)
              : copy.duplicates(duplicates)}
          </Label>
          {observed && !crashNoteFits ? (
            <g>
              <title>{params.crash ? copy.observedCrashTip : copy.observedTip}</title>
              <Label
                x={L.observed.at[0]}
                y={L.observed.at[1]}
                anchor={L.observed.anchor}
                size={L.small}
              >
                {L.short ? `${copy.observedOn}: ${observed}` : copy.observedOn}
              </Label>
              {L.short ? null : (
                <Label
                  x={L.observed.at[0]}
                  y={L.observed.at[1] + L.small * 1.45}
                  anchor={L.observed.anchor}
                  size={L.small}
                  weight={600}
                  mono
                >
                  {observed}
                </Label>
              )}
            </g>
          ) : null}

          {/* Each consumer over time: its charges, leaving the group, commits */}
          {CONSUMERS.map((consumer) => (
            <ConsumerRow
              key={consumer}
              L={L}
              consumer={consumer}
              charges={charges}
              marks={rowMarks(trace, consumer, now)}
              deadline={
                state.consumers.find((view) => view.id === consumer && view.role === "owner")
                  ?.pollDeadline
              }
              now={now}
              takeoverLabel={copy.takeover}
              crashNote={
                crashNoteFits && consumer === "c1"
                  ? { text: crashNoteText, tip: copy.observedCrashTip }
                  : null
              }
            />
          ))}
          <TimeAxis scale={L.scale} y={L.axisY} ticks={[0, 5000, 10_000, 15_000]} size={L.small} />
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Legend
            items={[
              { label: copy.legendFirst, tone: "on", shape: "box" },
              { label: copy.legendAgain, tone: "fail", shape: "box" },
              { label: copy.legendReplay, tone: "block", shape: "box" },
              { label: copy.legendLeft, tone: "block", shape: "line" },
            ]}
          />
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
            {copy.modelSpec(ORDERS.length, params.chargeMs)}
            <InfoTip text={copy.modelTip} />
          </span>
        </div>

        <div ref={controlsRef} className="mt-4 border-t border-slate-300/70 pt-4">
          <ControlColumns
            template={
              isWideControls
                ? "minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 1fr)"
                : "minmax(0, 1.4fr) minmax(0, 1fr)"
            }
          >
            <ControlColumn
              title={copy.consumerTitle}
              tip={copy.consumerTip}
              restarts
              className={CHOICE_FIT}
            >
              <ChoiceControl
                label={copy.records}
                param={CONFIG_NAMES.maxPollRecords}
                tip={copy.recordsTip}
                value={params.maxPollRecords}
                options={RECORD_OPTIONS.map((value) => ({ value, label: String(value) }))}
                onChange={(maxPollRecords) => restart({ maxPollRecords })}
              />
              <RangeControl
                label={copy.interval}
                param={CONFIG_NAMES.maxPollIntervalMs}
                tip={copy.intervalTip}
                value={params.maxPollIntervalMs}
                min={1500}
                max={6500}
                step={500}
                format={copy.millis}
                onChange={(maxPollIntervalMs) => restart({ maxPollIntervalMs })}
              />
            </ControlColumn>
            <ControlColumn title={copy.paymentTitle} restarts>
              <RangeControl
                label={copy.chargeTime}
                tip={copy.chargeTimeTip}
                value={params.chargeMs}
                min={500}
                max={2000}
                step={250}
                format={copy.seconds}
                onChange={(chargeMs) => restart({ chargeMs })}
              />
              <SwitchControl
                label={copy.key}
                spec={`${CONFIG_NAMES.idempotencyKey}: charge:<order>`}
                tip={copy.keyTip}
                checked={params.idempotencyKey}
                onChange={(idempotencyKey) => restart({ idempotencyKey })}
              />
            </ControlColumn>
            <ControlColumn title={copy.faultTitle} restarts>
              <SwitchControl
                label={copy.crash}
                spec={`${CONFIG_NAMES.sessionTimeoutMs} 6000`}
                tip={copy.crashTip}
                checked={params.crash}
                onChange={(crash) => restart({ crash })}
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

/** Fill of a finished charge on the timeline: grey, red or amber. */
function chargeFill(tone: Tone): string {
  return tone === "on" ? "#c9ccd1" : toneColor(tone);
}

/** One consumer's row on the time axis. */
function ConsumerRow({
  L,
  consumer,
  charges,
  marks,
  deadline,
  now,
  takeoverLabel,
  crashNote,
}: {
  readonly L: Layout;
  readonly consumer: ConsumerId;
  readonly charges: readonly Charge[];
  readonly marks: ReturnType<typeof rowMarks>;
  readonly deadline: number | undefined;
  readonly now: number;
  readonly takeoverLabel: string;
  /** What the Kafka run measured for the same handover, after the span once it closed. */
  readonly crashNote: { readonly text: string; readonly tip: string } | null;
}) {
  const y = L.rows[consumer];
  const h = L.rowH;
  const x = (ms: number) => timeX(L.scale, ms);
  const tick = L.short ? 5 : 7;
  const top = y - h / 2 - 2;
  return (
    <g data-row={consumer}>
      <Label x={L.rowLabelX} y={y} anchor="end" size={L.text} weight={650} tone="on" mono>
        {consumer}
      </Label>

      {/* Stretches where it charged after leaving the group */}
      {marks.leaves.map((leave, index) => (
        <rect
          key={index}
          x={x(leave.at)}
          y={y + h / 2 + 1.5}
          width={Math.max(0.5, x(leave.until) - x(leave.at))}
          height={3}
          fill={STATE.block.strong}
        />
      ))}

      {/* Charges: done in their tone, the running one filling up */}
      {charges
        .filter((charge) => charge.consumer === consumer && charge.start <= now)
        .map((charge) => {
          const x1 = x(charge.start);
          const x2 = x(charge.end);
          const running = now < charge.end;
          const width = x2 - x1 - 1;
          const label =
            width >= (L.short ? 22 : 30) ? charge.order : width >= 9 ? charge.order.slice(2) : null;
          const strong = !running && charge.tone === "fail";
          return (
            <g key={charge.id} data-tone={running ? "running" : charge.tone}>
              <rect
                x={x1 + 0.5}
                y={y - h / 2}
                width={width}
                height={h}
                rx={2}
                fill={running ? GRID : chargeFill(charge.tone)}
              />
              {running ? (
                <rect
                  x={x1 + 0.5}
                  y={y - h / 2}
                  width={Math.max(0, x(now) - x1 - 0.5)}
                  height={h}
                  rx={2}
                  fill={chargeFill(charge.tone)}
                  opacity={0.55}
                />
              ) : null}
              {label ? (
                <text
                  x={(x1 + x2) / 2}
                  y={y + 0.5}
                  fontSize={L.small}
                  fontWeight={600}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={strong ? PAPER : INK}
                  className="font-mono"
                >
                  {label}
                </text>
              ) : null}
            </g>
          );
        })}

      {/* The next max.poll.interval.ms deadline of the owner */}
      {deadline !== undefined ? (
        <path d={`M${x(deadline)} ${top}V${top - tick}`} stroke={FAINT} strokeWidth={1.8} />
      ) : null}
      {marks.leaves.map((leave, index) => (
        <path
          key={index}
          d={`M${x(leave.at)} ${top}V${top - tick}`}
          stroke={STATE.block.strong}
          strokeWidth={1.8}
        />
      ))}
      {marks.commits.map((at, index) => (
        <circle
          key={index}
          cx={x(at)}
          cy={top - tick / 2}
          r={tick / 2}
          fill={PAPER}
          stroke={INK}
          strokeWidth={1.4}
        />
      ))}
      {marks.commitFailures.map((at, index) => {
        const s = tick / 2;
        const cy = top - s;
        return (
          <path
            key={index}
            d={`M${x(at) - s} ${cy - s}L${x(at) + s} ${cy + s}M${x(at) + s} ${cy - s}L${x(at) - s} ${cy + s}`}
            stroke={STATE.fail.strong}
            strokeWidth={1.8}
          />
        );
      })}

      {/* A crash: nobody charges until the session times out */}
      {marks.crash ? (
        <g data-crash>
          <path
            d={`M${x(marks.crash.at) - tick / 2} ${top - tick}L${x(marks.crash.at) + tick / 2} ${top}M${x(marks.crash.at) + tick / 2} ${top - tick}L${x(marks.crash.at) - tick / 2} ${top}`}
            stroke={STATE.fail.strong}
            strokeWidth={1.8}
          />
          <path
            d={`M${x(marks.crash.at) + tick} ${y + h * 0.3}H${x(marks.crash.takeoverAt)}`}
            stroke={STATE.fail.strong}
            strokeWidth={1.4}
            strokeDasharray="4 3"
          />
          {x(marks.crash.takeoverAt) - x(marks.crash.at) > (L.short ? 100 : 130) ? (
            <text
              x={(x(marks.crash.at) + x(marks.crash.takeoverAt)) / 2}
              y={y - h * 0.2}
              fontSize={L.small}
              fontWeight={600}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={toneInk("fail")}
              className="font-mono"
            >
              {takeoverLabel}
            </text>
          ) : null}
          {crashNote && now >= marks.crash.takeoverAt ? (
            <g>
              <title>{crashNote.tip}</title>
              <text
                x={x(marks.crash.takeoverAt) + 8}
                y={y}
                fontSize={L.small}
                textAnchor="start"
                dominantBaseline="middle"
                fill={MUTED}
              >
                {crashNote.text}
              </text>
            </g>
          ) : null}
        </g>
      ) : null}
    </g>
  );
}
