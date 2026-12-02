import { useMemo } from "react";

import { COPY, type StageCopy } from "@/entities/pattern/catalog/delivery-semantics/copy";
import {
  CONFIG_NAMES,
  ORDERS,
  PRODUCER_ID,
  runConsumer,
  runProducer,
  STEP_MS,
  stateAt,
  type ConsumerParams,
  type ConsumerTrace,
  type ProducerParams,
  type ProducerTrace,
} from "@/entities/pattern/catalog/delivery-semantics/simulation";
import {
  activeConsumerHops,
  activeProducerHops,
  ackWaitLeft,
  CRASH_ORDER,
  crashOf,
  crashOrderCounts,
  countTone,
  droppedNow,
  emailCells,
  hopTones,
  loggedCount,
  outcomeStatus,
  OUTPUT_SLOTS,
  PARTITION_SLOTS,
  partitionCells,
  partitionSequences,
  receiptCells,
  receiptLabels,
  RESENT_RECORD,
  restartLeft,
  stableOffset,
  type ConsumerHop,
  type ProducerHop,
} from "@/entities/pattern/catalog/delivery-semantics/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LogStrip } from "@/shared/sim/logstrip";
import { INK } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** One chapter's run: the consumer part or the producer part of the model. */
export type DeliveryScene =
  | { readonly part: "consumer"; readonly params: ConsumerParams }
  | { readonly part: "producer"; readonly params: ProducerParams };

const WIDTH = 352;
const W = 76;
const H = 44;
/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 2_000;

export function DeliverySemanticsScene({ scene }: { readonly scene: DeliveryScene }) {
  const copy = COPY[useLocale()];
  return scene.part === "consumer" ? (
    <ConsumerScene params={scene.params} copy={copy} />
  ) : (
    <ProducerScene params={scene.params} copy={copy} />
  );
}

/* ---------- Consumer ---------- */

const C_HEIGHT = 236;
const C = { orders: [50, 58], receipts: [50, 160], consumer: [184, 58], mail: [302, 58] } as const;

const C_LANES: Record<ConsumerHop, readonly Point[]> = {
  poll: [
    [88, 50],
    [146, 50],
  ],
  commit: [
    [146, 66],
    [88, 66],
  ],
  receipt: [
    [184, 80],
    [184, 160],
    [88, 160],
  ],
  email: [
    [222, 58],
    [264, 58],
  ],
};

/** The consumer step in progress, for the caption. */
function consumerCaption(trace: ConsumerTrace, time: number, copy: StageCopy, txn: boolean) {
  const event = trace.events.find(
    (item) =>
      (item.kind === "poll" || item.kind === "commit" || item.kind === "process") &&
      time >= item.at - STEP_MS &&
      time < item.at,
  );
  if (!event || event.offset === undefined) return null;
  const order = ORDERS[event.offset] ?? "";
  const step =
    event.kind === "poll"
      ? copy.steps.poll
      : event.kind === "commit"
        ? txn
          ? copy.steps.commitTransaction
          : copy.steps.commitSync
        : copy.steps.receipt;
  return `${order} ${step}`;
}

/**
 * One fixed consumer run, looping with no controls: the input partition and its committed
 * offset, the receipts topic, the emails, and the counts for o-2. In transactional mode a dashed
 * outline marks what the Kafka transaction covers.
 */
