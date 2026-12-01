import { useMemo, useRef, useState } from "react";
import { Link } from "react-router";

import { findPatternBySlug } from "@/entities/pattern/catalog";
import { COPY } from "@/entities/pattern/catalog/poison-message/copy";
import {
  CONFIG_NAMES,
  DEAD_LETTER_TOPIC,
  DEFAULT_PARAMS,
  RESTART_AT_STEP,
  runScenario,
  stateAt,
  STEP_MS,
  STEPS,
  TOPIC,
  type SimulationParams,
} from "@/entities/pattern/catalog/poison-message/simulation";
import {
  arrivingCell,
  deadLetterCells,
  LOG_SLOTS,
  litSteps,
  logRows,
  motionAt,
  orderKey,
  orderNumber,
  partitionCells,
  poisonFate,
  STEP_IDS,
  writtenCells,
  type StepId,
} from "@/entities/pattern/catalog/poison-message/stage";
import { patternPath } from "@/entities/pattern/model/pattern";
import { useLocale } from "@/shared/i18n/locale";
import { Legend } from "@/shared/sim/charts";
import {
  Diagram,
  Label,
  Lane,
  LoopMark,
  Node,
  Packet,
  StepBadge,
  ValueLabel,
} from "@/shared/sim/diagram";
import { pointAt, type Point } from "@/shared/sim/geometry";
import { LogStrip } from "@/shared/sim/logstrip";
import {
  ChoiceControl,
  ControlColumn,
  ControlColumns,
  InfoTip,
  SwitchControl,
} from "@/shared/sim/panel";
import type { Tone } from "@/shared/sim/palette";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** Time the stage keeps showing the end of a run before the clock stops. */
const END_PAUSE_MS = 800;
const END_MS = STEPS * STEP_MS;
/** A ChoiceControl header whose config name may shrink instead of leaving its column. */
const CHOICE_FIT = "[&_span[id]]:min-w-0";
const RELATED = ["dead-letter-queue", "delivery-semantics", "duplicate-processing"] as const;
const TOLERANCES = ["none", "all"] as const;

interface Box {
  readonly at: Point;
  readonly w: number;
  readonly h: number;
}

interface Strip {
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
  readonly font: number;
  readonly glyph: number;
  readonly text: number;
  readonly small: number;
  readonly badgeR: number;
  readonly packetR: number;
  readonly partitionTitle: Point;
  readonly partition: Strip & { readonly textSize: number; readonly markerSize: number };
  readonly lag: { readonly at: Point; readonly size: number; readonly caption: number };
  readonly state: {
    readonly at: Point;
    readonly anchor: "middle" | "end";
    readonly size: number;
    readonly caption: Point;
    readonly counters: Point;
    readonly countersAnchor: "start" | "end";
    readonly restart: Point;
  };
  readonly topic: Box;
  readonly connector: Box;
  readonly sink: Box;
  readonly dlq: Box;
  readonly lanes: Record<StepId, readonly Point[]>;
  readonly steps: Record<
    StepId,
    { readonly badge: Point; readonly label: Point; readonly anchor: "start" | "middle" }
  >;
  readonly parked: Strip;
  readonly headers: readonly Point[];
  readonly writtenTitle: Point;
  readonly written: Strip & { readonly textSize: number };
  readonly logTitle: Point;
  readonly log: { readonly x: number; readonly y: number; readonly step: number };
}

/** Wide stage: the partition on top, then topic, connector and sink in a row, the DLQ below. */
const WIDE: Layout = {
  width: 1000,
  height: 332,
  short: false,
  font: 14,
  glyph: 0.95,
  text: 13,
  small: 11,
  badgeR: 11,
  packetR: 6,
  partitionTitle: [40, 16],
  partition: { x: 40, y: 28, w: 600, h: 26, textSize: 11, markerSize: 8 },
  lag: { at: [690, 52], size: 40, caption: 13 },
  state: {
    at: [420, 128],
    anchor: "middle",
    size: 22,
    caption: [420, 104],
    counters: [476, 128],
    countersAnchor: "start",
    restart: [356, 128],
  },
  topic: { at: [120, 180], w: 150, h: 60 },
  connector: { at: [420, 180], w: 150, h: 60 },
  sink: { at: [720, 180], w: 150, h: 60 },
  dlq: { at: [420, 294], w: 150, h: 52 },
  lanes: {
    poll: [
      [195, 180],
      [345, 180],
    ],
    report: [
      [420, 210],
      [420, 268],
    ],
    put: [
      [495, 180],
      [645, 180],
    ],
  },
  steps: {
    poll: { badge: [270, 180], label: [270, 158], anchor: "middle" },
    report: { badge: [420, 239], label: [436, 239], anchor: "start" },
    put: { badge: [570, 180], label: [570, 158], anchor: "middle" },
  },
  parked: { x: 510, y: 282, w: 110, h: 24 },
  headers: [
    [636, 287],
    [636, 303],
  ],
  writtenTitle: [645, 226],
  written: { x: 645, y: 238, w: 315, h: 22, textSize: 10 },
  logTitle: [40, 236],
  log: { x: 40, y: 256, step: 18 },
};

