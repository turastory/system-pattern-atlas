import { COPY } from "@/entities/pattern/catalog/runbook/copy";
import { RECORDED, THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/runbook/recordedRuns";
import { rowsAt } from "@/entities/pattern/catalog/runbook/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { WIRE } from "@/shared/sim/palette";
import { TimeRow, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const SCALE: TimeScale = { x: 12, w: 152, maxMs: THUMBNAIL_SCENARIO.axisS };
const PANELS = [12, 64] as const;
const ROW_GAP = 8;

/**
 * The card loop: the same fix twice on one seconds axis. Top, the written runbook: five steps,
 * each behind 40 s of reading and typing. Bottom, the executable runbook, done almost at once.
 */
export function RunbookThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const t = (time / 1000) * THUMBNAIL_SCENARIO.secondsPerSecond;
  return (
    <ThumbStage>
      <Diagram width={176} height={112} title={copy.thumbTitle}>
        {THUMBNAIL_SCENARIO.runs.map((name, panel) => {
          const top = PANELS[panel] ?? 0;
          return (
            <g key={name}>
              <path
                d={`M${SCALE.x} ${top - 6}V${top + 5 * ROW_GAP - 2}`}
                stroke={WIRE}
                strokeWidth={0.6}
              />
              {rowsAt(RECORDED[name], t).map((row, index) => (
                <TimeRow
                  key={row.id}
                  scale={SCALE}
                  y={top + index * ROW_GAP}
                  h={5}
                  spans={row.spans}
                />
              ))}
            </g>
          );
        })}
      </Diagram>
    </ThumbStage>
  );
}
