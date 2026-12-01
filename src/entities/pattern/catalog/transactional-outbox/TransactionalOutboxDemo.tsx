import { useMemo, useRef, useState } from "react";

import {
  COPY,
  stepDetail,
  type StageCopy,
} from "@/entities/pattern/catalog/transactional-outbox/copy";
import {
  crashPointsFor,
  MODES,
  outcomeTable,
  runScenario,
  stateAt,
  STEP_MS,
  type Actor,
  type CrashPoint,
  type Mode,
  type SimulationParams,
  type StepId,
} from "@/entities/pattern/catalog/transactional-outbox/simulation";
import {
  ACTOR_GLYPH,
  ACTOR_ROLE,
  ACTORS,
  activeSteps,
  crashOf,
  hopsFor,
  hopTones,
  isOutboxMode,
  orderCell,
  outboxCell,
  OUTCOME_TONE,
  packetsFor,
  restartLeft,
  STEP_HOP,
  stepsFor,
  topicCells,
  type Hop,
} from "@/entities/pattern/catalog/transactional-outbox/stage";
import { useLocale } from "@/shared/i18n/locale";
import {
  Cells,
  Diagram,
  Label,
  Lane,
  Node,
  Packet,
  StepBadge,
  ValueLabel,
} from "@/shared/sim/diagram";
import { curve, pointAt, type Point } from "@/shared/sim/geometry";
import {
  ChoiceControl,
  ControlColumn,
  ControlColumns,
  RangeControl,
  Segmented,
  SwitchControl,
} from "@/shared/sim/panel";
import { STATE, toneColor, type Tone } from "@/shared/sim/palette";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** Time the stage keeps showing the end of a run before the clock stops. */
const END_PAUSE_MS = 800;
const DEFAULT_PARAMS: SimulationParams = {
  mode: "dual-write-commit-first",
  crashAfter: "commit",
  pollIntervalMs: 1000,
  idempotentConsumer: false,
};

const seconds = (ms: number) => (ms / 1000).toFixed(1);

interface Anchor {
  readonly at: Point;
  readonly anchor: "start" | "middle" | "end";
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
  /** Step badge centre and where its name goes. */
  readonly steps: Record<StepId, { readonly badge: Point; readonly label: Anchor }>;
  readonly topic: { readonly label: Anchor; readonly cells: Point; readonly w: number };
  /** Top-left of the two DB rows; the table name, cell and state follow at these x offsets. */
  readonly rows: {
    readonly at: Point;
    readonly cellX: number;
    readonly textX: number;
    readonly gap: number;
  };
  readonly relayNote: Anchor;
  readonly delay: Anchor;
  readonly applied: { readonly at: Point; readonly size: number };
  readonly processed: Anchor;
  readonly outcome: {
    readonly at: Point;
    readonly size: number;
    readonly anchor: "start" | "middle" | "end";
  };
}

/**
 * Wide stage: the dual write runs straight across the top (service to broker), the outbox goes
 * down through the DB and the relay and back up to the broker.
 */