/** Narrow stage: the partition on top, topic and connector in a row, DLQ and sink below. */
const NARROW: Layout = {
  width: 400,
  height: 490,
  short: true,
  font: 11,
  glyph: 0.7,
  text: 11,
  small: 9.5,
  badgeR: 9,
  packetR: 4.5,
  partitionTitle: [16, 13],
  partition: { x: 26, y: 24, w: 330, h: 22, textSize: 9.5, markerSize: 6 },
  lag: { at: [16, 110], size: 28, caption: 11 },
  state: {
    at: [384, 110],
    anchor: "end",
    size: 18,
    caption: [384, 86],
    counters: [384, 130],
    countersAnchor: "end",
    restart: [294, 110],
  },
  topic: { at: [70, 184], w: 110, h: 48 },
  connector: { at: [290, 184], w: 130, h: 48 },
  sink: { at: [320, 334], w: 100, h: 48 },
  dlq: { at: [70, 282], w: 110, h: 44 },
  lanes: {
    poll: [
      [125, 184],
      [225, 184],
    ],
    report: [
      [245, 208],
      [245, 282],
      [125, 282],
    ],
    put: [
      [320, 208],
      [320, 310],
    ],
  },
  steps: {
    poll: { badge: [175, 184], label: [175, 166], anchor: "middle" },
    report: { badge: [185, 282], label: [185, 266], anchor: "middle" },
    put: { badge: [320, 286], label: [334, 286], anchor: "start" },
  },
  parked: { x: 15, y: 312, w: 110, h: 20 },
  headers: [
    [16, 346],
    [16, 359],
  ],
  writtenTitle: [16, 384],
  written: { x: 16, y: 394, w: 368, h: 18, textSize: 9 },
  logTitle: [16, 432],
  log: { x: 16, y: 450, step: 15 },
};

