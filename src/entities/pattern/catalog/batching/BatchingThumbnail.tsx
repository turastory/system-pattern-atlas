import { COPY } from "@/entities/pattern/catalog/batching/copy";
import { barWidth, LOAD_MS, loadColor } from "@/entities/pattern/catalog/batching/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { FAINT, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 3_600;
const PERIOD_MS = PLAY_MS + 2_000;
const STILL_AT_MS = PLAY_MS + 100;

const ROWS = [
  { ms: LOAD_MS.rowAutocommit, isBatched: false },
  { ms: LOAD_MS.rowTx, isBatched: false },
  { ms: LOAD_MS.multi, isBatched: true },
  { ms: LOAD_MS.copy, isBatched: true },
] as const;
const MAX_MS = LOAD_MS.rowAutocommit;
const X0 = 14;
const W = 148;

/**
 * The card loop: the four ways of loading 5000 rows as bars on one time axis. The batched
 * bars (multi-row INSERT, COPY) finish at once; one row per statement runs for seconds.
 */
export function BatchingThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const now = Math.min(1, elapsed / PLAY_MS) * MAX_MS;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {ROWS.map((row, index) => {
            const y = 18 + index * 22;
            return (
              <g key={index}>
                <rect
                  x={X0}
                  y={y}
                  width={W}
                  height={10}
                  fill="none"
                  stroke={WIRE}
                  strokeWidth={0.8}
                />
                <rect
                  x={X0}
                  y={y}
                  width={barWidth(Math.min(row.ms, now), MAX_MS, W, 2)}
                  height={10}
                  fill={now >= row.ms ? loadColor(row.isBatched) : FAINT}
                />
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
