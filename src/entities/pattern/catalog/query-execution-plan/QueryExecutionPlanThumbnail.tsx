import { COPY } from "@/entities/pattern/catalog/query-execution-plan/copy";
import {
  count,
  logBar,
  planColor,
  THUMB_ROWS,
} from "@/entities/pattern/catalog/query-execution-plan/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, INK, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 3_200;
const PERIOD_MS = PLAY_MS + 2_200;
const STILL_AT_MS = PLAY_MS + 100;

const X0 = 14;
const W = 148;
const MAX = 1e6;

/**
 * The card loop: the planner's estimate for the Nested Loop of qp/stale-before stops at 1 row,
 * while the rows that came back climb to 100,000.
 */
export function QueryExecutionPlanThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const progress = Math.min(1, elapsed / PLAY_MS);
  const actual = Math.min(THUMB_ROWS.actual, 10 ** (progress * 5));
  const isDone = progress >= 1;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {[
            { y: 30, label: copy.thumb.estimated, value: THUMB_ROWS.estimated, isActual: false },
            { y: 66, label: copy.thumb.actual, value: actual, isActual: true },
          ].map((bar) => (
            <g key={bar.y}>
              <Label x={X0} y={bar.y} anchor="start" size={9} weight={650}>
                {bar.label}
              </Label>
              <Label
                x={X0 + W}
                y={bar.y}
                anchor="end"
                size={9}
                mono
                tone={bar.isActual && isDone ? "block" : "on"}
              >
                {count(bar.value)}
              </Label>
              <rect
                x={X0}
                y={bar.y + 8}
                width={W}
                height={11}
                fill="none"
                stroke={WIRE}
                strokeWidth={0.8}
              />
              <rect
                x={X0}
                y={bar.y + 8}
                width={logBar(bar.value, MAX, W)}
                height={11}
                fill={bar.isActual ? (isDone ? planColor(true) : FAINT) : INK}
              />
            </g>
          ))}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
