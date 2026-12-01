import { useMemo, useRef, useState } from "react";

import { COPY, type StageCopy } from "@/entities/pattern/catalog/delivery-semantics/copy";
import {
  COMMIT_MODES,
  CONFIG_NAMES,
  consumerOutcomeTable,
  GAP_CRASH,
  ORDERS,
  PRODUCER_ID,
  runConsumer,
  runProducer,
  stateAt,
  type CommitMode,
  type ConsumerParams,
  type CrashPoint,
  type ProducerParams,
} from "@/entities/pattern/catalog/delivery-semantics/simulation";
import {
  ackWaitLeft,
  activeConsumerHops,
  activeProducerHops,
  countTone,
  crashOf,
  CRASH_ORDER,
  crashOrderCounts,
  crashStepNumber,
  droppedNow,
  emailCells,
  hopTones,
  loggedCount,
  OUTPUT_SLOTS,
  outcomeStatus,
  partitionCells,
  partitionSequences,
  PARTITION_SLOTS,
  receiptCells,
  receiptLabels,
  RESENT_RECORD,
  restartLeft,
  stableOffset,
  stepsFor,
  type ConsumerHop,
  type ConsumerStep,
  type ProducerHop,
} from "@/entities/pattern/catalog/delivery-semantics/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet, StepBadge, ValueLabel } from "@/shared/sim/diagram";
import { pointAt, type Point } from "@/shared/sim/geometry";
import { LogStrip } from "@/shared/sim/logstrip";
import { ChoiceControl, ControlColumn, ControlColumns, SwitchControl } from "@/shared/sim/panel";
import { GRID, INK, STATE, toneColor, type Tone } from "@/shared/sim/palette";
import { useStageClock, type StageStatus } from "@/shared/sim/transport";
import { useStageWidth } from "@/shared/sim/useStageWidth";

/** Time the stage keeps showing the end of a run before the clock stops. */
const END_PAUSE_MS = 800;

type Actor = "orders" | "receipts" | "consumer" | "mail" | "broker" | "producer";
type Hop = ConsumerHop | ProducerHop;

interface Anchor {
  readonly at: Point;
  readonly anchor: "start" | "middle" | "end";
}

interface Box {
  readonly w: number;
  readonly h: number;
}

