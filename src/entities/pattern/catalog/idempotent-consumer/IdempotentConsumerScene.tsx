import { useMemo } from "react";

import { COPY } from "@/entities/pattern/catalog/idempotent-consumer/copy";
import {
  MESSAGES,
  runScenario,
  stateAt,
  type SimulationParams,
} from "@/entities/pattern/catalog/idempotent-consumer/simulation";
import {
  activeSteps,
  balanceTone,
  deliveriesOf,
  deliveryCell,
  DELIVERY_SLOTS,
  hitIds,
  hopTones,
  OUTCOME_TONE,
  restartLeft,
  usesRecord,
  type Hop,
} from "@/entities/pattern/catalog/idempotent-consumer/stage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LogStrip } from "@/shared/sim/logstrip";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const WIDTH = 352;
const HEIGHT = 228;
const W = 76;
const H = 46;
const Y = 56;
const X = { broker: 46, consumer: 156, db: 266 } as const;

/** The card thumbnail's row at about twice the size: receive and ack between broker and consumer. */
const LANES: Record<Hop, readonly Point[]> = {
  receive: [
    [84, Y - 9],
    [118, Y - 9],
  ],
  ack: [
    [118, Y + 9],
    [84, Y + 9],
  ],
  apply: [
    [194, Y],
    [228, Y],
  ],
  record: [
    [194, Y],
    [228, Y],
  ],
};

const STRIP_X = 132;
/** How long the finished run stays on screen before the loop starts over. */
const HOLD_MS = 1_800;

/**
 * One fixed run of the idempotent consumer model, looping like a card thumbnail: no controls.
 * The deliveries strip shows each copy the consumer got and what it did with it; the record
 * (or the row version) sits under it.
 */
export function IdempotentConsumerScene({ params }: { readonly params: SimulationParams }) {
  const copy = COPY[useLocale()];
  const { trace, deliveries } = useMemo(() => {
    const run = runScenario(params);
    return { trace: run, deliveries: deliveriesOf(run) };
  }, [params]);
  const time = useLoopTime(trace.endsAt + HOLD_MS, trace.endsAt + 1);
  const ended = time >= trace.endsAt;
  const { state } = stateAt(trace, time);
  const active = activeSteps(trace, time);
  const tones = hopTones(active);
  const left = restartLeft(trace, time);
  const twice = state.applied.some((count) => count > 1);
  const hits = hitIds(trace, time);
  const current = active.at(-1);
  const currentId =
    current === undefined ? undefined : MESSAGES[trace.events[current.id]?.offset ?? -1]?.id;
  const caption = state.down
    ? copy.down
    : current && currentId
      ? `${currentId} ${current.skipped ? copy.skip : copy.steps[current.step]}`
      : null;
  const shown = deliveries.filter((delivery) => time >= delivery.receivedAt);

  return (
    <Diagram width={WIDTH} height={HEIGHT} title={copy.outcomes[trace.outcome]}>
      {(["receive", "ack", "apply"] as const).map((hop) => (
        <Lane key={hop} points={LANES[hop]} tone={tones[hop] ?? "idle"} weight={1.4} />
      ))}
      <Node
        x={X.broker}
        y={Y}
        w={W}
        h={H}
        radius={8}
        role="queue"
        glyph="queue"
        glyphScale={0.8}
        label={copy.broker}
        fontSize={11}
      />
      <Node
        x={X.consumer}
        y={Y}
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
        x={X.db}
        y={Y}
        w={W}
        h={H}
        radius={8}
        role="store"
        glyph="database"
        glyphScale={0.8}
        label={copy.db}
        fontSize={11}
        tone={twice ? "fail" : undefined}
      />
      {active.map((item) => (
        <Packet key={item.id} points={LANES[item.step]} t={item.t} tone={item.tone} r={4} />
      ))}
      <Label x={X.broker} y={98} size={10} mono>
        {copy.offset(state.committedOffset)}
      </Label>
      <Label x={X.db} y={98} size={11} weight={650} tone={balanceTone(state)} mono>
        {`${copy.balance} ${state.balanceCents}`}
      </Label>

      <Label x={10} y={136} anchor="start" size={10}>
        {copy.deliveries}
      </Label>
      <LogStrip
        x={STRIP_X}
        y={127}
        w={168}
        h={18}
        slots={DELIVERY_SLOTS}
        gap={4}
        cells={shown.map((delivery) => {
          const cell = deliveryCell(delivery, time);
          return { tone: cell.tone, dashed: cell.dashed, text: delivery.id };
        })}
        textSize={9}
      />
      {usesRecord(params.mode) ? (
        <>
          <Label x={10} y={170} anchor="start" size={10} mono>
            processed_messages
          </Label>
          <LogStrip
            x={STRIP_X}
            y={161}
            w={124}
            h={18}
            slots={MESSAGES.length}
            gap={4}
            cells={state.processed.map((id) => ({
              tone: hits.has(id) ? "block" : "on",
              text: id,
            }))}
            textSize={9}
          />
        </>
      ) : params.mode === "conditional-update" ? (
        <Label x={10} y={170} anchor="start" size={10} mono>
          {copy.version(state.version)}
        </Label>
      ) : null}

      {ended ? (
        <Label
          x={342}
          y={214}
          anchor="end"
          size={12}
          weight={700}
          tone={OUTCOME_TONE[trace.outcome]}
        >
          {copy.outcomes[trace.outcome]}
        </Label>
      ) : caption ? (
        <Label x={342} y={214} anchor="end" size={11} tone="on">
          {caption}
        </Label>
      ) : null}
    </Diagram>
  );
}
