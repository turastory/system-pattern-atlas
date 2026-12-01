import { useMemo, useRef, useState } from "react";

import { COPY } from "@/entities/pattern/catalog/dead-letter-queue/copy";
import {
  CONFIG_NAMES,
  DEFAULT_PARAMS,
  FAILURES,
  FIX_AT_MS,
  MESSAGES,
  runScenario,
  stateAt,
  STEP_MS,
  type Failure,
  type SimulationParams,
} from "@/entities/pattern/catalog/dead-letter-queue/simulation";
import {
  FIX_BOUNDARY,
  flightsAt,
  groupBlocked,
  hopTones,
  litSteps,
  nextWait,
  OUTCOME_TONE,
  processedCells,
  queueCells,
  RECEIVE_SLOTS,
  receiveCell,
  receivesOf,
  redrivenBodies,
  STEP_IDS,
  type Hop,
  type StepId,
} from "@/entities/pattern/catalog/dead-letter-queue/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Legend } from "@/shared/sim/charts";
import { Diagram, Label, Lane, Node, Packet, StepBadge, ValueLabel } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LogStrip, type LogMarker } from "@/shared/sim/logstrip";
import {
  ChoiceControl,
  ControlColumn,
  ControlColumns,
  RangeControl,
  SwitchControl,
} from "@/shared/sim/panel";
import { INK, ROLE_FILL, STATE, toneInk } from "@/shared/sim/palette";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** Time the stage keeps showing the end of a run before the clock stops. */
const END_PAUSE_MS = 800;

interface Anchor {
  readonly at: Point;
  readonly anchor: "start" | "middle" | "end";
}

interface Box {
  readonly at: Point;
  readonly w: number;
  readonly h: number;
}