function ConsumerScene({
  params,
  copy,
}: {
  readonly params: ConsumerParams;
  readonly copy: StageCopy;
}) {
  const trace = useMemo(() => runConsumer(params), [params]);
  const time = useLoopTime(trace.endsAt + HOLD_MS, trace.endsAt + 1);
  const ended = time >= trace.endsAt;
  const txn = params.mode === "transactional";
  const { state } = stateAt(trace, time);
  const active = activeConsumerHops(trace, time);
  const tones = hopTones(active);
  const left = restartLeft(trace, time);
  const crash = crashOf(trace);
  const crashed = crash !== null && time >= crash.at;
  const counts = crashOrderCounts(state);
  const status = outcomeStatus(trace.outcome, trace.emailRepeated);
  const caption = state.down ? copy.down : consumerCaption(trace, time, copy, txn);

  return (
    <Diagram
      width={WIDTH}
      height={C_HEIGHT}
      title={status.key === "email-twice" ? copy.emailTwice : copy.outcomes[trace.outcome]}
    >
      {txn ? (
        <g>
          <rect
            x={4}
            y={20}
            width={118}
            height={210}
            rx={8}
            fill="none"
            stroke={INK}
            strokeWidth={1}
            strokeDasharray="5 3"
          />
          <Label x={8} y={12} anchor="start" size={10} weight={600} tone="on">
            {copy.txScope}
          </Label>
        </g>
      ) : null}
      {(Object.keys(C_LANES) as ConsumerHop[]).map((hop) => (
        <Lane key={hop} points={C_LANES[hop]} tone={tones[hop] ?? "idle"} weight={1.4} />
      ))}
      <Node
        x={C.orders[0]}
        y={C.orders[1]}
        w={W}
        h={H}
        radius={8}
        role="queue"
        glyph="queue"
        glyphScale={0.8}
        label="orders"
        fontSize={11}
      />
      <Node
        x={C.receipts[0]}
        y={C.receipts[1]}
        w={W}
        h={H}
        radius={8}
        role="queue"
        glyph="queue"
        glyphScale={0.8}
        label="receipts"
        fontSize={11}
      />
      <Node
        x={C.consumer[0]}
        y={C.consumer[1]}
        w={W}
        h={H}
        radius={8}
        role="worker"
        glyph="worker"
        glyphScale={0.8}
        label={copy.consumer}
        fontSize={11}
        tone={state.down ? "fail" : undefined}
        {...(left === null ? {} : { countdown: left })}
      />
      <Node
        x={C.mail[0]}
        y={C.mail[1]}
        w={W}
        h={H}
        radius={8}
        role="service"
        glyph="service"
        glyphScale={0.64}
        label={copy.mail}
        fontSize={11}
      />
      {active.map((item) => (
        <Packet key={item.id} points={C_LANES[item.hop]} t={item.t} tone={item.tone} r={4} />
      ))}

      <LogStrip
        x={14}
        y={90}
        w={72}
        h={15}
        slots={ORDERS.length}
        cells={ORDERS.map((order) => ({ tone: "on", text: order }))}
        markers={[{ at: state.committedOffset, side: "below", tone: "on" }]}
        gap={3}
        textSize={8}
        markerSize={6}
      />
      <Label x={C.orders[0]} y={126} size={9} mono>
        {copy.offset(state.committedOffset)}
      </Label>
      <LogStrip
        x={12}
        y={192}
        w={102}
        h={15}
        slots={OUTPUT_SLOTS}
        cells={receiptCells(state, copy)}
        labels={receiptLabels(state)}
        markers={txn ? [{ at: stableOffset(state), side: "above", tone: "on" }] : []}
        gap={3}
        textSize={8}
        labelSize={8}
        markerSize={5}
      />
      <Label
        x={132}
        y={196}
        anchor="start"
        size={11}
        weight={650}
        tone={countTone(counts.receipts, state, crashed)}
      >
        {`${copy.receiptsOf(CRASH_ORDER)} ${copy.times(counts.receipts)}`}
      </Label>

      <LogStrip
        x={262}
        y={90}
        w={80}
        h={15}
        slots={OUTPUT_SLOTS}
        cells={emailCells(state)}
        gap={3}
        textSize={8}
      />
      <Label x={302} y={124} size={11} weight={650} tone={countTone(counts.emails, state, crashed)}>
        {`${copy.emailsOf(CRASH_ORDER)} ${copy.times(counts.emails)}`}
      </Label>
      {txn ? (
        <Label x={302} y={140} size={9}>
          {copy.outsideKafka}
        </Label>
      ) : null}

      {ended ? (
        <Label
          x={342}
          y={226}
          anchor="end"
          size={12}
          weight={700}
          tone={status.tone === "ok" ? "on" : status.tone}
        >
          {status.key === "email-twice" ? copy.emailTwice : copy.outcomes[trace.outcome]}
        </Label>
      ) : caption ? (
        <Label x={342} y={226} anchor="end" size={11} tone="on">
          {caption}
        </Label>
      ) : null}
    </Diagram>
  );
}

/* ---------- Producer ---------- */

const P_HEIGHT = 196;
const P = { producer: [62, 64], broker: [262, 64] } as const;

const P_LANES: Record<ProducerHop, readonly Point[]> = {
  send: [
    [100, 56],
    [224, 56],
  ],
  ack: [
    [224, 72],
    [100, 72],
  ],
};

