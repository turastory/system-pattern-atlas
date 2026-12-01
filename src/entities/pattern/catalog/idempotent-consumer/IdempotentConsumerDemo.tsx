import { useMemo, useRef, useState } from "react";

import { COPY, type StageCopy } from "@/entities/pattern/catalog/idempotent-consumer/copy";
import {
  CONFIG_NAMES,
  crashPointsFor,
  DEFAULT_PARAMS,
  EXPECTED_BALANCE,
  MESSAGES,
  MODES,
  outcomeTable,
  runScenario,
  stateAt,
  type CrashPoint,
  type Mode,
  type SimulationParams,
  type StepId,
} from "@/entities/pattern/catalog/idempotent-consumer/simulation";
import {
  activeSteps,
  balanceTone,
  crashOf,
  deliveriesOf,
  deliveryCell,
  DELIVERY_SLOTS,
  hitIds,
  hopTones,
  OUTCOME_TONE,
  restartLeft,
  stepsFor,
  usesRecord,
  type Hop,
} from "@/entities/pattern/catalog/idempotent-consumer/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet, StepBadge, ValueLabel } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LogStrip, type LogCell } from "@/shared/sim/logstrip";
import { ChoiceControl, ControlColumn, ControlColumns, RangeControl } from "@/shared/sim/panel";
import { INK, STATE, toneColor, type Tone } from "@/shared/sim/palette";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** Time the stage keeps showing the end of a run before the clock stops. */
const END_PAUSE_MS = 800;

type Actor = "broker" | "consumer" | "db";

interface Anchor {
  readonly at: Point;
  readonly anchor: "start" | "middle" | "end";
}

/** A strip's top-left, width and cell height, with its title above. */
interface StripSpot {
  readonly title: Anchor;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Positions for one diagram size. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly node: {
    readonly w: number;
    readonly h: number;
    readonly font: number;
    readonly glyph: number;
  };
  readonly nodes: Record<Actor, Point>;
  readonly lanes: Record<Hop, readonly Point[]>;
  readonly badgeR: number;
  readonly packetR: number;
  readonly text: number;
  readonly steps: Record<StepId, { readonly badge: Point; readonly label: Anchor }>;
  readonly partition: StripSpot;
  readonly deliveries: StripSpot;
  readonly processed: StripSpot;
  readonly balance: { readonly at: Point; readonly size: number };
  /** Transaction brackets: x of the bracket line and the y ranges of the two DB rows. */
  readonly tx: {
    readonly x: number;
    readonly balance: readonly [number, number];
    readonly processed: readonly [number, number];
    /** Bracket name beside its middle (wide) or at its top (narrow), ending at this x. */
    readonly labelX: number;
    readonly labelAtTop: boolean;
  };
}

/** Wide stage: broker, consumer and DB in a row; the DB's two tables at the right. */
function wideLayout(): Layout {
  return {
    width: 1000,
    height: 282,
    node: { w: 140, h: 76, font: 14, glyph: 1.05 },
    nodes: { broker: [120, 150], consumer: [420, 150], db: [690, 150] },
    lanes: {
      receive: [
        [192, 132],
        [348, 132],
      ],
      ack: [
        [348, 168],
        [192, 168],
      ],
      apply: [
        [492, 132],
        [618, 132],
      ],
      record: [
        [492, 168],
        [618, 168],
      ],
    },
    badgeR: 12,
    packetR: 7,
    text: 13,
    steps: {
      receive: { badge: [270, 132], label: { at: [270, 106], anchor: "middle" } },
      ack: { badge: [270, 168], label: { at: [270, 195], anchor: "middle" } },
      apply: { badge: [555, 132], label: { at: [555, 106], anchor: "middle" } },
      record: { badge: [555, 168], label: { at: [555, 195], anchor: "middle" } },
    },
    partition: { title: { at: [120, 22], anchor: "middle" }, x: 50, y: 34, w: 140, h: 24 },
    deliveries: { title: { at: [420, 214], anchor: "middle" }, x: 350, y: 226, w: 140, h: 24 },
    processed: { title: { at: [830, 206], anchor: "start" }, x: 830, y: 218, w: 150, h: 24 },
    balance: { at: [830, 128], size: 44 },
    tx: {
      x: 812,
      balance: [84, 176],
      processed: [192, 248],
      labelX: 804,
      labelAtTop: false,
    },
  };
}