/** A strip's top-left, width and cell height, with its title above. */
interface StripSpot {
  readonly title: Anchor;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** A big value: baseline centre, size and anchor. */
interface ValueSpot {
  readonly at: Point;
  readonly size: number;
  readonly anchor: "start" | "middle" | "end";
}

/** Positions for one diagram size. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  readonly glyph: number;
  readonly text: number;
  readonly badgeR: number;
  readonly packetR: number;
  readonly queue: Box;
  readonly consumer: Box;
  readonly dlq: Box;
  readonly alarm: Box & {
    readonly metric: Anchor;
    readonly nameSize: number;
    readonly metricSize: number;
  };
  readonly lanes: Record<Hop | "alarm", readonly Point[]>;
  readonly steps: Record<StepId, { readonly badge: Point; readonly label: Anchor }>;
  readonly source: StripSpot;
  readonly processed: StripSpot;
  readonly receives: StripSpot & { readonly textSize: number };
  readonly parked: {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
  };
  readonly depth: ValueSpot;
  readonly wait: ValueSpot;
}

/** Wide stage: queue and consumer in a row, the DLQ and its alarm under the queue. */
function wideLayout(): Layout {
  return {
    width: 1000,
    height: 382,
    font: 14,
    glyph: 1,
    text: 13,
    badgeR: 12,
    packetR: 7,
    queue: { at: [170, 128], w: 150, h: 64 },
    consumer: { at: [500, 128], w: 140, h: 64 },
    dlq: { at: [170, 256], w: 150, h: 56 },
    alarm: {
      at: [690, 256],
      w: 190,
      h: 40,
      metric: { at: [690, 292], anchor: "middle" },
      nameSize: 13,
      metricSize: 11,
    },
    lanes: {
      receive: [
        [247, 116],
        [428, 116],
      ],
      delete: [
        [428, 140],
        [247, 140],
      ],
      move: [
        [150, 162],
        [150, 226],
      ],
      redrive: [
        [190, 226],
        [190, 162],
      ],
      alarm: [
        [400, 256],
        [593, 256],
      ],
    },
    steps: {
      receive: { badge: [338, 116], label: { at: [338, 94], anchor: "middle" } },
      delete: { badge: [338, 140], label: { at: [338, 163], anchor: "middle" } },
      move: { badge: [150, 194], label: { at: [132, 194], anchor: "end" } },
      redrive: { badge: [190, 194], label: { at: [208, 194], anchor: "start" } },
      alarm: { badge: [500, 256], label: { at: [500, 234], anchor: "middle" } },
    },
    source: { title: { at: [40, 14], anchor: "start" }, x: 40, y: 26, w: 260, h: 24 },
    processed: { title: { at: [640, 92], anchor: "start" }, x: 640, y: 104, w: 210, h: 24 },
    receives: {
      title: { at: [40, 318], anchor: "start" },
      x: 40,
      y: 330,
      w: 920,
      h: 22,
      textSize: 11,
    },
    parked: { x: 262, y: 244, w: 40, h: 24 },
    depth: { at: [322, 258], size: 40, anchor: "start" },
    wait: { at: [880, 116], size: 40, anchor: "start" },
  };
}

/** Narrow stage: queue over consumer on the left, the DLQ and its alarm on the right. */
function narrowLayout(): Layout {
  return {
    width: 400,
    height: 462,
    font: 12,
    glyph: 0.8,
    text: 12,
    badgeR: 10,
    packetR: 5.5,
    queue: { at: [90, 128], w: 130, h: 56 },
    consumer: { at: [90, 268], w: 130, h: 56 },
    dlq: { at: [300, 128], w: 130, h: 56 },
    alarm: {
      at: [300, 262],
      w: 150,
      h: 36,
      metric: { at: [392, 292], anchor: "end" },
      nameSize: 11,
      metricSize: 9.5,
    },
    lanes: {
      receive: [
        [74, 158],
        [74, 238],
      ],
      delete: [
        [106, 238],
        [106, 158],
      ],
      move: [
        [157, 116],
        [233, 116],
      ],
      redrive: [
        [233, 140],
        [157, 140],
      ],
      alarm: [
        [345, 158],
        [345, 242],
      ],
    },
    steps: {
      receive: { badge: [74, 198], label: { at: [58, 198], anchor: "end" } },
      delete: { badge: [106, 198], label: { at: [122, 198], anchor: "start" } },
      move: { badge: [195, 116], label: { at: [195, 95], anchor: "middle" } },
      redrive: { badge: [195, 140], label: { at: [195, 162], anchor: "middle" } },
      alarm: { badge: [345, 198], label: { at: [361, 198], anchor: "start" } },
    },
    source: { title: { at: [20, 14], anchor: "start" }, x: 20, y: 26, w: 250, h: 24 },
    processed: { title: { at: [20, 318], anchor: "start" }, x: 20, y: 330, w: 230, h: 24 },
    receives: {
      title: { at: [20, 376], anchor: "start" },
      x: 20,
      y: 412,
      w: 360,
      h: 18,
      textSize: 9,
    },
    parked: { x: 222, y: 204, w: 36, h: 22 },
    depth: { at: [268, 216], size: 30, anchor: "start" },
    wait: { at: [268, 342], size: 30, anchor: "start" },
  };
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

export function DeadLetterQueueDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState<SimulationParams>(DEFAULT_PARAMS);
  const [now, setNow] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const trace = useMemo(() => runScenario(params), [params]);
  const receives = useMemo(() => receivesOf(trace), [trace]);
  const redriven = useMemo(() => redrivenBodies(trace), [trace]);
  const endAt = trace.endsAt + END_PAUSE_MS;
  const { state } = stateAt(trace, now);
  const finished = now >= trace.endsAt;
  const blocked = groupBlocked(state);

  const status: StageStatus | null = finished
    ? {
        text: copy.outcomes[trace.outcome],
        tone: OUTCOME_TONE[trace.outcome] === "on" ? "ok" : "block",
      }
    : state.alarm
      ? { text: copy.alarmOn, tone: "fail" }
      : blocked
        ? { text: copy.blocked, tone: "block" }
        : null;

  // The model is a schedule of events queried at any time, so the clock moves continuously.
  useStageClock((ms) => setNow((current) => Math.min(current + ms, endAt)), now, status);

  const restart = (change: Partial<SimulationParams>) => {
    setParams((current) => ({ ...current, ...change }));
    setNow(0);
  };

  const L = narrow ? narrowLayout() : wideLayout();
  const flights = flightsAt(trace, now);
  const laneTones = hopTones(flights);
  const lit = litSteps(trace, now, state);
  const redrive = params.redrivePolicy;
  const wait = nextWait(trace, now);
  const consumerFailing = flights.some((flight) => flight.failed && flight.t > 0.85);

  const sourceCells = queueCells(state).map((cell, index) => {
    const message = state.source[index];
    return message && message.receiveCount > 0
      ? { ...cell, title: copy.receiveCountTip(message.receiveCount) }
      : cell;
  });
  const sourceLabels = state.source.map((message) =>
    message.receiveCount === 0
      ? ""
      : redrive
        ? `${message.receiveCount}/${params.maxReceiveCount}`
        : String(message.receiveCount),
  );

  const shownReceives = receives.filter((result) => result.at <= now);
  const receiveCells = shownReceives.map((result) => receiveCell(result));
  const cellStep = (L.receives.w - 3 * (RECEIVE_SLOTS - 1)) / RECEIVE_SLOTS + 3;
  const receiveMarkers: LogMarker[] = [
    ...shownReceives.flatMap((result, index) =>
      result.moved
        ? [
            {
              // Centre of the cell: a boundary index plus half a cell.
              at: index + 0.5 + 1.5 / cellStep,
              side: "above" as const,
              tone: "block" as const,
              label: "DLQ",
            },
          ]
        : [],
    ),
    ...(now >= FIX_AT_MS
      ? [{ at: FIX_BOUNDARY, side: "below" as const, tone: "on" as const, label: copy.fix }]
      : []),
  ];

  const nodes = [
    { key: "queue", box: L.queue, role: "queue", glyph: "queue", label: "orders.fifo" },
    {
      key: "consumer",
      box: L.consumer,
      role: "worker",
      glyph: "worker",
      label: copy.consumer,
    },
    { key: "dlq", box: L.dlq, role: "queue", glyph: "queue", label: "orders-dlq.fifo" },
  ] as const;

  const hops = Object.keys(L.lanes) as (Hop | "alarm")[];
  const alarmBox = L.alarm;

  return (
    <section aria-label={copy.title} className="grid w-full gap-4 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[1000px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Wires; the DLQ's wires fade when there is no redrive policy */}
          {hops.map((hop) => {
            const dlqWire = hop === "move" || hop === "redrive" || hop === "alarm";
            const tone =
              hop === "alarm" ? (state.alarm ? "fail" : "idle") : (laneTones[hop] ?? "idle");
            return (
              <g key={hop} opacity={dlqWire && !redrive ? 0.22 : 1}>
                <Lane points={L.lanes[hop]} tone={tone} weight={1.8} />
              </g>
            );
          })}

          {/* Components */}
          {nodes.map((node) => (
            <g key={node.key} opacity={node.key === "dlq" && !redrive ? 0.35 : 1}>
              <Node
                x={node.box.at[0]}
                y={node.box.at[1]}
                w={node.box.w}
                h={node.box.h}
                role={node.role}
                glyph={node.glyph}
                label={node.label}
                tone={node.key === "consumer" && consumerFailing ? "fail" : undefined}
                fontSize={L.font}
                glyphScale={L.glyph}
              />
            </g>
          ))}

          {/* The alarm on the DLQ's depth */}
          <g opacity={redrive ? 1 : 0.35} data-alarm={state.alarm || undefined}>
            <rect
              x={alarmBox.at[0] - alarmBox.w / 2}
              y={alarmBox.at[1] - alarmBox.h / 2}
              width={alarmBox.w}
              height={alarmBox.h}
              rx={8}
              fill={state.alarm ? STATE.fail.soft : ROLE_FILL.gate}
              stroke={state.alarm ? STATE.fail.strong : INK}
              strokeWidth={state.alarm ? 2 : 1.4}
            />
            <text
              x={alarmBox.at[0]}
              y={alarmBox.at[1]}
              fontSize={alarmBox.nameSize}
              fontWeight={600}
              textAnchor="middle"
              dominantBaseline="central"
              fill={state.alarm ? toneInk("fail") : INK}
              className="font-mono"
            >
              orders-dlq-not-empty
            </text>
            <Label
              x={alarmBox.metric.at[0]}
              y={alarmBox.metric.at[1]}
              anchor={alarmBox.metric.anchor}
              size={alarmBox.metricSize}
              mono
            >
              {CONFIG_NAMES.alarm}
            </Label>
          </g>

          {/* Messages and moves in flight */}
          {flights.map((flight) => (
            <Packet
              key={`${flight.id}-${flight.hop}`}
              points={L.lanes[flight.hop]}
              t={flight.t}
              tone={flight.tone}
              r={L.packetR}
              {...(flight.failed && flight.t > 0.85 ? { mark: "x" as const } : {})}
            />
          ))}

          {/* Numbered steps; the DLQ's steps only with a redrive policy */}
          {STEP_IDS.map((step, index) => {
            const spot = L.steps[step];
            const tone = lit.get(step) ?? "idle";
            const on = tone !== "idle";
            const faded = !redrive && (step === "move" || step === "alarm" || step === "redrive");
            return (
              <g key={step} opacity={faded ? 0.35 : 1}>
                <StepBadge
                  x={spot.badge[0]}
                  y={spot.badge[1]}
                  n={index + 1}
                  tone={tone}
                  r={L.badgeR}
                />
                <Label
                  x={spot.label.at[0]}
                  y={spot.label.at[1]}
                  anchor={spot.label.anchor}
                  size={L.text}
                  weight={on ? 600 : 500}
                  tone={on ? tone : "idle"}
                >
                  {copy.steps[step]}
                </Label>
              </g>
            );
          })}

          {/* The source queue's message group and each message's receive count */}
          <Label
            x={L.source.title.at[0]}
            y={L.source.title.at[1]}
            anchor={L.source.title.anchor}
            size={L.text - 1}
            weight={600}
            tone="on"
            mono
          >
            {copy.group}
          </Label>
          <LogStrip
            x={L.source.x}
            y={L.source.y}
            w={L.source.w}
            h={L.source.h}
            slots={MESSAGES.length}
            cells={sourceCells}
            labels={sourceLabels}
            gap={3}
            textSize={L.text - 1}
            labelSize={L.text - 2}
          />

          {/* What the consumer finished, in order; a redriven message comes back last */}
          <Label
            x={L.processed.title.at[0]}
            y={L.processed.title.at[1]}
            anchor={L.processed.title.anchor}
            size={L.text - 1}
            weight={600}
            tone="on"
          >
            {copy.processed}
          </Label>
          <LogStrip
            x={L.processed.x}
            y={L.processed.y}
            w={L.processed.w}
            h={L.processed.h}
            slots={MESSAGES.length}
            cells={processedCells(state, redriven)}
            gap={3}
            textSize={L.text - 1}
          />
          <g data-wait={wait.done ? "done" : "waiting"}>
            <ValueLabel
              x={L.wait.at[0]}
              y={L.wait.at[1]}
              anchor={L.wait.anchor}
              size={L.wait.size}
              captionSize={L.text}
              caption={copy.wait}
              value={seconds(wait.ms)}
              tone={wait.done ? "on" : blocked ? "block" : "on"}
              {...(wait.done ? { sub: copy.stepN(wait.ms / STEP_MS) } : {})}
            />
          </g>

          {/* The DLQ: what sits there and its depth, the value the alarm watches */}
          <g opacity={redrive ? 1 : 0.35}>
            <LogStrip
              x={L.parked.x}
              y={L.parked.y}
              w={L.parked.w}
              h={L.parked.h}
              slots={1}
              cells={state.deadLetter.map((message) => ({ tone: "block", text: message.body }))}
              textSize={L.text - 1}
            />
            <ValueLabel
              x={L.depth.at[0]}
              y={L.depth.at[1]}
              anchor={L.depth.anchor}
              size={L.depth.size}
              captionSize={L.text}
              caption={copy.depth}
              value={String(state.deadLetterDepth)}
              tone={state.deadLetterDepth > 0 ? "block" : "on"}
            />
          </g>

          {/* Every ReceiveMessage call: processed, failed, or empty because the group is blocked */}
          <Label
            x={L.receives.title.at[0]}
            y={L.receives.title.at[1]}
            anchor={L.receives.title.anchor}
            size={L.text - 1}
            weight={600}
            tone="on"
          >
            {copy.receives}
          </Label>
          <LogStrip
            x={L.receives.x}
            y={L.receives.y}
            w={L.receives.w}
            h={L.receives.h}
            slots={RECEIVE_SLOTS}
            cells={receiveCells}
            markers={receiveMarkers}
            gap={3}
            textSize={L.receives.textSize}
            labelSize={L.text - 2}
            markerSize={7}
          />
        </Diagram>
        {/* Legend for the ReceiveMessage strip, aligned with its left edge */}
        <div style={{ paddingLeft: `${(L.receives.x / L.width) * 100}%` }}>
          <Legend
            items={[
              { label: copy.legend.processed, tone: "on" },
              { label: copy.legend.failed, tone: "fail" },
              { label: copy.legend.blocked, tone: "block", shape: "dashed" },
              { label: copy.legend.empty, tone: "on", shape: "dashed" },
            ]}
          />
        </div>
      </div>

      <div className="border-t border-slate-300/70 px-2 pt-4 sm:px-4">
        <ControlColumns template="minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr)">
          <ControlColumn title={copy.queueTitle} tip={copy.queueTip} restarts>
            <SwitchControl
              label={copy.redrive}
              spec={`${CONFIG_NAMES.redrivePolicy} deadLetterTargetArn orders-dlq.fifo`}
              checked={redrive}
              onChange={(redrivePolicy) => restart({ redrivePolicy })}
            />
            <fieldset disabled={!redrive} className="min-w-0 disabled:opacity-40">
              <RangeControl
                label={copy.maxReceive}
                param={CONFIG_NAMES.maxReceiveCount}
                tip={copy.maxReceiveTip}
                value={params.maxReceiveCount}
                min={1}
                max={5}
                onChange={(maxReceiveCount) => restart({ maxReceiveCount })}
              />
            </fieldset>
          </ControlColumn>
          <ControlColumn title={copy.handlerTitle} tip={copy.handlerTip(FIX_AT_MS / 1000)} restarts>
            <ChoiceControl<Failure>
              label={copy.failure}
              value={params.failure}
              options={FAILURES.map((value) => ({ value, label: copy.failures[value] }))}
              onChange={(failure) => restart({ failure })}
            />
          </ControlColumn>
          <ControlColumn title={copy.dlqTitle} tip={copy.dlqTip} restarts>
            <fieldset disabled={!redrive} className="min-w-0 disabled:opacity-40">
              <SwitchControl
                label={copy.moveTask}
                spec={CONFIG_NAMES.moveTask}
                checked={params.moveTask}
                onChange={(moveTask) => restart({ moveTask })}
              />
            </fieldset>
          </ControlColumn>
        </ControlColumns>
      </div>
    </section>
  );
}