function wideLayout(): Layout {
  const publish = curve([452, 240], [560, 240], [600, 200], [600, 135], 14);
  const mid = pointAt(publish, 0.5);
  return {
    width: 1000,
    height: 330,
    node: { w: 140, h: 76, font: 14, glyph: 1.05 },
    nodes: {
      service: [110, 95],
      broker: [640, 95],
      consumer: [890, 95],
      db: [110, 240],
      relay: [380, 240],
    },
    lanes: {
      write: [
        [110, 135],
        [110, 200],
      ],
      direct: [
        [182, 95],
        [566, 95],
      ],
      read: [
        [182, 229],
        [308, 229],
      ],
      mark: [
        [308, 251],
        [182, 251],
      ],
      publish,
      consume: [
        [712, 95],
        [816, 95],
      ],
    },
    badgeR: 12,
    packetR: 7,
    text: 13,
    steps: {
      insert: { badge: [110, 153], label: { at: [128, 153], anchor: "start" } },
      commit: { badge: [110, 182], label: { at: [128, 182], anchor: "start" } },
      "publish-direct": { badge: [375, 95], label: { at: [375, 70], anchor: "middle" } },
      poll: { badge: [245, 229], label: { at: [245, 206], anchor: "middle" } },
      "read-log": { badge: [245, 229], label: { at: [245, 206], anchor: "middle" } },
      "mark-sent": { badge: [245, 251], label: { at: [245, 274], anchor: "middle" } },
      publish: { badge: mid, label: { at: [mid[0] + 16, mid[1] + 16], anchor: "start" } },
      "store-position": { badge: [450, 203], label: { at: [450, 180], anchor: "middle" } },
      consume: { badge: [764, 95], label: { at: [764, 70], anchor: "middle" } },
      "commit-offset": { badge: [960, 57], label: { at: [975, 33], anchor: "end" } },
    },
    topic: { label: { at: [640, 18], anchor: "middle" }, cells: [588, 30], w: 104 },
    rows: { at: [40, 298], cellX: 100, textX: 134, gap: 21 },
    relayNote: { at: [380, 298], anchor: "middle" },
    delay: { at: [616, 168], anchor: "start" },
    applied: { at: [890, 186], size: 30 },
    processed: { at: [890, 236], anchor: "middle" },
    outcome: { at: [880, 304], size: 20, anchor: "middle" },
  };
}

/** Narrow stage: one column top to bottom, the dual write bypassing on the left. */
function narrowLayout(): Layout {
  const x = 95;
  return {
    width: 400,
    height: 580,
    node: { w: 130, h: 60, font: 13, glyph: 0.85 },
    nodes: {
      service: [x, 50],
      db: [x, 165],
      relay: [x, 280],
      broker: [x, 395],
      consumer: [x, 510],
    },
    lanes: {
      write: [
        [x, 82],
        [x, 133],
      ],
      direct: [
        [29, 40],
        [12, 40],
        [12, 385],
        [27, 385],
      ],
      read: [
        [x - 13, 197],
        [x - 13, 248],
      ],
      mark: [
        [x + 13, 248],
        [x + 13, 197],
      ],
      publish: [
        [x, 312],
        [x, 363],
      ],
      consume: [
        [x, 427],
        [x, 478],
      ],
    },
    badgeR: 10,
    packetR: 6,
    text: 12,
    steps: {
      insert: { badge: [x, 97], label: { at: [x + 16, 97], anchor: "start" } },
      commit: { badge: [x, 120], label: { at: [x + 16, 120], anchor: "start" } },
      "publish-direct": { badge: [12, 222], label: { at: [24, 222], anchor: "start" } },
      poll: { badge: [x - 13, 212], label: { at: [x + 30, 212], anchor: "start" } },
      "read-log": { badge: [x - 13, 222], label: { at: [x + 30, 222], anchor: "start" } },
      "mark-sent": { badge: [x + 13, 236], label: { at: [x + 30, 236], anchor: "start" } },
      publish: { badge: [x, 338], label: { at: [x + 16, 338], anchor: "start" } },
      "store-position": { badge: [x + 65, 251], label: { at: [x + 79, 251], anchor: "start" } },
      consume: { badge: [x, 453], label: { at: [x + 16, 453], anchor: "start" } },
      "commit-offset": { badge: [x + 65, 481], label: { at: [x + 79, 481], anchor: "start" } },
    },
    topic: { label: { at: [178, 380], anchor: "start" }, cells: [178, 393], w: 96 },
    rows: { at: [178, 155], cellX: 238, textX: 266, gap: 22 },
    relayNote: { at: [178, 300], anchor: "start" },
    delay: { at: [178, 345], anchor: "start" },
    applied: { at: [300, 520], size: 24 },
    processed: { at: [300, 562], anchor: "middle" },
    outcome: { at: [300, 50], size: 18, anchor: "middle" },
  };
}

