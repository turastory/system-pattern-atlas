import { COPY } from "@/entities/pattern/catalog/dead-letter-queue/copy";
import {
  MESSAGES,
  runScenario,
  stateAt,
  THUMBNAIL_SCENARIO,
  type Trace,
} from "@/entities/pattern/catalog/dead-letter-queue/simulation";
import {
  flightsAt,
  groupBlocked,
  hopTones,
  processedCells,
  type Hop,
} from "@/entities/pattern/catalog/dead-letter-queue/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LogStrip } from "@/shared/sim/logstrip";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card computes its traces once: no DLQ, then a DLQ. */
const TRACES: readonly Trace[] = THUMBNAIL_SCENARIO.lanes.map((params) => runScenario(params));

const W = 28;
const H = 22;
const X = { queue: 18, consumer: 60 } as const;
const ROW_Y = [26, 68] as const;
const DLQ_Y = 99;

/** Wires of one row at height y, plus the move down to the DLQ under the bottom row's queue. */
function lanesAt(y: number): Record<Hop, readonly Point[]> {
  return {
    receive: [
      [33, y - 4],
      [45, y - 4],
    ],
    delete: [
      [45, y + 4],
      [33, y + 4],
    ],
    move: [
      [X.queue, y + 12],
      [X.queue, DLQ_Y - 9],
    ],
    redrive: [
      [X.queue, DLQ_Y - 9],
      [X.queue, y + 12],
    ],
  };
}

/**
 * The card loop: the same model and stage helpers as the detail simulation. m-3 fails every
 * time. Without a redrive policy (top) the group stays stuck after m-2; with maxReceiveCount 3
 * (bottom) m-3 moves to the DLQ, the DLQ turns red (the depth alarm), and m-4 to m-6 flow.
 */
export function DeadLetterQueueThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {TRACES.map((trace, row) => {
            const y = ROW_Y[row] ?? 0;
            const { state } = stateAt(trace, time);
            const flights = flightsAt(trace, time);
            const tones = hopTones(flights);
            const lanes = lanesAt(y);
            const withDlq = row === 1;
            const failing = flights.some((flight) => flight.failed && flight.t > 0.85);
            return (
              <g key={row}>
                {(withDlq
                  ? (["receive", "delete", "move"] as const)
                  : (["receive", "delete"] as const)
                ).map((hop) => (
                  <Lane key={hop} points={lanes[hop]} tone={tones[hop] ?? "idle"} weight={1} />
                ))}
                <Node
                  x={X.queue}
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
                  tone={failing ? "fail" : undefined}
                />
                {withDlq ? (
                  <Node
                    x={X.queue}
                    y={DLQ_Y}
                    w={W}
                    h={16}
                    radius={5}
                    role="queue"
                    glyph="queue"
                    glyphScale={0.45}
                    tone={state.alarm ? "fail" : undefined}
                  />
                ) : null}
                {flights.map((flight) => (
                  <Packet
                    key={`${flight.id}-${flight.hop}`}
                    points={lanes[flight.hop]}
                    t={flight.t}
                    tone={flight.tone}
                    r={2.4}
                  />
                ))}
                <LogStrip
                  x={82}
                  y={y - 6}
                  w={86}
                  h={12}
                  slots={MESSAGES.length}
                  gap={2}
                  cells={[
                    ...processedCells(state, new Set()).map((cell) => ({ tone: cell.tone })),
                    // The failed head that holds the group back.
                    ...(groupBlocked(state) ? [{ tone: "fail" as const }] : []),
                  ]}
                />
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
