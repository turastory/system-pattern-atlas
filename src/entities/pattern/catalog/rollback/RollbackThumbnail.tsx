import { COPY } from "@/entities/pattern/catalog/rollback/copy";
import { FAILED, OLDER, THUMB_FAILED } from "@/entities/pattern/catalog/rollback/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { FAINT, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 4_400;
const PERIOD_MS = PLAY_MS + 1_600;
const STILL_AT_MS = PLAY_MS + 100;

const X0 = 12;
const X1 = 164;
const LANES = [
  { values: THUMB_FAILED.undo, y: 38 },
  { values: THUMB_FAILED.switch, y: 70 },
  { values: THUMB_FAILED.flag, y: 102 },
] as const;
const LANE_H = 24;

/**
 * The card loop: three timelines of failed requests from the same bad release, rolled back at
 * the same moment three ways (rollout undo, traffic switch, flag off). The red stops at very
 * different times.
 */
export function RollbackThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const buckets = THUMB_FAILED.undo.length;
  const shown = Math.min(buckets, Math.floor((elapsed / PLAY_MS) * buckets) + 1);
  const step = (X1 - X0) / buckets;
  const max = Math.max(...LANES.flatMap((lane) => lane.values));
  const decisionX = X0 + (THUMB_FAILED.decisionMs / THUMB_FAILED.bucketMs) * step;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {LANES.map((lane) => (
            <g key={lane.y}>
              {lane.values.slice(0, shown).map((n, i) => {
                const h = Math.max(1.2, (n / max) * LANE_H);
                return (
                  <rect
                    key={i}
                    x={X0 + i * step}
                    y={lane.y - h}
                    width={Math.max(1, step - 1)}
                    height={h}
                    fill={n > 0 ? FAILED : OLDER}
                  />
                );
              })}
              <line x1={X0} x2={X1} y1={lane.y} y2={lane.y} stroke={WIRE} strokeWidth={0.6} />
            </g>
          ))}
          <line
            x1={decisionX}
            x2={decisionX}
            y1={8}
            y2={106}
            stroke={FAINT}
            strokeWidth={0.8}
            strokeDasharray="2 2"
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
