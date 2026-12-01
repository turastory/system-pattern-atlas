import { COPY } from "@/entities/pattern/catalog/optimistic-locking/copy";
import type { StrategyRun } from "@/entities/pattern/catalog/optimistic-locking/simulation";
import {
  countsAt,
  rowAt,
  THUMBNAIL_SCENARIO,
  thumbnailNow,
} from "@/entities/pattern/catalog/optimistic-locking/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label, ValueLabel } from "@/shared/sim/diagram";
import { TimeRow, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const SCALE: TimeScale = { x: 8, w: 130, maxMs: THUMBNAIL_SCENARIO.axisMs };
const PITCH = 9;
const OPTIMISTIC_TOP = 20;
const PESSIMISTIC_TOP = 72;

function Rows({ run, now, top }: { run: StrategyRun; now: number; top: number }) {
  return (
    <>
      {run.arrivals.map((_, writer) => {
        const row = rowAt(run, writer, now);
        return (
          <TimeRow
            key={writer}
            scale={SCALE}
            y={top + writer * PITCH}
            h={5}
            spans={row.spans}
            marks={row.marks}
          />
        );
      })}
    </>
  );
}

/**
 * The card loop (THUMBNAIL_PARAMS in simulation.ts): four writers on the same arrivals, the
 * version check on top and a row lock below, through the same row helper as the detail stage.
 * On top three writers lose the check, back off and read again; below they queue instead.
 */
export function OptimisticLockingThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const now = thumbnailNow(time);
  const { optimistic, pessimistic } = THUMBNAIL_SCENARIO.runs;
  const conflicts = countsAt(optimistic, now).conflicts;

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Label x={8} y={8} size={7} anchor="start" mono>
            {copy.thumb.optimistic}
          </Label>
          <Rows run={optimistic} now={now} top={OPTIMISTIC_TOP} />
          <Label x={8} y={60} size={7} anchor="start" mono>
            {copy.thumb.pessimistic}
          </Label>
          <Rows run={pessimistic} now={now} top={PESSIMISTIC_TOP} />
          <Label x={158} y={18} size={7} mono>
            {copy.thumb.conflicts}
          </Label>
          <ValueLabel
            x={158}
            y={40}
            size={20}
            value={conflicts}
            tone={conflicts > 0 ? "block" : "on"}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