export function PoisonMessageDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState<SimulationParams>(DEFAULT_PARAMS);
  const [now, setNow] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const trace = useMemo(() => runScenario(params), [params]);
  const { state } = stateAt(trace, now);
  const motion = motionAt(trace, now);
  const fate = poisonFate(state);

  const status: StageStatus | null =
    fate === "pending"
      ? null
      : { text: copy.status[fate], tone: fate === "failed" || fate === "lost" ? "fail" : "block" };

  // The trace is a list of steps queried at any time, so the clock moves continuously.
  useStageClock(
    (ms) => setNow((current) => Math.min(current + ms, END_MS + END_PAUSE_MS)),
    now,
    status,
  );

  const restart = (change: Partial<SimulationParams>) => {
    setParams((current) => ({ ...current, ...change }));
    setNow(0);
  };

  const L = narrow ? NARROW : WIDE;
  const lit = litSteps(motion);
  const dlqOn = params.deadLetterQueue;
  const shownState = motion.taskState ?? state.taskState;
  const taskTone: Tone = motion.restarting ? "probe" : shownState === "FAILED" ? "fail" : "on";
  const lagTone: Tone = state.lag > 0 ? "block" : "on";
  const newest = state.deadLetter.at(-1);
  const rows = logRows(state, 3);
  const cellText = L.short ? orderNumber : orderKey;
  const arriving = arrivingCell(trace, now, cellText);

  // A packet passes behind its step's badge instead of showing at its rim.
  const underBadge = (flight: { hop: StepId; t: number }) => {
    const [x, y] = pointAt(L.lanes[flight.hop], flight.t);
    const [bx, by] = L.steps[flight.hop].badge;
    return Math.hypot(x - bx, y - by) < L.badgeR + L.packetR + 1;
  };
  const laneTone = (step: StepId): Tone => lit.get(step) ?? "idle";
  const faded = (step: StepId) => step === "report" && !dlqOn;

  const nodes = [
    { key: "topic", box: L.topic, role: "queue", glyph: "queue", label: TOPIC },
    { key: "connector", box: L.connector, role: "worker", glyph: "worker", label: "orders-sink" },
    { key: "sink", box: L.sink, role: "store", glyph: "database", label: copy.sink },
    { key: "dlq", box: L.dlq, role: "queue", glyph: "queue", label: DEAD_LETTER_TOPIC },
  ] as const;

  const lagCaptionY = L.lag.at[1] - L.lag.size * 0.77 - L.lag.caption * 0.7;

  return (
    <section aria-label={copy.title} className="grid w-full gap-3 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[1000px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Wires; the DLQ's wire fades without a dead-letter topic */}
          {STEP_IDS.map((step) => (
            <g key={step} opacity={faded(step) ? 0.3 : 1}>
              <Lane points={L.lanes[step]} tone={laneTone(step)} weight={1.8} />
            </g>
          ))}

          {/* Components; the connector takes the task's state */}
          {nodes.map((node) => (
            <g key={node.key} opacity={node.key === "dlq" && !dlqOn ? 0.35 : 1}>
              <Node
                x={node.box.at[0]}
                y={node.box.at[1]}
                w={node.box.w}
                h={node.box.h}
                role={node.role}
                glyph={node.glyph}
                label={node.label}
                {...(node.key === "connector" && taskTone !== "on" ? { tone: taskTone } : {})}
                fontSize={L.font}
                glyphScale={L.glyph}
              />
            </g>
          ))}

          {/* The batch on its way, then what Connect does with it */}
          {motion.flights
            .filter((flight) => !underBadge(flight))
            .map((flight) => (
              <Packet
                key={flight.hop}
                points={L.lanes[flight.hop]}
                t={flight.t}
                tone={flight.tone}
                r={L.packetR}
                {...(flight.failed && flight.t > 0.85 ? { mark: "x" as const } : {})}
              />
            ))}

          {/* Numbered steps of one batch */}
          {STEP_IDS.map((step, index) => {
            const spot = L.steps[step];
            const tone = lit.get(step) ?? "idle";
            const on = tone !== "idle";
            return (
              <g key={step} opacity={faded(step) ? 0.35 : 1}>
                <StepBadge
                  x={spot.badge[0]}
                  y={spot.badge[1]}
                  n={index + 1}
                  tone={tone}
                  r={L.badgeR}
                />
                <Label
                  x={spot.label[0]}
                  y={spot.label[1]}
                  anchor={spot.anchor}
                  size={L.text}
                  weight={on ? 600 : 500}
                  tone={on ? tone : "idle"}
                  mono={step !== "report"}
                >
                  {copy.steps[step]}
                </Label>
              </g>
            );
          })}

          {/* Partition 0: the task's position, the poison record and the backlog behind it */}
          <Label
            x={L.partitionTitle[0]}
            y={L.partitionTitle[1]}
            anchor="start"
            size={L.text - 1}
            weight={600}
            tone="on"
          >
            {copy.partition}
          </Label>
          <LogStrip
            x={L.partition.x}
            y={L.partition.y}
            w={L.partition.w}
            h={L.partition.h}
            slots={LOG_SLOTS}
            cells={[...partitionCells(state, cellText), ...(arriving ? [arriving] : [])]}
            markers={[
              {
                at: state.position,
                side: "below",
                tone: shownState === "FAILED" ? "fail" : "on",
                label: copy.offset(state.position),
              },
            ]}
            gap={L.short ? 2 : 3}
            textSize={L.partition.textSize}
            labelSize={L.small - 1}
            markerSize={L.partition.markerSize}
          />

          {/* Consumer lag, next to the backlog it counts */}
          <Label x={L.lag.at[0]} y={lagCaptionY} anchor="start" size={L.lag.caption}>
            {copy.lag}
          </Label>
          <g data-lag={state.lag}>
            <ValueLabel
              x={L.lag.at[0]}
              y={L.lag.at[1]}
              anchor="start"
              size={L.lag.size}
              value={String(state.lag)}
              tone={lagTone}
            />
          </g>

          {/* The task's state over the connector, with its failures and restarts */}
          <Label
            x={L.state.caption[0]}
            y={L.state.caption[1]}
            anchor={L.state.anchor}
            size={L.small}
            mono
          >
            {CONFIG_NAMES.taskState}
          </Label>
          <g data-task={shownState}>
            <ValueLabel
              x={L.state.at[0]}
              y={L.state.at[1]}
              anchor={L.state.anchor}
              size={L.state.size}
              value={shownState}
              tone={taskTone}
            />
          </g>
          <Label
            x={L.state.counters[0]}
            y={L.state.counters[1]}
            anchor={L.state.countersAnchor}
            size={L.small}
            mono
          >
            {copy.counters(state.counters.failures, state.counters.restarts)}
          </Label>
          {params.restart ? (
            <LoopMark
              x={L.state.restart[0]}
              y={L.state.restart[1]}
              size={L.short ? 12 : 15}
              tone={motion.restarting ? "probe" : "idle"}
            />
          ) : null}

          {/* The dead-letter topic: one copy per report, with its context headers */}
          <g opacity={dlqOn ? 1 : 0.35}>
            <LogStrip
              x={L.parked.x}
              y={L.parked.y}
              w={L.parked.w}
              h={L.parked.h}
              slots={3}
              cells={deadLetterCells(state)}
              gap={3}
              textSize={L.partition.textSize}
            />
          </g>
          {newest
            ? (["__connect.errors.offset", "__connect.errors.stage"] as const).map(
                (name, index) => (
                  <Label
                    key={name}
                    x={L.headers[index]?.[0] ?? 0}
                    y={L.headers[index]?.[1] ?? 0}
                    anchor="start"
                    size={L.small - (L.short ? 1 : 0)}
                    mono
                  >
                    {`${name} ${newest.headers[name] ?? ""}`}
                  </Label>
                ),
              )
            : null}

          {/* What reached the sink */}
          <Label
            x={L.writtenTitle[0]}
            y={L.writtenTitle[1]}
            anchor="start"
            size={L.text - 1}
            weight={600}
            tone="on"
          >
            {copy.written}
          </Label>
          <LogStrip
            x={L.written.x}
            y={L.written.y}
            w={L.written.w}
            h={L.written.h}
            slots={LOG_SLOTS}
            cells={writtenCells(state, true)}
            gap={2}
            textSize={L.written.textSize}
          />

          {/* The Connect worker's log: error lines and task failures */}
          <Label
            x={L.logTitle[0]}
            y={L.logTitle[1]}
            anchor="start"
            size={L.text - 1}
            weight={600}
            tone="on"
          >
            {copy.logTitle}
          </Label>
          {(rows.length > 0 ? rows : [copy.logEmpty]).map((row, index) => (
            <Label
              key={index}
              x={L.log.x}
              y={L.log.y + index * L.log.step}
              anchor="start"
              size={L.small - (L.short ? 0.5 : 0)}
              tone={row.includes("FAILED") ? "fail" : "idle"}
              mono
            >
              <tspan style={{ whiteSpace: "pre" }}>{row}</tspan>
            </Label>
          ))}
        </Diagram>
      </div>

      <div className="px-2 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Legend
            items={[
              { label: copy.legend.handled, tone: "on", shape: "box" },
              { label: copy.legend.failed, tone: "fail", shape: "box" },
              { label: copy.legend.waiting, tone: "block", shape: "box" },
            ]}
          />
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] whitespace-pre text-slate-400">
            {copy.modelSpec}
            <InfoTip text={copy.modelTip} />
          </span>
        </div>

        <div className="mt-4 border-t border-slate-300/70 pt-4">
          <ControlColumns template="minmax(0, 1.6fr) minmax(0, 1fr)">
            <ControlColumn
              title={copy.errorsTitle}
              restarts
              tip={copy.errorsTip}
              className={CHOICE_FIT}
            >
              <div className="grid gap-x-6 gap-y-3 lg:grid-cols-2">
                <ChoiceControl
                  label={copy.tolerance}
                  param={CONFIG_NAMES.errorsTolerance}
                  tip={copy.toleranceTip}
                  value={params.errorsTolerance}
                  options={TOLERANCES.map((value) => ({ value, label: value }))}
                  onChange={(errorsTolerance) => restart({ errorsTolerance })}
                />
                <div className="grid content-start gap-3">
                  <SwitchControl
                    label={copy.deadLetter}
                    spec={`${CONFIG_NAMES.deadLetterQueue}=${DEAD_LETTER_TOPIC}`}
                    tip={copy.deadLetterTip}
                    checked={params.deadLetterQueue}
                    onChange={(deadLetterQueue) => restart({ deadLetterQueue })}
                  />
                  <SwitchControl
                    label={copy.errorLog}
                    spec={`${CONFIG_NAMES.errorsLogEnable}=true`}
                    tip={copy.errorLogTip}
                    checked={params.errorsLogEnable}
                    onChange={(errorsLogEnable) => restart({ errorsLogEnable })}
                  />
                </div>
              </div>
            </ControlColumn>
            <ControlColumn title={copy.operatorTitle} restarts>
              <SwitchControl
                label={copy.restart}
                spec={CONFIG_NAMES.restart}
                tip={copy.restartTip((RESTART_AT_STEP - 1) * (STEP_MS / 1000))}
                checked={params.restart}
                onChange={(value) => restart({ restart: value })}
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
