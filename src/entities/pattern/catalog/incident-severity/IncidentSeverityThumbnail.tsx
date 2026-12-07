import { COPY } from "@/entities/pattern/catalog/incident-severity/copy";
import { LevelChip } from "@/entities/pattern/catalog/incident-severity/LevelChip";
import {
  CLASSIFIED,
  rowsShown,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/incident-severity/simulation";
import { levelTone } from "@/entities/pattern/catalog/incident-severity/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { GRID, STATE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const ROW0 = 13;
const ROW_GAP = 12;

/**
 * The card loop: the eight sample incidents appear one by one, PagerDuty's level on the left
 * and Atlassian's on the right, coloured by what each sets off. Rows where one scheme pages
 * now and the other doesn't turn amber.
 */
export function IncidentSeverityThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const shown = CLASSIFIED.slice(0, rowsShown(time));
  return (
    <ThumbStage>
      <Diagram width={176} height={112} title={copy.thumbTitle}>
        {shown.map((row, index) => {
          const y = ROW0 + index * ROW_GAP;
          return (
            <g key={row.id}>
              {row.pagingDiffers ? (
                <rect x={8} y={y - 6.5} width={160} height={13} rx={2} fill={STATE.block.soft} />
              ) : null}
              <path d={`M48 ${y}H128`} stroke={GRID} strokeWidth={1} strokeDasharray="2 2" />
              <LevelChip
                x={30}
                y={y}
                w={28}
                h={11}
                size={6}
                text={`${row.pagerduty}`}
                tone={levelTone("pagerduty", row.pagerduty)}
              />
              <LevelChip
                x={146}
                y={y}
                w={28}
                h={11}
                size={6}
                text={`${row.atlassian}`}
                tone={levelTone("atlassian", row.atlassian)}
              />
            </g>
          );
        })}
      </Diagram>
    </ThumbStage>
  );
}
