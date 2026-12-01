import { COPY } from "@/entities/pattern/catalog/duplicate-processing/copy";
import {
  CONSUMERS,
  ORDERS,
  runScenario,
  stateAt,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/duplicate-processing/simulation";
import {
  chargesOf,
  flightsAt,
  mostCharged,
  orderTone,
  wireTone,
} from "@/entities/pattern/catalog/duplicate-processing/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Lane, Node, Packet, ValueLabel } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { LogStrip } from "@/shared/sim/logstrip";
import { GRID } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card computes its traces once: overrun on top, fits below. */
const RUNS = THUMBNAIL_SCENARIO.lanes.map((params) => {
  const trace = runScenario(params);
  return { trace, charges: chargesOf(trace) };
});

const X = { kafka: 14, consumer: 50, payment: 86 } as const;
const OFFSET = { c1: -9, c2: 9 } as const;

/**
 * The card loop: the thumbnail scenario from simulation.ts through the same model and stage
 * helpers. Both rows are the same group of c1 and c2; the top one polls 3 records per batch and
 * keeps handing the partition over, so o-1 to o-3 turn red and their count climbs. The bottom one
 * polls 2 and charges each order once.
 */
export function DuplicateProcessingThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <line x1={8} x2={168} y1={56} y2={56} stroke={GRID} strokeWidth={1} />
          {RUNS.map(({ trace, charges }, row) => {
            const y = row === 0 ? 30 : 84;
            const { state } = stateAt(trace, time);
            const flights = flightsAt(trace, charges, time);
            const most = mostCharged(state);
            const poll = (id: "c1" | "c2"): Point[] => [
              [X.kafka + 8, y],
              [X.consumer - 8, y + OFFSET[id]],
            ];
            const charge = (id: "c1" | "c2"): Point[] => [
              [X.consumer + 8, y + OFFSET[id]],
              [X.payment - 8, y],
            ];
            return (
              <g key={row}>
                {CONSUMERS.map((id) => (
                  <g key={id}>
                    <Lane
                      points={poll(id)}
                      tone={wireTone(flights, id, "poll")}
                      weight={0.9}
                      arrow={false}
                    />
                    <Lane
                      points={charge(id)}
                      tone={wireTone(flights, id, "charge")}
                      weight={0.9}
                      arrow={false}
                    />
                  </g>
                ))}
                <Node x={X.kafka} y={y} w={16} h={20} radius={4} role="queue" />
                {state.consumers.map((view) => (
                  <Node
                    key={view.id}
                    x={X.consumer}
                    y={y + OFFSET[view.id]}
                    w={16}
                    h={12}
                    radius={3}
                    role="worker"
                    {...(view.role === "left"
                      ? { tone: "block" as const }
                      : view.role === "crashed"
                        ? { tone: "fail" as const }
                        : {})}
                  />
                ))}
                <Node
                  x={X.payment}
                  y={y}
                  w={16}
                  h={20}
                  radius={4}
                  role="service"
                  {...(state.counters.duplicateCharges > 0 ? { tone: "fail" as const } : {})}
                />
                {flights
                  .filter((flight) => flight.hop === "charge")
                  .map((flight) => (
                    <Packet
                      key={flight.id}
                      points={charge(flight.consumer)}
                      t={flight.t}
                      tone={flight.tone}
                      r={2}
                    />
                  ))}
                <LogStrip
                  x={104}
                  y={y + 2}
                  w={64}
                  h={10}
                  slots={ORDERS.length}
                  gap={1.5}
                  cells={state.timesCharged.map((times) => ({ tone: orderTone(times) }))}
                />
                <ValueLabel
                  x={168}
                  y={y - 9}
                  anchor="end"
                  size={14}
                  value={`×${most.times}`}
                  tone={most.times > 1 ? "fail" : most.times === 1 ? "on" : "idle"}
                />
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