/** Narrow stage: one column top to bottom, each part's strip or table to its right. */
function narrowLayout(): Layout {
  const x = 80;
  return {
    width: 400,
    height: 392,
    node: { w: 110, h: 56, font: 12, glyph: 0.8 },
    nodes: { broker: [x, 70], consumer: [x, 210], db: [x, 350] },
    lanes: {
      receive: [
        [x - 12, 100],
        [x - 12, 180],
      ],
      ack: [
        [x + 12, 180],
        [x + 12, 100],
      ],
      apply: [
        [x - 12, 240],
        [x - 12, 320],
      ],
      record: [
        [x + 12, 240],
        [x + 12, 320],
      ],
    },
    badgeR: 10,
    packetR: 5.5,
    text: 12,
    steps: {
      receive: { badge: [x - 12, 140], label: { at: [x - 28, 140], anchor: "end" } },
      ack: { badge: [x + 12, 140], label: { at: [x + 28, 140], anchor: "start" } },
      apply: { badge: [x - 12, 280], label: { at: [x - 28, 280], anchor: "end" } },
      record: { badge: [x + 12, 280], label: { at: [x + 28, 280], anchor: "start" } },
    },
    partition: { title: { at: [176, 30], anchor: "start" }, x: 176, y: 42, w: 150, h: 22 },
    deliveries: { title: { at: [176, 176], anchor: "start" }, x: 176, y: 188, w: 160, h: 22 },
    processed: { title: { at: [196, 344], anchor: "start" }, x: 196, y: 355, w: 140, h: 22 },
    balance: { at: [196, 292], size: 30 },
    tx: {
      x: 182,
      balance: [254, 328],
      processed: [336, 380],
      labelX: 176,
      labelAtTop: true,
    },
  };
}

const ACTOR_GLYPH = { broker: "queue", consumer: "worker", db: "database" } as const;
const ACTOR_ROLE = { broker: "queue", consumer: "worker", db: "store" } as const;

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
const points = (cents: number) => String(cents);

