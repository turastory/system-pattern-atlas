import { COPY } from "@/entities/pattern/catalog/queue-based-load-leveling/copy";
import {
  BASE_PARAMS,
  replay,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/queue-based-load-leveling/simulation";
import { consumerPermits } from "@/entities/pattern/catalog/queue-based-load-leveling/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Lane, Node } from "@/shared/sim/diagram";
import type { Tone } from "@/shared/sim/palette";
import { PermitPool } from "@/shared/sim/permits";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const ROWS = { direct: 32, queue: 80 } as const;
const CELLS = { x: 40, w: 84, slots: 10 } as const;
const POOL = { x: 132, w: 20, h: 18 } as const;
/** Messages one thumbnail cell stands for: the burst's peak of 80 fills all 10 cells. */
const PER_CELL = 8;

/** Queue cells, filled from the exit (right) at PER_CELL messages each. */
function cellTones(length: number): Tone[] {
  const filled = Math.min(CELLS.slots, Math.ceil(length / PER_CELL));
  return [...Array<Tone>(CELLS.slots - filled).fill("idle"), ...Array<Tone>(filled).fill("on")];
}

/**
 * The card loop: the thumbnail scenario from simulation.ts, one burst two ways. Top, a direct
 * call: the burst past the service's capacity fails (red). Bottom, a queue: the cells fill
 * during the burst (one cell per 8 messages) and drain at the consumers' pace afterwards.
 */
export function QueueBasedLoadLevelingThumbnail() {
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
            const failing = mode === "direct" && sim.rate("failed", 300) > 0;
            return (
              <g key={mode}>
                <Lane
                  points={[
                    [26, cy],
                    [mode === "direct" ? POOL.x - 3 : CELLS.x - 3, cy],
                  ]}
                  tone="on"
                  weight={sim.offeredRps > sim.capacityRps ? 2.2 : 1.2}
                />
                <Node x={14} y={cy} w={20} h={20} radius={4} role="client" />
                {mode === "direct" ? (
                  <Lane
                    points={[
                      [POOL.x - 10, cy + 2],
                      [POOL.x - 10, cy + 16],
                    ]}
                    tone={failing ? "fail" : "idle"}
                    weight={failing ? 1.8 : 1}
                  />
                ) : (
                  <>
                    <Cells
                      x={CELLS.x}
                      y={cy - 6}
                      w={CELLS.w}
                      h={12}
                      slots={CELLS.slots}
                      tones={cellTones(sim.queue.length)}
                    />
                    <Lane
                      points={[
                        [CELLS.x + CELLS.w + 2, cy],
                        [POOL.x - 2, cy],
                      ]}
                      tone="on"
                      weight={1.2}
                    />
                  </>
                )}
                <PermitPool
                  x={POOL.x}
                  y={cy - POOL.h / 2}
                  w={POOL.w}
                  h={POOL.h}
                  size={2}
                  rows={2}
                  pad={2}
                  gap={1.5}
                  permits={consumerPermits(sim)}
                  {...(failing ? { tone: "fail" as const } : {})}
                />
                <Lane
                  points={[
                    [POOL.x + POOL.w + 1, cy],
                    [160, cy],
                  ]}
                  tone="on"
                  weight={1.2}
                />
                <Node x={166} y={cy} w={14} h={20} radius={4} role="store" />
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