/** The producer message in flight, for the caption. */
function producerCaption(trace: ProducerTrace, time: number, copy: StageCopy) {
  if (droppedNow(trace, time)) return `${RESENT_RECORD} ${copy.steps.dropped}`;
  const hop = activeProducerHops(trace, time).at(-1);
  const event = hop ? trace.events[Number(hop.id)] : undefined;
  if (!hop || !event) return null;
  if (hop.lost) return copy.ackLost;
  return `${event.record} ${hop.hop === "send" ? copy.steps.send : copy.steps.ack}`;
}

/**
 * One fixed producer run, looping with no controls: p-1 and p-2 go to the broker's partition,
 * p-1's ack is lost, and the producer resends after request.timeout.ms. With idempotence the
 * broker drops the resend by its sequence number.
 */
function ProducerScene({
  params,
  copy,
}: {
  readonly params: ProducerParams;
  readonly copy: StageCopy;
}) {
  const trace = useMemo(() => runProducer(params), [params]);
  const time = useLoopTime(trace.endsAt + HOLD_MS, trace.endsAt + 1);
  const ended = time >= trace.endsAt;
  const { state } = stateAt(trace, time);
  const active = activeProducerHops(trace, time);
  const tones = hopTones(active);
  const waitLeft = ackWaitLeft(trace, time);
  const logged = loggedCount(state);
  const finalLogged = loggedCount(trace.final);
  const outcome = finalLogged > 1 ? copy.loggedOutcomes.twice : copy.loggedOutcomes.once;
  const caption = producerCaption(trace, time, copy);

  return (
    <Diagram width={WIDTH} height={P_HEIGHT} title={outcome}>
      {(Object.keys(P_LANES) as ProducerHop[]).map((hop) => (
        <Lane key={hop} points={P_LANES[hop]} tone={tones[hop] ?? "idle"} weight={1.4} />
      ))}
      <Node
        x={P.producer[0]}
        y={P.producer[1]}
        w={W}
        h={H}
        radius={8}
        role="client"
        glyph="service"
        glyphScale={0.64}
        label={copy.producer}
        fontSize={11}
        {...(waitLeft === null ? {} : { countdown: waitLeft, tone: "block" as const })}
      />
      <Node
        x={P.broker[0]}
        y={P.broker[1]}
        w={W}
        h={H}
        radius={8}
        role="queue"
        glyph="queue"
        glyphScale={0.8}
        label={copy.broker}
        fontSize={11}
      />
      {active.map((item) => (
        <Packet key={item.id} points={P_LANES[item.hop]} t={item.t} tone={item.tone} r={4} />
      ))}

      <Label x={14} y={108} anchor="start" size={10} mono>
        {`${CONFIG_NAMES.idempotence}=${params.enableIdempotence}`}
      </Label>
      <Label
        x={14}
        y={126}
        anchor="start"
        size={10}
        weight={waitLeft === null ? 500 : 600}
        tone={waitLeft === null ? "idle" : "block"}
        mono
      >
        {CONFIG_NAMES.requestTimeout}
      </Label>
      {params.enableIdempotence ? (
        <Label x={14} y={144} anchor="start" size={10} mono>
          {`producerId ${PRODUCER_ID}`}
        </Label>
      ) : null}

      <LogStrip
        x={218}
        y={98}
        w={88}
        h={16}
        slots={PARTITION_SLOTS}
        cells={partitionCells(state)}
        {...(params.enableIdempotence
          ? { labels: partitionSequences(state).map((value) => copy.seq(value)) }
          : {})}
        gap={3}
        textSize={9}
        labelSize={9}
      />
      <Label
        x={262}
        y={148}
        size={11}
        weight={650}
        tone={logged > 1 ? "fail" : logged === 0 ? "idle" : "on"}
      >
        {`${copy.loggedOf(RESENT_RECORD)} ${copy.times(logged)}`}
      </Label>

      {ended ? (
        <Label
          x={342}
          y={184}
          anchor="end"
          size={12}
          weight={700}
          tone={finalLogged > 1 ? "fail" : "on"}
        >
          {outcome}
        </Label>
      ) : caption ? (
        <Label x={342} y={184} anchor="end" size={11} tone="on">
          {caption}
        </Label>
      ) : null}
    </Diagram>
  );
}
