import { COPY } from "@/entities/pattern/catalog/backpressure/copy";
import {
  BASE_PARAMS,
  replay,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/backpressure/simulation";
import { bufferCells, flightShare } from "@/entities/pattern/catalog/backpressure/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Lane, Node, Packet } from "@/shared/sim/diagram";
import type { Point } from "@/shared/sim/geometry";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const ROWS = { unbounded: 34, credit: 80 } as const;
const CELLS = { x: 62, w: 80, slots: 10 } as const;

/**
 * The card loop: the thumbnail scenario from simulation.ts. Top, an unbounded buffer: cells fill
 * and turn red once items spill past them. Bottom, request(n): request signals (blue) run back
 * to the producer, which sends only against them, and the buffer stays short.
 */
export function BackpressureThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const runTime = Math.min(time, THUMBNAIL_SCENARIO.runMs);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {THUMBNAIL_SCENARIO.rows.map((mode) => {
            const sim = replay({ ...BASE_PARAMS, mode }, runTime);
            const cy = ROWS[mode];
            const cells = bufferCells(sim, CELLS.slots);
            const credit = mode === "credit";
            const itemLane: Point[] = [
              [30, credit ? cy - 5 : cy],
              [CELLS.x - 3, credit ? cy - 5 : cy],
            ];
            const requestLane: Point[] = [
              [CELLS.x - 3, cy + 6],
              [30, cy + 6],
            ];
            return (
              <g key={mode}>
                <Lane points={itemLane} tone="on" weight={1.2} />
                {credit ? <Lane points={requestLane} tone="probe" weight={1} dashed /> : null}
                {credit
                  ? sim.flights.map((flight, index) => (
                      <Packet
                        key={index}
                        points={flight.kind === "item" ? itemLane : requestLane}
                        t={flightShare(flight, sim.now)}
                        r={2}
                        tone={flight.kind === "item" ? "on" : "probe"}
                      />
                    ))
                  : null}
                <Node x={16} y={cy} w={20} h={20} radius={4} role="service" />
                <Cells
                  x={CELLS.x}
                  y={cy - 6}
                  w={CELLS.w}
                  h={12}
                  slots={CELLS.slots}
                  tones={cells.tones}
                />
                <Lane
                  points={[
                    [CELLS.x + CELLS.w + 2, cy],
                    [150, cy],
                  ]}
                  tone="on"
                  weight={1.2}
                />
                <Node x={162} y={cy} w={20} h={20} radius={4} role="worker" />
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
