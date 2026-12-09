import { COPY } from "@/entities/pattern/catalog/no-timeout/copy";
import { PoolRows } from "@/entities/pattern/catalog/no-timeout/PoolRows";
import {
  THUMB_AXIS_MS,
  THUMB_POOL,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/no-timeout/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The card loop: five workers; each one that takes a call to the hung dependency waits forever. */
export function NoTimeoutThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const nowMs = Math.min(1, elapsed / THUMBNAIL_SCENARIO.playMs) * THUMB_AXIS_MS;
  const ended = THUMB_POOL.runs.filter((run) => run.endMs <= nowMs).length;
  const waiting = THUMB_POOL.runs.filter(
    (run) => run.outcome === "waiting" && run.startMs < nowMs,
  ).length;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <PoolRows
            runs={THUMB_POOL.runs}
            workers={5}
            nowMs={nowMs}
            axisMs={THUMB_AXIS_MS}
            x0={16}
            x1={160}
            y0={18}
            rowH={14}
            stroke={3}
          />
          <Label x={88} y={100} size={9} mono weight={700} tone={waiting === 5 ? "block" : "on"}>
            {copy.thumbTally(ended, waiting)}
          </Label>
        </Diagram>
      </div>
    </ThumbStage>
  );
}
