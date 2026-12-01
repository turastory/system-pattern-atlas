import { useState } from "react";

import { COPY } from "@/entities/pattern/catalog/load-shedding/copy";
import { THUMBNAIL_SCENARIO, type Mode } from "@/entities/pattern/catalog/load-shedding/simulation";
import {
  capacityRps,
  goodputTone,
  MODES,
  queueCells,
  recentRates,
  ThumbnailReplay,
  workerPermits,
} from "@/entities/pattern/catalog/load-shedding/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Lane, Meter, Node } from "@/shared/sim/diagram";
import { PermitPool } from "@/shared/sim/permits";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const ROWS: Record<Mode, number> = { none: 22, "queue-timeout": 57, "adaptive-concurrency": 92 };
const QUEUE_X = 52;
const QUEUE_W = 62;
const WORKERS_X = 120;
const WORKERS_W = 30;
const METER_X = 156;
const CAPACITY = capacityRps(THUMBNAIL_SCENARIO.base);

/**
 * The card loop: the thumbnail scenario from simulation.ts, the three runs advanced through the
 * same model (kept between frames and restarted when the loop wraps). Top, no shedding: the
 * queue fills with requests whose clients left (red) and goodput falls to 0. Middle, old
 * requests are dropped (amber). Bottom, Envoy rejects the excess at its gate and goodput holds.
 */
export function LoadSheddingThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  // One replay per card; it only moves forward, so a frame costs a few ticks.
  const [replay] = useState(() => new ThumbnailReplay());
  const current = replay.at(time);

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {MODES.map((mode) => {
            const sim = current[mode];
            const cy = ROWS[mode];
            const rates = recentRates(sim);
            const cells = queueCells(sim, 8);
            const gated = mode === "adaptive-concurrency";
            const shedding = rates.shed > 0;
            const wasting = sim.workers.some((r) => r?.abandoned);
            const tone = goodputTone(rates, CAPACITY);
            return (
              <g key={mode}>
                <Lane
                  points={[
                    [4, cy],
                    [gated ? 26 : QUEUE_X, cy],
                  ]}
                  tone="on"
                  weight={rates.offered > CAPACITY ? 2.2 : 1.2}
                  arrow={!gated}
                />
                {gated ? (
                  <>
                    <Lane
                      points={[
                        [44, cy],
                        [QUEUE_X, cy],
                      ]}
                      tone="on"
                      weight={1.2}
                    />
                    <Node
                      x={35}
                      y={cy}
                      w={18}
                      h={20}
                      radius={4}
                      role="gate"
                      {...(shedding ? { tone: "block" as const } : {})}
                    />
                  </>
                ) : null}
                {mode !== "none" ? (
                  <Lane
                    points={[
                      [gated ? 35 : QUEUE_X + QUEUE_W + 3, cy + (gated ? 10 : 2)],
                      [gated ? 35 : QUEUE_X + QUEUE_W + 3, cy + 15],
                    ]}
                    tone={shedding ? "block" : "idle"}
                    weight={shedding ? 1.8 : 1}
                  />
                ) : null}
                <Cells x={QUEUE_X} y={cy - 6} w={QUEUE_W} h={12} slots={8} tones={cells.tones} />
                <PermitPool
                  x={WORKERS_X}
                  y={cy - 9}
                  w={WORKERS_W}
                  h={18}
                  size={sim.params.workers}
                  rows={2}
                  pad={2}
                  gap={1.5}
                  permits={workerPermits(sim)}
                  {...(wasting ? { tone: "fail" as const } : {})}
                />
                <Meter
                  x={METER_X}
                  y={cy - 1.5}
                  w={16}
                  h={3}
                  value={rates.ok / CAPACITY}
                  tone={tone}
                />
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
