import { COPY } from "@/entities/pattern/catalog/idempotent-consumer/copy";
import {
  runScenario,
  stateAt,
  THUMBNAIL_SCENARIO,
  type Trace,
} from "@/entities/pattern/catalog/idempotent-consumer/simulation";
import {
  activeSteps,
  deliveriesOf,
  deliveryCell,
  DELIVERY_SLOTS,
  hopTones,
  restartLeft,
  type Delivery,
  type Hop,
} from "@/entities/pattern/catalog/idempotent-consumer/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LogStrip } from "@/shared/sim/logstrip";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card computes its traces once: no record, then a record. */
const RUNS: readonly { trace: Trace; deliveries: Delivery[] }[] = THUMBNAIL_SCENARIO.runs.map(
  (params) => {
    const trace = runScenario(params);
    return { trace, deliveries: deliveriesOf(trace) };
  },
);

const W = 28;
const H = 22;
const X = { broker: 18, consumer: 60, db: 102 } as const;

/** Wires of one row at height y: receive and ack between broker and consumer, apply to the DB. */
function lanesAt(y: number): Record<Hop, readonly Point[]> {
  return {
    receive: [
      [33, y - 4],
      [45, y - 4],
    ],
    ack: [
      [45, y + 4],
      [33, y + 4],
    ],
    apply: [
      [75, y],
      [87, y],
    ],
    record: [
      [75, y],
      [87, y],
    ],
  };
}

/**
 * The card loop: the same model and stage helpers as the detail simulation. Both rows crash
 * after committing m-2 and get m-2 again. Without a record (top) it is added twice and the DB
 * turns red; with processed_messages (bottom) the copy is skipped (amber, dashed).
 */
export function IdempotentConsumerThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {RUNS.map(({ trace, deliveries }, row) => {
            const y = row === 0 ? 32 : 82;
            const { state } = stateAt(trace, time);
            const active = activeSteps(trace, time);
            const tones = hopTones(active);
            const lanes = lanesAt(y);
            const left = restartLeft(trace, time);
            const twice = state.applied.some((count) => count > 1);
            const shown = deliveries.filter((delivery) => time >= delivery.receivedAt);
            return (
              <g key={row}>
                {(["receive", "ack", "apply"] as const).map((hop) => (
                  <Lane key={hop} points={lanes[hop]} tone={tones[hop] ?? "idle"} weight={1} />
                ))}
                <Node
                  x={X.broker}
                  y={y}
                  w={W}
                  h={H}
                  radius={6}
                  role="queue"
                  glyph="queue"
                  glyphScale={0.55}
                />
                <Node
                  x={X.consumer}
                  y={y}
                  w={W}
                  h={H}
                  radius={6}
                  role="worker"
                  glyph="worker"
                  glyphScale={0.55}
                  tone={state.down ? "fail" : undefined}
                  {...(left === null ? {} : { countdown: left })}
                />
                <Node
                  x={X.db}
                  y={y}
                  w={W}
                  h={H}
                  radius={6}
                  role="store"
                  glyph="database"
                  glyphScale={0.55}
                  tone={twice ? "fail" : undefined}
                />
                {active.map((item) => (
                  <Packet
                    key={item.id}
                    points={lanes[item.step === "record" ? "apply" : item.step]}
                    t={item.t}
                    tone={item.tone}
                    r={2.4}
                  />
                ))}
                <LogStrip
                  x={124}
                  y={y - 6}
                  w={44}
                  h={12}
                  slots={DELIVERY_SLOTS}
                  gap={2}
                  cells={shown.map((delivery) => {
                    const cell = deliveryCell(delivery, time);
                    return { tone: cell.tone, dashed: cell.dashed };
                  })}
                />
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
