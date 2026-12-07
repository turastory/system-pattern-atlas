import { COPY } from "@/entities/pattern/catalog/incident-commander/copy";
import {
  AXIS_MIN,
  frameAt,
  runOf,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/incident-commander/simulation";
import { rowsOf } from "@/entities/pattern/catalog/incident-commander/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { toneColor } from "@/shared/sim/palette";
import { TimeRow, timeX, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const SCALE: TimeScale = { x: 10, w: 156, maxMs: AXIS_MIN };
const PANELS = [10, 62] as const;
const ROW_GAP = 8;

/**
 * The card loop: the same incident twice on one minute axis. Top, four freelancers repeat work
 * (amber) and collide (red) before the rollback lands; bottom, a commander and a
 * communications lead, one task each and one rollback (blue) that lands much earlier.
 */
export function IncidentCommanderThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const minute = (time / 1000) * THUMBNAIL_SCENARIO.minutesPerSecond;
  return (
    <ThumbStage>
      <Diagram width={176} height={112} title={copy.thumbTitle}>
        {THUMBNAIL_SCENARIO.runs.map((name, panel) => {
          const result = runOf(name);
          const frame = frameAt(result, minute);
          const top = PANELS[panel] ?? 0;
          const done = result.mitigatedAt;
          return (
            <g key={name}>
              {rowsOf(result.people, frame).map((row, index) => (
                <TimeRow
                  key={row.person}
                  scale={SCALE}
                  y={top + 4 + index * ROW_GAP}
                  h={5}
                  spans={row.spans}
                />
              ))}
              {frame.mitigated && done !== null ? (
                <path
                  d={`M${timeX(SCALE, done)} ${top}V${top + result.people.length * ROW_GAP}`}
                  stroke={toneColor("probe")}
                  strokeWidth={1.2}
                />
              ) : null}
            </g>
          );
        })}
      </Diagram>
    </ThumbStage>
  );
}
