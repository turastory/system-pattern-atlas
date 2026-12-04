import { COPY } from "@/entities/pattern/catalog/partition-ordering/copy";
import {
  runScenario,
  snapshotAt,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/partition-ordering/simulation";
import {
  earlyLabels,
  partitionCells,
  processedCells,
} from "@/entities/pattern/catalog/partition-ordering/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { LogStrip } from "@/shared/sim/logstrip";
import { GRID } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Both runs never change, so the card computes them once. */
const RUNS = [THUMBNAIL_SCENARIO.none, THUMBNAIL_SCENARIO.keyed].map((params) => {
  const trace = runScenario(params);
  return { trace, early: earlyLabels(trace) };
});
const PANEL_H = 56;

/**
 * The card loop: the thumbnail scenario from simulation.ts. Top, no key: the same events spread
 * over three partitions and the slow consumer leaves some keys' earlier events behind, so later
 * ones are processed first (red cells in the processed strip). Bottom, keyed: every key stays in
 * one partition and every cell stays grey.
 */
export function PartitionOrderingThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <line x1={0} x2={176} y1={PANEL_H} y2={PANEL_H} stroke={GRID} />
          {RUNS.map(({ trace, early }, panel) => {
            const snap = snapshotAt(trace, time);
            const top = panel * PANEL_H;
            return (
              <g key={panel}>
                {snap.logs.map((log, partition) => (
                  <LogStrip
                    key={partition}
                    x={30}
                    y={top + 6 + partition * 11}
                    w={116}
                    h={8}
                    slots={6}
                    cells={partitionCells(log, snap.done[partition] ?? 0, early).map((cell) => ({
                      tone: cell.tone,
                    }))}
                    gap={1.5}
                  />
                ))}
                <LogStrip
                  x={10}
                  y={top + 42}
                  w={156}
                  h={8}
                  slots={12}
                  cells={processedCells(snap.processed).map((cell) => ({ tone: cell.tone }))}
                  gap={1.5}
                />
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