const STATUS_TONE: Record<Tone, StageStatus["tone"]> = {
  idle: "ok",
  on: "ok",
  fail: "fail",
  block: "block",
  probe: "probe",
};

export function TransactionalOutboxDemo() {
  const copy = COPY[useLocale()];
  const [params, setParams] = useState(DEFAULT_PARAMS);
  // `now` moves in whole model steps; `carry` is the part of a step played so far, which
  // only moves the packets.
  const [clock, setClock] = useState({ now: 0, carry: 0 });
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const trace = useMemo(() => runScenario(params), [params]);
  const table = useMemo(
    () => outcomeTable(params.mode, params.pollIntervalMs, params.idempotentConsumer),
    [params.mode, params.pollIntervalMs, params.idempotentConsumer],
  );
  const endAt = trace.endsAt + END_PAUSE_MS;
  const { now, carry } = clock;
  const { state } = stateAt(trace, now);
  const finished = now >= trace.endsAt;
  const crash = crashOf(trace);
  const crashed = crash !== null && now >= crash.at;

  const downActor = state.down[0];
  const status: StageStatus | null = finished
    ? { text: copy.outcomes[trace.outcome], tone: STATUS_TONE[OUTCOME_TONE[trace.outcome]] }
    : downActor
      ? { text: copy.down(copy.nodes[downActor]), tone: "fail" }
      : null;

  useStageClock(
    (ms) => {
      setClock((current) => {
        if (current.now >= endAt) return current;
        const played = current.carry + ms;
        const whole = Math.floor(played / STEP_MS) * STEP_MS;
        const next = Math.min(current.now + whole, endAt);
        return { now: next, carry: next >= endAt ? 0 : played - whole };
      });
    },
    now,
    status,
  );

  const restart = (change: Partial<SimulationParams>) => {
    setParams((current) => ({ ...current, ...change }));
    setClock({ now: 0, carry: 0 });
  };

  const L = narrow ? narrowLayout() : wideLayout();
  const outboxMode = isOutboxMode(params.mode);
  const used = new Set(hopsFor(params.mode));
  const steps = stepsFor(params.mode);
  const packets = packetsFor(trace, now + carry);
  const laneTones = hopTones(packets);
  const active = activeSteps(trace, now + carry);
  const order = orderCell(state);
  const outbox = outboxCell(state);
  const appliedTone: Tone =
    state.applied > 1 || (state.applied > 0 && state.order === "rolled-back")
      ? "fail"
      : state.applied === 1
        ? "on"
        : "idle";

  const stepTone = (step: StepId): Tone => {
    const running = active.find((item) => item.step === step);
    if (running) return running.tone;
    return crashed && params.crashAfter === step ? "fail" : "idle";
  };

  const allHops = Object.keys(L.lanes) as Hop[];

  return (
    <section aria-label={copy.title} className="grid w-full gap-4 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[1000px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* Wires; the ones this mode doesn't use are faded */}
          {allHops.map((hop) => (
            <g key={hop} opacity={used.has(hop) ? 1 : 0.25}>
              <Lane points={L.lanes[hop]} tone={laneTones[hop] ?? "idle"} weight={1.8} />
            </g>
          ))}

          {/* Components */}
          {ACTORS.map((actor) => {
            const [x, y] = L.nodes[actor];
            const down = state.down.includes(actor);
            const left = restartLeft(trace, state, actor, now);
            const consumerTone =
              actor === "consumer" && appliedTone === "fail" ? "fail" : undefined;
            return (
              <g key={actor} opacity={actor === "relay" && !outboxMode ? 0.3 : 1}>
                <Node
                  x={x}
                  y={y}
                  w={L.node.w}
                  h={L.node.h}
                  role={ACTOR_ROLE[actor]}
                  glyph={ACTOR_GLYPH[actor]}
                  label={copy.nodes[actor]}
                  tone={down ? "fail" : consumerTone}
                  fontSize={L.node.font}
                  glyphScale={L.node.glyph}
                  {...(left === null ? {} : { countdown: left })}
                />
              </g>
            );
          })}

          {/* Messages in flight */}
          {packets.map((packet) => (
            <Packet
              key={packet.id}
              points={L.lanes[packet.hop]}
              t={packet.t}
              tone={packet.tone}
              r={L.packetR}
            />
          ))}

          {/* Numbered steps of this mode; the crash point carries a red ring until it fires */}
          {steps.map((step, index) => {
            const spot = L.steps[step];
            const tone = stepTone(step);
            const lit = tone !== "idle";
            const hop = STEP_HOP[step];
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
                  mono={hop === "write" || step === "mark-sent"}
                >
                  {copy.steps[step]}
                </Label>
              </g>
            );
          })}

          {/* DB rows */}
          <TableRow
            L={L}
            line={0}
            name="orders"
            cell={order}
            text={
              state.order === "pending"
                ? copy.rows.pending
                : state.order === "committed"
                  ? copy.rows.committed
                  : state.order === "rolled-back"
                    ? copy.rows.rolledBack
                    : ""
            }
          />
          {outboxMode ? (
            <TableRow
              L={L}
              line={1}
              name="outbox"
              cell={outbox}
              text={
                state.outbox === "pending"
                  ? copy.rows.pending
                  : state.outbox === "rolled-back"
                    ? copy.rows.rolledBack
                    : state.outbox === "none"
                      ? ""
                      : params.mode === "outbox-polling"
                        ? copy.rows.sentAt(state.outbox === "sent")
                        : copy.rows.committed
              }
            />
          ) : null}

          {/* Relay setting */}
          {outboxMode ? (
            <Label
              x={L.relayNote.at[0]}
              y={L.relayNote.at[1]}
              anchor={L.relayNote.anchor}
              size={L.text - 1}
              tone={params.mode === "outbox-cdc" && state.relayDone ? "on" : "idle"}
              mono
            >
              {params.mode === "outbox-polling"
                ? `pollIntervalMs ${params.pollIntervalMs}`
                : copy.lsn(state.relayDone)}
            </Label>
          ) : null}

          {/* Topic copies above the broker */}
          <Label
            x={L.topic.label.at[0]}
            y={L.topic.label.at[1]}
            anchor={L.topic.label.anchor}
            size={L.text - 1}
            mono
          >
            outbox.event.order
          </Label>
          <Cells
            x={L.topic.cells[0]}
            y={L.topic.cells[1]}
            w={L.topic.w}
            h={narrow ? 12 : 14}
            slots={3}
            gap={3}
            tones={topicCells(state)}
          />
          {trace.publishDelayMs !== undefined && state.topic > 0 && outboxMode ? (
            <Label
              x={L.delay.at[0]}
              y={L.delay.at[1]}
              anchor={L.delay.anchor}
              size={L.text - 1}
              weight={500}
              mono
            >
              {copy.afterCommit(seconds(trace.publishDelayMs))}
            </Label>
          ) : null}

          {/* Consumer */}
          <ValueLabel
            x={L.applied.at[0]}
            y={L.applied.at[1]}
            size={L.applied.size}
            captionSize={L.text}
            caption={copy.applied}
            value={state.applied}
            tone={appliedTone}
            sub={copy.offset(state.consumerOffset)}
          />
          {params.idempotentConsumer ? (
            <Label
              x={L.processed.at[0]}
              y={L.processed.at[1]}
              anchor={L.processed.anchor}
              size={L.text - 1}
              tone={state.processedIds > 0 ? "on" : "idle"}
              mono
            >
              {`processed_messages ${state.processedIds > 0 ? "m-1" : "{}"}`}
            </Label>
          ) : null}

          {/* Outcome once the run has ended */}
          <g data-outcome={finished ? trace.outcome : "running"}>
            {finished ? <title>{copy.outcomeTip[trace.outcome]}</title> : null}
            <ValueLabel
              x={L.outcome.at[0]}
              y={L.outcome.at[1]}
              size={L.outcome.size}
              captionSize={L.text}
              anchor={L.outcome.anchor}
              caption={copy.outcome}
              value={finished ? copy.outcomes[trace.outcome] : "-"}
              tone={finished ? OUTCOME_TONE[trace.outcome] : "idle"}
            />
          </g>
        </Diagram>
      </div>

      <div className="border-t border-slate-300/70 px-2 pt-4 sm:px-4">
        <ControlColumns template="minmax(0, 1.2fr) minmax(0, 1.3fr) minmax(0, 0.7fr)">
          <ControlColumn title={copy.producerTitle} tip={copy.producerTip} restarts>
            <ChoiceControl<Mode>
              label={copy.mode}
              value={params.mode}
              options={MODES.map((value) => ({ value, label: copy.modes[value] }))}
              onChange={(mode) =>
                restart({
                  mode,
                  // Keep the crash point when the new mode has the same step.
                  ...(crashPointsFor(mode).includes(params.crashAfter)
                    ? {}
                    : { crashAfter: "none" }),
                })
              }
            />
            <fieldset
              disabled={params.mode !== "outbox-polling"}
              className="min-w-0 disabled:opacity-40"
            >
              <RangeControl
                label={copy.pollInterval}
                param="pollIntervalMs"
                value={params.pollIntervalMs}
                min={500}
                max={3000}
                step={500}
                format={(value) => `${seconds(value)}s`}
                onChange={(value) => restart({ pollIntervalMs: value })}
              />
            </fieldset>
          </ControlColumn>
          <ControlColumn title={copy.crashTitle} tip={copy.crashTip} restarts>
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
                  {params.crashAfter === "commit" ? null : (
                    <span
                      className="min-w-0 truncate font-mono text-[11px] text-slate-400"
                      translate="no"
                    >
                      {stepDetail(copy, params.crashAfter, outboxMode)}
                    </span>
                  )}
                </>
              )}
            </span>
          </ControlColumn>
          <ControlColumn title={copy.consumerTitle} restarts>
            <SwitchControl
              label={copy.idempotent}
              spec="processed_messages"
              checked={params.idempotentConsumer}
              onChange={(idempotentConsumer) => restart({ idempotentConsumer })}
            />
          </ControlColumn>
        </ControlColumns>
      </div>
    </section>
  );
}