export function IdempotentConsumerDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState<SimulationParams>(DEFAULT_PARAMS);
  const [now, setNow] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const trace = useMemo(() => runScenario(params), [params]);
  const deliveries = useMemo(() => deliveriesOf(trace), [trace]);
  const table = useMemo(
    () =>
      outcomeTable({
        mode: params.mode,
        crashOnMessage: params.crashOnMessage,
        redeliveryMs: params.redeliveryMs,
        retentionMs: params.retentionMs,
      }),
    [params.mode, params.crashOnMessage, params.redeliveryMs, params.retentionMs],
  );
  const endAt = trace.endsAt + END_PAUSE_MS;
  const { state } = stateAt(trace, now);
  const finished = now >= trace.endsAt;
  const crash = crashOf(trace);
  const crashed = crash !== null && now >= crash.at;

  const status: StageStatus | null = finished
    ? {
        text: copy.outcomes[trace.outcome],
        tone: trace.outcome === "applied-twice" ? "fail" : "ok",
      }
    : state.down
      ? { text: copy.down, tone: "fail" }
      : null;

  // The model is a fixed schedule queried at any time, so the clock moves continuously.
  useStageClock((ms) => setNow((current) => Math.min(current + ms, endAt)), now, status);

  const restart = (change: Partial<SimulationParams>) => {
    setParams((current) => ({ ...current, ...change }));
    setNow(0);
  };

  const L = narrow ? narrowLayout() : wideLayout();
  const mode = params.mode;
  const recorded = usesRecord(mode);
  const steps = stepsFor(mode);
  const active = activeSteps(trace, now);
  const laneTones = hopTones(active);
  const hits = hitIds(trace, now);
  const left = restartLeft(trace, now);
  const twice = state.applied.some((count) => count > 1);

  /** The tone of a step while it runs; idle otherwise. */
  const runningTone = (step: StepId): Tone =>
    active.find((item) => item.step === step)?.tone ?? "idle";
  const stepTone = (step: StepId): Tone => {
    const running = runningTone(step);
    if (running !== "idle") return running;
    return crashed && params.crashAfter === step ? "fail" : "idle";
  };

  const partitionCells: LogCell[] = MESSAGES.map((message) => ({
    tone: "on",
    text: message.id,
  }));
  const deliveryCells: LogCell[] = [];
  const deliveryLabels: string[] = [];
  for (const delivery of deliveries) {
    if (now < delivery.receivedAt) break;
    const cell = deliveryCell(delivery, now);
    deliveryCells.push({ tone: cell.tone, text: delivery.id, dashed: cell.dashed });
    deliveryLabels.push(
      cell.effect === null ? "" : cell.effect === 0 ? copy.skip : `+${points(cell.effect)}`,
    );
  }
  const processedCells: (LogCell | undefined)[] = MESSAGES.map((message) =>
    state.processed.includes(message.id)
      ? { tone: hits.has(message.id) ? "block" : "on", text: message.id }
      : undefined,
  );

  /** Brackets for the transactions that write the DB, lit while their step runs. */
  const brackets: { key: string; from: number; to: number; name: string; tone: Tone }[] =
    mode === "dedup-table"
      ? [
          {
            key: "one",
            from: L.tx.balance[0],
            to: L.tx.processed[1],
            name: "tx",
            tone: runningTone("apply"),
          },
        ]
      : mode === "dedup-after-commit"
        ? [
            {
              key: "one",
              from: L.tx.balance[0],
              to: L.tx.balance[1],
              name: "tx 1",
              tone: runningTone("apply"),
            },
            {
              key: "two",
              from: L.tx.processed[0],
              to: L.tx.processed[1],
              name: "tx 2",
              tone: runningTone("record"),
            },
          ]
        : [
            {
              key: "one",
              from: L.tx.balance[0],
              to: L.tx.balance[1],
              name: "tx",
              tone: runningTone("apply"),
            },
          ];

  const allHops = Object.keys(L.lanes) as Hop[];
  const actors = Object.keys(L.nodes) as Actor[];

  return (
    <section aria-label={copy.title} className="grid w-full gap-4 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[1000px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Wires; the second transaction's wire only in "record after commit" */}
          {allHops.map((hop) => (
            <g key={hop} opacity={hop === "record" && mode !== "dedup-after-commit" ? 0.22 : 1}>
              <Lane points={L.lanes[hop]} tone={laneTones[hop] ?? "idle"} weight={1.8} />
            </g>
          ))}

          {/* Components */}
          {actors.map((actor) => {
            const [x, y] = L.nodes[actor];
            const down = actor === "consumer" && state.down;
            return (
              <Node
                key={actor}
                x={x}
                y={y}
                w={L.node.w}
                h={L.node.h}
                role={ACTOR_ROLE[actor]}
                glyph={ACTOR_GLYPH[actor]}
                label={copy[actor]}
                tone={down ? "fail" : actor === "db" && twice ? "fail" : undefined}
                fontSize={L.node.font}
                glyphScale={L.node.glyph}
                {...(actor === "consumer" && left !== null ? { countdown: left } : {})}
              />
            );
          })}

          {/* Messages and writes in flight */}
          {active.map((item) => (
            <Packet
              key={item.id}
              points={L.lanes[item.step]}
              t={item.t}
              tone={item.tone}
              r={L.packetR}
            />
          ))}

          {/* Numbered steps of this mode; the crash point carries a red ring until it fires */}
          {steps.map((step, index) => {
            const spot = L.steps[step];
            const tone = stepTone(step);
            const lit = tone !== "idle";
            const armed = params.crashAfter === step && !crashed;
            return (
              <g key={step}>
                {armed ? (
                  <circle
                    cx={spot.badge[0]}
                    cy={spot.badge[1]}
                    r={L.badgeR + 3.5}
                    fill="none"
                    stroke={STATE.fail.strong}
                    strokeWidth={1.6}
                    strokeDasharray="3 2"
                  />
                ) : null}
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
                  weight={lit ? 600 : 500}
                  tone={lit ? tone : "idle"}
                  mono={step === "ack"}
                >
                  {copy.steps[step]}
                </Label>
              </g>
            );
          })}

          {/* The partition and the committed offset the broker resumes from */}
          <Label
            x={L.partition.title.at[0]}
            y={L.partition.title.at[1]}
            anchor={L.partition.title.anchor}
            size={L.text - 1}
            weight={600}
            tone="on"
            mono
          >
            {copy.partition}
          </Label>
          <LogStrip
            x={L.partition.x}
            y={L.partition.y}
            w={L.partition.w}
            h={L.partition.h}
            slots={MESSAGES.length}
            cells={partitionCells}
            labels={MESSAGES.map((message) => `+${points(message.amountCents)}`)}
            markers={[
              {
                at: state.committedOffset,
                side: "below",
                tone: "on",
                label: copy.offset(state.committedOffset),
                title: copy.committedTip,
              },
            ]}
            gap={3}
            textSize={L.text - 1}
            labelSize={L.text - 2}
          />

          {/* What the consumer received, in order, and what each copy changed */}
          <Label
            x={L.deliveries.title.at[0]}
            y={L.deliveries.title.at[1]}
            anchor={L.deliveries.title.anchor}
            size={L.text - 1}
            weight={600}
            tone="on"
          >
            {copy.deliveries}
          </Label>
          <LogStrip
            x={L.deliveries.x}
            y={L.deliveries.y}
            w={L.deliveries.w}
            h={L.deliveries.h}
            slots={DELIVERY_SLOTS}
            cells={deliveryCells}
            labels={deliveryLabels}
            gap={3}
            textSize={L.text - 1}
            labelSize={L.text - 2}
          />

          {/* Transactions on the DB */}
          {brackets.map((bracket) => {
            const color = bracket.tone === "idle" ? INK : toneColor(bracket.tone);
            const labelY = L.tx.labelAtTop ? bracket.from + 6 : (bracket.from + bracket.to) / 2;
            return (
              <g key={bracket.key} data-tx={bracket.name}>
                <path
                  d={`M${L.tx.x + 7} ${bracket.from}H${L.tx.x}V${bracket.to}H${L.tx.x + 7}`}
                  fill="none"
                  stroke={color}
                  strokeWidth={bracket.tone === "idle" ? 1.2 : 2}
                />
                <Label
                  x={L.tx.labelX}
                  y={labelY}
                  anchor="end"
                  size={L.text - 2}
                  weight={600}
                  tone={bracket.tone === "idle" ? "idle" : bracket.tone}
                  mono
                >
                  {bracket.name}
                </Label>
              </g>
            );
          })}

          {/* accounts: the balance, the value that shows a second effect */}
          <g data-outcome={finished ? trace.outcome : "running"}>
            {finished ? <title>{copy.outcomeTip[trace.outcome]}</title> : null}
            {/* The caption sits a little higher than ValueLabel's own, clear of the big digits */}
            <Label
              x={L.balance.at[0]}
              y={L.balance.at[1] - L.balance.size * 0.62 - L.text * 0.7 - 3}
              anchor="start"
              size={L.text}
            >
              {copy.balance}
            </Label>
            <ValueLabel
              x={L.balance.at[0]}
              y={L.balance.at[1]}
              anchor="start"
              size={L.balance.size}
              captionSize={L.text}
              value={points(state.balanceCents)}
              tone={balanceTone(state)}
              sub={
                mode === "conditional-update"
                  ? copy.version(state.version)
                  : copy.expected(EXPECTED_BALANCE)
              }
            />
          </g>

          {/* processed_messages: ids recorded, gone once purged */}
          <g opacity={recorded ? 1 : 0.35}>
            <Label
              x={L.processed.title.at[0]}
              y={L.processed.title.at[1]}
              anchor={L.processed.title.anchor}
              size={L.text - 1}
              weight={600}
              tone="on"
              mono
            >
              {recorded ? "processed_messages" : `processed_messages ${copy.unused}`}
            </Label>
            <LogStrip
              x={L.processed.x}
              y={L.processed.y}
              w={L.processed.w}
              h={L.processed.h}
              slots={MESSAGES.length}
              cells={recorded ? processedCells : []}
              gap={3}
              textSize={L.text - 1}
            />
          </g>
        </Diagram>
      </div>

      <div className="border-t border-slate-300/70 px-2 pt-4 sm:px-4">
        <ControlColumns template="minmax(0, 1.2fr) minmax(0, 1.2fr) minmax(0, 0.8fr)">
          <ControlColumn title={copy.consumerTitle} tip={copy.consumerTip} restarts>
            <ChoiceControl<Mode>
              label={copy.mode}
              param={CONFIG_NAMES.mode}
              value={mode}
              options={MODES.map((value) => ({ value, label: copy.modes[value] }))}
              onChange={(next) =>
                restart({
                  mode: next,
                  // Keep the crash point when the new mode has the same step.
                  ...(crashPointsFor(next).includes(params.crashAfter)
                    ? {}
                    : { crashAfter: "apply" }),
                })
              }
            />
            <fieldset disabled={!recorded} className="min-w-0 disabled:opacity-40">
              <RangeControl
                label={copy.retention}
                param={CONFIG_NAMES.retentionMs}
                tip={copy.retentionTip}
                value={params.retentionMs}
                min={1000}
                max={10_000}
                step={500}
                format={seconds}
                onChange={(retentionMs) => restart({ retentionMs })}
              />
            </fieldset>
          </ControlColumn>
          <ControlColumn title={copy.faultTitle} tip={copy.faultTip} restarts>
            <CrashPicker
              copy={copy}
              steps={steps}
              value={params.crashAfter}
              outcomes={table}
              onChange={(crashAfter) => restart({ crashAfter })}
            />
            <span className="flex min-w-0 items-baseline gap-2 text-[13px] leading-tight">
              {params.crashAfter === "none" ? (
                <span className="font-medium">{copy.noCrash}</span>
              ) : (
                <>
                  <span className="whitespace-nowrap font-medium">
                    <span className="font-mono">{steps.indexOf(params.crashAfter) + 1}</span>{" "}
                    {copy.steps[params.crashAfter]}
                  </span>
                  <span
                    className="min-w-0 truncate font-mono text-[11px] text-slate-400"
                    translate="no"
                  >
                    {copy.stepDetail[params.crashAfter](mode)}
                  </span>
                </>
              )}
            </span>
            <fieldset
              disabled={params.crashAfter === "none"}
              className="min-w-0 disabled:opacity-40"
            >
              <ChoiceControl<number>
                label={copy.onMessage}
                value={params.crashOnMessage}
                options={MESSAGES.map((message, index) => ({
                  value: index + 1,
                  label: <span className="font-mono">{message.id}</span>,
                }))}
                onChange={(crashOnMessage) => restart({ crashOnMessage })}
              />
            </fieldset>
          </ControlColumn>
          <ControlColumn title={copy.broker} restarts>
            <fieldset
              disabled={params.crashAfter === "none"}
              className="min-w-0 disabled:opacity-40"
            >
              <RangeControl
                label={copy.redelivery}
                param={CONFIG_NAMES.redeliveryMs}
                tip={copy.redeliveryTip}
                value={params.redeliveryMs}
                min={400}
                max={4000}
                step={200}
                format={seconds}
                onChange={(redeliveryMs) => restart({ redeliveryMs })}
              />
            </fieldset>
          </ControlColumn>
        </ControlColumns>
      </div>
    </section>
  );
}

