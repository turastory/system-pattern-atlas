import { COPY } from "@/entities/pattern/catalog/replication-lag/copy";
import { RECORDED } from "@/entities/pattern/catalog/replication-lag/recordedRuns";
import {
  sceneSpec,
  sceneStateAt,
  SPEED,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/replication-lag/simulation";
import {
  chartX,
  chartY,
  formatValue,
  linePath,
  type Chart,
} from "@/entities/pattern/catalog/replication-lag/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card builds its spec once. */
const SPEC = sceneSpec(RECORDED, THUMBNAIL_SCENARIO.scene);
const CHART: Chart = { x: 10, y: 30, w: 156, h: 66 };

/**
 * The card loop: the recorded conflict case through the same rows and chart helpers as the
 * chapter scene. replay_lag climbs to the dashed 5 s limit while a query on r1 blocks replay,
 * then falls back when the query is canceled.
 */
export function ReplicationLagThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const ms = Math.min(time, THUMBNAIL_SCENARIO.stillAtMs) * SPEED[THUMBNAIL_SCENARIO.scene];
  const state = sceneStateAt(RECORDED, SPEC, ms);
  const main = state.lines[0];
  const canceled = state.marks.find((mark) => mark.name === "query-canceled" && mark.t <= ms);
  const lagging = main?.current !== null && main?.current !== undefined && main.current >= 1;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Label x={10} y={14} anchor="start" size={8} weight={600} tone="on" mono>
            replay_lag
          </Label>
          <Label
            x={166}
            y={14}
            anchor="end"
            size={10}
            weight={700}
            tone={lagging ? "fail" : "on"}
            mono
          >
            {formatValue(main?.current ?? null, "s")}
          </Label>
          <line
            x1={CHART.x}
            x2={CHART.x + CHART.w}
            y1={CHART.y + CHART.h}
            y2={CHART.y + CHART.h}
            stroke={GRID}
          />
          <line
            x1={CHART.x}
            x2={CHART.x + CHART.w}
            y1={chartY(CHART, SPEC, SPEC.limit ?? 0)}
            y2={chartY(CHART, SPEC, SPEC.limit ?? 0)}
            stroke={toneColor("block")}
            strokeDasharray="3 2"
          />
          {main ? (
            <path
              d={linePath(CHART, SPEC, main.points)}
              fill="none"
              stroke={toneColor("fail")}
              strokeWidth={1.4}
            />
          ) : null}
          {canceled ? (
            <circle
              cx={chartX(CHART, SPEC, canceled.t)}
              cy={chartY(CHART, SPEC, SPEC.limit ?? 0)}
              r={3}
              fill={toneColor("fail")}
            />
          ) : null}
          <line
            x1={chartX(CHART, SPEC, ms)}
            x2={chartX(CHART, SPEC, ms)}
            y1={CHART.y - 4}
            y2={CHART.y + CHART.h}
            stroke={FAINT}
            strokeWidth={0.7}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