/** One DB row: table name, a cell for the row (dashed while uncommitted) and its state. */
function TableRow({
  L,
  line,
  name,
  cell,
  text,
}: {
  readonly L: Layout;
  readonly line: number;
  readonly name: string;
  readonly cell: { readonly tone: Tone | null; readonly dashed: boolean };
  readonly text: string;
}) {
  const y = L.rows.at[1] + line * L.rows.gap;
  const size = L.text - 1;
  return (
    <g>
      <Label x={L.rows.at[0]} y={y} anchor="start" size={size} weight={600} tone="on" mono>
        {name}
      </Label>
      <Cells
        x={L.rows.cellX}
        y={y - 6}
        w={24}
        h={12}
        slots={1}
        dashed={cell.dashed}
        tones={cell.tone ? [cell.tone] : []}
      />
      <Label
        x={L.rows.textX}
        y={y}
        anchor="start"
        size={size}
        tone={cell.tone === "block" ? "block" : "idle"}
        mono
      >
        {text}
      </Label>
    </g>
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
    const outcome = outcomes.find((row) => row.crashAfter === point)?.outcome ?? "consistent";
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
    <Segmented<CrashPoint>
      label={copy.crashTitle}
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
        ...steps.map((step, index) => ({
          value: step,
          label: (
            <span className="inline-flex items-center gap-1.5 font-mono" title={copy.steps[step]}>
              {index + 1}
              {dot(step)}
            </span>
          ),
        })),
      ]}
      onChange={onChange}
    />
  );
}
