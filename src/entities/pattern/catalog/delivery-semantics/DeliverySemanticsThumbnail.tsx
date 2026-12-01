import { COPY } from "@/entities/pattern/catalog/delivery-semantics/copy";
import {
  ORDERS,
  runConsumer,
  stateAt,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/delivery-semantics/simulation";
import {
  activeConsumerHops,
  crashOf,
  hopTones,
  orderCells,
  restartLeft,
  type ConsumerHop,
} from "@/entities/pattern/catalog/delivery-semantics/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LogStrip } from "@/shared/sim/logstrip";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card computes its traces once: commit first, then last. */
const TRACES = THUMBNAIL_SCENARIO.lanes.map((params) => runConsumer(params));

const W = 34;
const H = 22;

/** Wires of one lane at centre x: poll down and commit up beside it, process down to receipts. */
function lanesAt(x: number): Record<ConsumerHop, readonly Point[]> {
  return {
    poll: [
      [x - 6, 33],
      [x - 6, 47],
    ],
    commit: [
      [x + 6, 47],
      [x + 6, 33],
    ],
    receipt: [
      [x, 69],
      [x, 84],
    ],
    email: [
      [x, 69],
      [x, 84],
    ],
  };
}

/**
 * The card loop: the same model and stage helpers as the detail simulation. Both consumers
 * crash between their two steps for o-2. The left one committed first and never writes its
 * receipt (dashed red); the right one processed first and writes it twice (red).
 */
export function DeliverySemanticsThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {TRACES.map((trace, lane) => {
            const x = lane === 0 ? 46 : 130;
            const { state } = stateAt(trace, time);
            const active = activeConsumerHops(trace, time).filter((item) => item.hop !== "email");
            const tones = hopTones(active);
            const lanes = lanesAt(x);
            const left = restartLeft(trace, time);
            const crash = crashOf(trace);
            const crashed = crash !== null && time >= crash.at;
            return (
              <g key={lane}>
                {(["poll", "commit", "receipt"] as const).map((hop) => (
                  <Lane key={hop} points={lanes[hop]} tone={tones[hop] ?? "idle"} weight={1} />
                ))}
                <Node
                  x={x}
                  y={22}
                  w={W}
                  h={H}
                  radius={6}
                  role="queue"
                  glyph="queue"
                  glyphScale={0.55}
                />
                <Node
                  x={x}
                  y={58}
                  w={W}
                  h={H}
                  radius={6}
                  role="worker"
                  glyph="worker"
                  glyphScale={0.55}
                  tone={state.down ? "fail" : undefined}
                  {...(left === null ? {} : { countdown: left })}
                />
                {active.map((item) => (
                  <Packet
                    key={item.id}
                    points={lanes[item.hop]}
                    t={item.t}
                    tone={item.tone}
                    r={2.4}
                  />
                ))}
                <LogStrip
                  x={x - 30}
                  y={86}
                  w={60}
                  h={14}
                  slots={ORDERS.length}
                  gap={3}
                  cells={orderCells(state, crashed)}
                />
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
