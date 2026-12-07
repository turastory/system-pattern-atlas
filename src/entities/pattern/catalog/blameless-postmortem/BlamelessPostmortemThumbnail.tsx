import { COPY } from "@/entities/pattern/catalog/blameless-postmortem/copy";
import {
  followUpOf,
  RECURRENCE_WEEK,
  THUMB,
  WEEKS,
} from "@/entities/pattern/catalog/blameless-postmortem/simulation";
import { itemRows } from "@/entities/pattern/catalog/blameless-postmortem/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { toneColor } from "@/shared/sim/palette";
import { TimeRow, timeX, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const SCALE: TimeScale = { x: 22, w: 144, maxMs: WEEKS };
const PANELS = [10, 62] as const;
const ROW_GAP = 8;

/**
 * The card loop: two follow-ups of the same incident on a week axis. Top, the blaming write-up's
 * two items close and the week-6 push fails as many requests again (red dot). Bottom, the four
 * tracked items: the P0 test closes in week 2 and the week-6 push is stopped (blue square).
 */
export function BlamelessPostmortemThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMB.periodMs, THUMB.stillAtMs);
  const week = (time / 1000) * THUMB.weeksPerSecond;
  return (
    <ThumbStage>
      <Diagram width={176} height={112} title={copy.thumbTitle}>
        {THUMB.variants.map((variant, panel) => {
          const followUp = followUpOf(variant);
          const top = PANELS[panel] ?? 0;
          const x6 = timeX(SCALE, RECURRENCE_WEEK);
          return (
            <g key={variant}>
              <circle cx={SCALE.x - 12} cy={top + 4} r={4} fill={toneColor("fail")} />
              {itemRows(followUp, week).map((row, index) => (
                <TimeRow
                  key={row.item.id}
                  scale={SCALE}
                  y={top + 4 + index * ROW_GAP}
                  h={5}
                  spans={[
                    row.closed
                      ? { from: 0, to: row.to, tone: "on" }
                      : { from: 0, to: row.to, tone: "block", style: "dashed" },
                  ]}
                />
              ))}
              {week >= RECURRENCE_WEEK ? (
                followUp.blocked ? (
                  <rect
                    x={x6 - 4}
                    y={top + 36}
                    width={8}
                    height={8}
                    rx={1.5}
                    fill={toneColor("probe")}
                  />
                ) : (
                  <circle cx={x6} cy={top + 40} r={4} fill={toneColor("fail")} />
                )
              ) : null}
            </g>
          );
        })}
      </Diagram>
    </ThumbStage>
  );
}