/** Crash points as numbered buttons matching the badges, each with a dot in its outcome's tone. */
function CrashPicker({
  copy,
  steps,
  value,
  outcomes,
  onChange,
}: {
  readonly copy: StageCopy;
  readonly steps: readonly StepId[];
  readonly value: CrashPoint;
  readonly outcomes: ReturnType<typeof outcomeTable>;
  readonly onChange: (value: CrashPoint) => void;
}) {
  const dot = (point: CrashPoint) => {
    const outcome = outcomes.find((row) => row.crashAfter === point)?.outcome ?? "applied-once";
    return (
      <span title={copy.outcomes[outcome]} className="inline-flex items-center gap-1">
        <span
          aria-hidden="true"
          className="inline-block size-1.5 rounded-full"
          style={{ backgroundColor: toneColor(OUTCOME_TONE[outcome]) }}
        />
        <span className="sr-only">{copy.outcomes[outcome]}</span>
      </span>
    );
  };
  return (
    <ChoiceControl<CrashPoint>
      label={copy.crashAfter}
      param={CONFIG_NAMES.crashAfter}
      value={value}
      options={[
        {
          value: "none",
          label: (
            <span className="inline-flex items-center gap-1.5">
              {copy.crashNone}
              {dot("none")}
            </span>
          ),
        },
        ...steps.flatMap((step, index) =>
          step === "receive"
            ? []
            : [
                {
                  value: step as CrashPoint,
                  label: (
                    <span
                      className="inline-flex items-center gap-1.5 font-mono"
                      title={copy.steps[step]}
                    >
                      {index + 1}
                      {dot(step as CrashPoint)}
                    </span>
                  ),
                },
              ],
        ),
      ]}
      onChange={onChange}
    />
  );
}