/** A strip's top-left, width and cell height. */
interface StripSpot {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface ValueSpot {
  readonly at: Point;
  readonly anchor: "start" | "middle" | "end";
}

/** Positions for one diagram size. */
interface Layout {
  readonly width: number;
  readonly height: number;
  readonly font: number;
  readonly glyph: number;
  readonly nodes: Record<Actor, Point>;
  readonly sizes: Record<Actor, Box>;
  readonly lanes: Record<Hop, readonly Point[]>;
  readonly badgeR: number;
  readonly packetR: number;
  readonly text: number;
  readonly badges: Record<Hop, { readonly at: Point; readonly label: Anchor }>;
  readonly strips: Record<"orders" | "receipts" | "emails" | "partition", StripSpot>;
  readonly values: Record<"receipts" | "emails" | "logged", ValueSpot>;
  readonly valueSize: number;
  readonly captionSize: number;
  /** The Kafka transaction's outline around the input topic and the output topic. */
  readonly scope: {
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
    readonly title: Point;
    readonly id: Point;
  };
  /** request.timeout.ms and the producer id beside the producer. */
  readonly producerNotes: { readonly timeout: Anchor; readonly pid: Anchor };
  /** A faint rule between the consumer part and the producer part. */
  readonly divider: readonly [Point, Point];
}

/** Wide stage: Kafka at the left, the consumer and mail at the right; the producer below. */
function wideLayout(): Layout {
  const topic = { w: 104, h: 60 };
  return {
    width: 1000,
    height: 400,
    font: 14,
    glyph: 1,
    nodes: {
      orders: [370, 80],
      receipts: [370, 210],
      consumer: [640, 80],
      mail: [880, 80],
      broker: [370, 340],
      producer: [640, 340],
    },
    sizes: {
      orders: topic,
      receipts: topic,
      consumer: { w: 130, h: 76 },
      mail: { w: 110, h: 60 },
      broker: { w: 104, h: 56 },
      producer: { w: 130, h: 60 },
    },
    lanes: {
      poll: [
        [422, 68],
        [575, 68],
      ],
      commit: [
        [575, 94],
        [422, 94],
      ],
      receipt: [
        [592, 118],
        [592, 210],
        [422, 210],
      ],
      email: [
        [705, 80],
        [825, 80],
      ],
      send: [
        [575, 328],
        [422, 328],
      ],
      ack: [
        [422, 352],
        [575, 352],
      ],
    },
    badgeR: 12,
    packetR: 7,
    text: 13,
    badges: {
      poll: { at: [505, 68], label: { at: [505, 44], anchor: "middle" } },
      commit: { at: [505, 94], label: { at: [505, 134], anchor: "middle" } },
      receipt: { at: [530, 210], label: { at: [530, 186], anchor: "middle" } },
      email: { at: [765, 80], label: { at: [765, 56], anchor: "middle" } },
      send: { at: [500, 328], label: { at: [500, 304], anchor: "middle" } },
      ack: { at: [500, 352], label: { at: [500, 378], anchor: "middle" } },
    },
    strips: {
      orders: { x: 40, y: 68, w: 150, h: 24 },
      receipts: { x: 40, y: 198, w: 150, h: 24 },
      emails: { x: 805, y: 140, w: 150, h: 24 },
      partition: { x: 40, y: 328, w: 150, h: 24 },
    },
    values: {
      receipts: { at: [212, 210], anchor: "start" },
      emails: { at: [880, 222], anchor: "middle" },
      logged: { at: [212, 340], anchor: "start" },
    },
    valueSize: 34,
    captionSize: 12,
    scope: { x: 6, y: 16, w: 426, h: 246, title: [20, 34], id: [420, 34] },
    producerNotes: {
      timeout: { at: [724, 330], anchor: "start" },
      pid: { at: [724, 352], anchor: "start" },
    },
    divider: [
      [16, 284],
      [984, 284],
    ],
  };
}

/** Narrow stage: both topics side by side in the Kafka box, the consumer and mail under them. */
function narrowLayout(): Layout {
  const topic = { w: 104, h: 50 };
  return {
    width: 400,
    height: 590,
    font: 12,
    glyph: 0.8,
    nodes: {
      orders: [97, 136],
      receipts: [303, 136],
      consumer: [97, 262],
      mail: [97, 380],
      broker: [97, 480],
      producer: [303, 480],
    },
    sizes: {
      orders: topic,
      receipts: topic,
      consumer: { w: 110, h: 56 },
      mail: { w: 110, h: 52 },
      broker: { w: 104, h: 50 },
      producer: { w: 110, h: 52 },
    },
    lanes: {
      poll: [
        [85, 161],
        [85, 234],
      ],
      commit: [
        [109, 234],
        [109, 161],
      ],
      receipt: [
        [152, 262],
        [303, 262],
        [303, 161],
      ],
      email: [
        [97, 290],
        [97, 354],
      ],
      send: [
        [248, 468],
        [149, 468],
      ],
      ack: [
        [149, 492],
        [248, 492],
      ],
    },
    badgeR: 10,
    packetR: 5.5,
    text: 12,
    badges: {
      poll: { at: [85, 210], label: { at: [69, 210], anchor: "end" } },
      commit: { at: [109, 210], label: { at: [125, 210], anchor: "start" } },
      receipt: { at: [230, 262], label: { at: [230, 240], anchor: "middle" } },
      email: { at: [97, 322], label: { at: [113, 322], anchor: "start" } },
      send: { at: [198, 468], label: { at: [198, 448], anchor: "middle" } },
      ack: { at: [198, 492], label: { at: [198, 514], anchor: "middle" } },
    },
    strips: {
      orders: { x: 34, y: 44, w: 138, h: 22 },
      receipts: { x: 228, y: 44, w: 150, h: 22 },
      emails: { x: 172, y: 368, w: 132, h: 22 },
      partition: { x: 16, y: 550, w: 134, h: 22 },
    },
    values: {
      receipts: { at: [200, 136], anchor: "middle" },
      emails: { at: [396, 380], anchor: "end" },
      logged: { at: [166, 562], anchor: "start" },
    },
    valueSize: 26,
    captionSize: 11,
    scope: { x: 8, y: 8, w: 384, h: 174, title: [20, 26], id: [380, 26] },
    producerNotes: {
      timeout: { at: [390, 438], anchor: "end" },
      pid: { at: [303, 524], anchor: "middle" },
    },
    divider: [
      [8, 420],
      [392, 420],
    ],
  };
}

const ACTOR_GLYPH = {
  orders: "queue",
  receipts: "queue",
  consumer: "worker",
  mail: "service",
  broker: "queue",
  producer: "service",
} as const;
const ACTOR_ROLE = {
  orders: "queue",
  receipts: "queue",
  consumer: "worker",
  mail: "service",
  broker: "queue",
  producer: "client",
} as const;

const DEFAULT_CONSUMER: ConsumerParams = {
  mode: "commit-after-process",
  crashAt: "after-process",
};
const DEFAULT_PRODUCER: ProducerParams = { enableIdempotence: false, fault: "ack-lost" };

const CONSUMER_HOPS: readonly ConsumerHop[] = ["poll", "commit", "receipt", "email"];
const PRODUCER_HOPS: readonly ProducerHop[] = ["send", "ack"];

export function DeliverySemanticsDemo() {
  const copy = COPY[useLocale()];
  const [consumerParams, setConsumerParams] = useState<ConsumerParams>(DEFAULT_CONSUMER);
  const [producerParams, setProducerParams] = useState<ProducerParams>(DEFAULT_PRODUCER);
  const [now, setNow] = useState(0);
  const diagramRef = useRef<HTMLDivElement>(null);
  const narrow = useStageWidth(diagramRef) < 640;

  const consumer = useMemo(() => runConsumer(consumerParams), [consumerParams]);
  const producer = useMemo(() => runProducer(producerParams), [producerParams]);
  const table = useMemo(() => consumerOutcomeTable(), []);
  const endsAt = Math.max(consumer.endsAt, producer.endsAt);
  const endAt = endsAt + END_PAUSE_MS;
  const { state } = stateAt(consumer, now);
  const { state: log } = stateAt(producer, now);
  const crash = crashOf(consumer);
  const crashed = crash !== null && now >= crash.at;
  const mode = consumerParams.mode;
  const transactional = mode === "transactional";

  const result = outcomeStatus(consumer.outcome, consumer.emailRepeated);
  const status: StageStatus | null =
    now >= consumer.endsAt
      ? {
          text: result.key === "email-twice" ? copy.emailTwice : copy.outcomes[result.key],
          tone: result.tone,
        }
      : state.down
        ? { text: copy.down, tone: "fail" }
        : null;

  // The models are fixed schedules queried at any time, so the clock moves continuously.
  useStageClock((ms) => setNow((current) => Math.min(current + ms, endAt)), now, status);

  const restartConsumer = (change: Partial<ConsumerParams>) => {
    setConsumerParams((current) => ({ ...current, ...change }));
    setNow(0);
  };
  const restartProducer = (change: Partial<ProducerParams>) => {
    setProducerParams((current) => ({ ...current, ...change }));
    setNow(0);
  };

  const L = narrow ? narrowLayout() : wideLayout();
  const steps = stepsFor(mode);
  const consumerActive = activeConsumerHops(consumer, now);
  const producerActive = activeProducerHops(producer, now);
  const tones: Partial<Record<Hop, Tone>> = {
    ...hopTones(consumerActive),
    ...hopTones(producerActive),
  };
  const left = restartLeft(consumer, now);
  const waitLeft = ackWaitLeft(producer, now);
  const dropped = droppedNow(producer, now);
  const counts = crashOrderCounts(state);
  const logged = loggedCount(log);
  const crashNumber = crashStepNumber(mode, consumerParams.crashAt);

  /** Badge number of each wire; both process wires carry the process step's number. */
  const numberOf = (hop: Hop): number => {
    if (hop === "send") return 1;
    if (hop === "ack") return 2;
    const step: ConsumerStep = hop === "receipt" || hop === "email" ? "process" : hop;
    return steps.indexOf(step) + 1;
  };
  const crashHop: Hop | null =
    consumerParams.crashAt === "after-commit"
      ? "commit"
      : consumerParams.crashAt === "after-process"
        ? "receipt"
        : null;
  const hopTone = (hop: Hop): Tone => {
    const running = tones[hop];
    if (running && running !== "idle") return running;
    if (hop === "send" && dropped) return "block";
    return crashed && crashHop === hop ? "fail" : "idle";
  };
  const hopLabel = (hop: Hop): { text: string; mono: boolean } => {
    switch (hop) {
      case "poll":
        return { text: copy.steps.poll, mono: true };
      case "commit":
        return {
          text: transactional ? copy.steps.commitTransaction : copy.steps.commitSync,
          mono: true,
        };
      case "receipt":
        return { text: copy.steps.receipt, mono: false };
      case "email":
        return { text: copy.steps.email, mono: false };
      case "send":
        return dropped
          ? { text: copy.steps.dropped, mono: false }
          : { text: copy.steps.send, mono: true };
      case "ack":
        return { text: copy.steps.ack, mono: true };
    }
  };

  /** A packet passing under its wire's badge is hidden there, so the number stays clear. */
  const clearOfBadge = (item: { hop: Hop; t: number }) => {
    const [x, y] = pointAt(L.lanes[item.hop], item.t);
    const [bx, by] = L.badges[item.hop].at;
    return Math.hypot(x - bx, y - by) > L.badgeR + L.packetR + 1;
  };

  const actors = Object.keys(L.nodes) as Actor[];
  const actorLabel: Record<Actor, string> = {
    orders: "orders",
    receipts: "receipts",
    consumer: copy.consumer,
    mail: copy.mail,
    broker: copy.broker,
    producer: copy.producer,
  };
  const actorTone = (actor: Actor): Tone | undefined => {
    if (actor === "consumer" && state.down) return "fail";
    if (actor === "receipts" && counts.receipts > 1) return "fail";
    if (actor === "mail" && counts.emails > 1) return "fail";
    if (actor === "broker" && logged > 1) return "fail";
    return undefined;
  };
  const countdownOf = (actor: Actor): number | null =>
    actor === "consumer" ? left : actor === "producer" ? waitLeft : null;

  const receiptsTone = countTone(counts.receipts, state, crashed);
  const emailsTone = countTone(counts.emails, state, crashed);

  return (
    <section aria-label={copy.title} className="grid w-full gap-4 text-slate-900">
      <div ref={diagramRef} className="mx-auto w-full max-w-[1000px]">
        <Diagram width={L.width} height={L.height} title={copy.title}>
          {/* The Kafka transaction: what exactly-once covers */}
          {transactional ? (
            <g data-scope="transaction">
              <title>{copy.txScopeTip}</title>
              <rect
                x={L.scope.x}
                y={L.scope.y}
                width={L.scope.w}
                height={L.scope.h}
                rx={10}
                fill="none"
                stroke={INK}
                strokeWidth={1.3}
                strokeDasharray="6 4"
              />
              <Label
                x={L.scope.title[0]}
                y={L.scope.title[1]}
                anchor="start"
                size={L.text - 1}
                weight={600}
                tone="on"
              >
                {copy.txScope}
              </Label>
              <Label
                x={L.scope.id[0]}
                y={L.scope.id[1]}
                anchor="end"
                size={L.text - 2}
                weight={500}
                mono
              >
                {CONFIG_NAMES.transactionalId}
              </Label>
            </g>
          ) : null}

          <path
            d={`M${L.divider[0][0]} ${L.divider[0][1]}H${L.divider[1][0]}`}
            stroke={GRID}
            strokeWidth={1}
          />

          {/* Wires */}
          {[...CONSUMER_HOPS, ...PRODUCER_HOPS].map((hop) => (
            <Lane key={hop} points={L.lanes[hop]} tone={tones[hop] ?? "idle"} weight={1.8} />
          ))}

          {/* Components */}
          {actors.map((actor) => {
            const [x, y] = L.nodes[actor];
            const countdown = countdownOf(actor);
            const tone = actorTone(actor);
            return (
              <Node
                key={actor}
                x={x}
                y={y}
                w={L.sizes[actor].w}
                h={L.sizes[actor].h}
                role={ACTOR_ROLE[actor]}
                glyph={ACTOR_GLYPH[actor]}
                label={actorLabel[actor]}
                fontSize={L.font}
                glyphScale={ACTOR_GLYPH[actor] === "service" ? L.glyph * 0.8 : L.glyph}
                {...(tone ? { tone } : {})}
                {...(countdown === null ? {} : { countdown })}
              />
            );
          })}

          {/* Records, offsets, receipts, emails and acks in flight */}
          {consumerActive.filter(clearOfBadge).map((item) => (
            <Packet
              key={item.id}
              points={L.lanes[item.hop]}
              t={item.t}
              tone={item.tone}
              r={L.packetR}
            />
          ))}
          {producerActive.filter(clearOfBadge).map((item) => (
            <Packet
              key={item.id}
              points={L.lanes[item.hop]}
              t={item.t}
              tone={item.tone}
              r={L.packetR}
              {...(item.lost ? { mark: "x" as const } : {})}
            />
          ))}

          {/* Numbered steps; the crash point carries a dashed red ring until it fires */}
          {[...CONSUMER_HOPS, ...PRODUCER_HOPS].map((hop) => {
            const spot = L.badges[hop];
            const tone = hopTone(hop);
            const lit = tone !== "idle";
            const armed = crashHop === hop && !crashed;
            const label = hopLabel(hop);
            return (
              <g key={hop} data-hop={hop}>
                {armed ? (
                  <circle
                    cx={spot.at[0]}
                    cy={spot.at[1]}
                    r={L.badgeR + 3.5}
                    fill="none"
                    stroke={STATE.fail.strong}
                    strokeWidth={1.6}
                    strokeDasharray="3 2"
                  />
                ) : null}
                <StepBadge
                  x={spot.at[0]}
                  y={spot.at[1]}
                  n={numberOf(hop)}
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
                  mono={label.mono}
                >
                  {label.text}
                </Label>
              </g>
            );
          })}

          {/* orders: the input partition and the offset the group restarts from */}
          <LogStrip
            {...L.strips.orders}
            slots={ORDERS.length}
            cells={ORDERS.map((order) => ({ tone: "on", text: order }))}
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

          {/* receipts: the output topic, aborted and open receipts included */}
          <LogStrip
            {...L.strips.receipts}
            slots={OUTPUT_SLOTS}
            cells={receiptCells(state, copy)}
            labels={receiptLabels(state)}
            markers={
              transactional
                ? [{ at: stableOffset(state), side: "above", tone: "on", title: copy.stableTip }]
                : []
            }
            gap={3}
            textSize={L.text - 1}
          />
          <ValueLabel
            x={L.values.receipts.at[0]}
            y={L.values.receipts.at[1]}
            anchor={L.values.receipts.anchor}
            size={L.valueSize}
            captionSize={L.captionSize}
            caption={copy.receiptsOf(CRASH_ORDER)}
            value={copy.times(counts.receipts)}
            tone={receiptsTone}
            sub={CONFIG_NAMES.isolation.replace("isolation.level=", "")}
          />

          {/* Emails: a side effect no Kafka transaction can take back */}
          <LogStrip
            {...L.strips.emails}
            slots={OUTPUT_SLOTS}
            cells={emailCells(state)}
            gap={3}
            textSize={L.text - 1}
          />
          <ValueLabel
            x={L.values.emails.at[0]}
            y={L.values.emails.at[1]}
            anchor={L.values.emails.anchor}
            size={L.valueSize}
            captionSize={L.captionSize}
            caption={copy.emailsOf(CRASH_ORDER)}
            value={copy.times(counts.emails)}
            tone={emailsTone}
            sub={copy.outsideKafka}
          />

          {/* Producer: the partition, with sequence numbers when idempotence is on */}
          <LogStrip
            {...L.strips.partition}
            slots={PARTITION_SLOTS}
            cells={partitionCells(log)}
            {...(producerParams.enableIdempotence
              ? { labels: partitionSequences(log).map((value) => copy.seq(value)) }
              : {})}
            gap={3}
            textSize={L.text - 1}
            labelSize={L.text - 2}
          />
          <ValueLabel
            x={L.values.logged.at[0]}
            y={L.values.logged.at[1]}
            anchor={L.values.logged.anchor}
            size={L.valueSize}
            captionSize={L.captionSize}
            caption={copy.loggedOf(RESENT_RECORD)}
            value={copy.times(logged)}
            tone={logged > 1 ? "fail" : logged === 0 ? "idle" : "on"}
          />
          {producerParams.fault === "ack-lost" ? (
            <Label
              x={L.producerNotes.timeout.at[0]}
              y={L.producerNotes.timeout.at[1]}
              anchor={L.producerNotes.timeout.anchor}
              size={L.text - 2}
              weight={waitLeft === null ? 500 : 600}
              tone={waitLeft === null ? "idle" : "block"}
              mono
            >
              {CONFIG_NAMES.requestTimeout}
            </Label>
          ) : null}
          {producerParams.enableIdempotence ? (
            <Label
              x={L.producerNotes.pid.at[0]}
              y={L.producerNotes.pid.at[1]}
              anchor={L.producerNotes.pid.anchor}
              size={L.text - 2}
              mono
            >
              {`producerId ${PRODUCER_ID}`}
            </Label>
          ) : null}
        </Diagram>
      </div>

      <div className="border-t border-slate-300/70 px-2 pt-4 sm:px-4">
        <ControlColumns template="minmax(0, 1.1fr) minmax(0, 1.1fr) minmax(0, 0.8fr)">
          <ControlColumn title={copy.consumerTitle} tip={copy.consumerTip} restarts>
            <ChoiceControl<CommitMode>
              label={copy.mode}
              param={transactional ? CONFIG_NAMES.sendOffsets : CONFIG_NAMES.autoCommit}
              value={mode}
              options={COMMIT_MODES.map((value) => ({ value, label: copy.modes[value] }))}
              onChange={(next) =>
                restartConsumer({
                  mode: next,
                  // Keep a crash in the gap between the two steps, the one that changes the outcome.
                  ...(consumerParams.crashAt === "none" ? {} : { crashAt: GAP_CRASH[next] }),
                })
              }
            />
          </ControlColumn>
          <ControlColumn title={copy.faultTitle} tip={copy.faultTip} restarts>
            <CrashPicker
              copy={copy}
              mode={mode}
              value={consumerParams.crashAt}
              outcomes={table}
              onChange={(crashAt) => restartConsumer({ crashAt })}
            />
            <span className="flex min-w-0 items-baseline gap-2 text-[13px] leading-tight">
              {crashNumber === null ? (
                <span className="font-medium">{copy.noCrash}</span>
              ) : (
                <>
                  <span className="whitespace-nowrap font-mono font-medium">{crashNumber}</span>
                  {consumerParams.crashAt === "after-commit" ? (
                    <span
                      className="min-w-0 truncate font-mono text-[11px] text-slate-400"
                      translate="no"
                    >
                      {transactional ? copy.steps.commitTransaction : copy.steps.commitSync}
                    </span>
                  ) : (
                    <span className="min-w-0 truncate text-[12px] text-slate-500">
                      {`${copy.steps.receipt}, ${copy.steps.email}`}
                    </span>
                  )}
                </>
              )}
            </span>
            <SwitchControl
              label={copy.ackLost}
              spec={CONFIG_NAMES.requestTimeout}
              checked={producerParams.fault === "ack-lost"}
              onChange={(checked) => restartProducer({ fault: checked ? "ack-lost" : "none" })}
            />
          </ControlColumn>
          <ControlColumn title={copy.producerTitle} tip={copy.producerTip} restarts>
            <SwitchControl
              label={copy.idempotence}
              spec={`${CONFIG_NAMES.idempotence}=${producerParams.enableIdempotence}`}
              checked={producerParams.enableIdempotence}
              onChange={(enableIdempotence) => restartProducer({ enableIdempotence })}
            />
          </ControlColumn>
        </ControlColumns>
      </div>
    </section>
  );
}

/** Crash points as numbered buttons matching the badges, each with a dot in its outcome's tone. */
function CrashPicker({
  copy,
  mode,
  value,
  outcomes,
  onChange,
}: {
  readonly copy: StageCopy;
  readonly mode: CommitMode;
  readonly value: CrashPoint;
  readonly outcomes: ReturnType<typeof consumerOutcomeTable>;
  readonly onChange: (value: CrashPoint) => void;
}) {
  const dot = (point: CrashPoint) => {
    const row = outcomes.find((entry) => entry.mode === mode && entry.crashAt === point);
    const result = outcomeStatus(row?.outcome ?? "exactly-once", row?.emailRepeated ?? false);
    const text = result.key === "email-twice" ? copy.emailTwice : copy.outcomes[result.key];
    const tone: Tone = result.tone === "ok" ? "on" : result.tone;
    return (
      <span title={text} className="inline-flex items-center gap-1">
        <span
          aria-hidden="true"
          className="inline-block size-1.5 rounded-full"
          style={{ backgroundColor: toneColor(tone) }}
        />
        <span className="sr-only">{text}</span>
      </span>
    );
  };
  const points = (["after-commit", "after-process"] as const)
    .map((point) => ({ point, n: crashStepNumber(mode, point) ?? 0 }))
    .toSorted((a, b) => a.n - b.n);
  return (
    <ChoiceControl<CrashPoint>
      label={copy.crashAfter}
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
        ...points.map(({ point, n }) => ({
          value: point,
          label: (
            <span className="inline-flex items-center gap-1.5 font-mono">
              {n}
              {dot(point)}
            </span>
          ),
        })),
      ]}
      onChange={onChange}
    />
  );
}
