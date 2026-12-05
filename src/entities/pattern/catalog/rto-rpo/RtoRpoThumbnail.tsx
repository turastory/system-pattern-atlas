import { COPY } from "@/entities/pattern/catalog/rto-rpo/copy";
import { RECORDED } from "@/entities/pattern/catalog/rto-rpo/recordedRuns";
import {
  caseOf,
  modelMeasure,
  servingAgainAt,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/rto-rpo/simulation";
import { binWrites, stripX, type Strip } from "@/entities/pattern/catalog/rto-rpo/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card reads the recorded backup case once. */
const RC = caseOf(RECORDED, THUMBNAIL_SCENARIO.case);
const MEASURED = modelMeasure(RC);
const BACK = servingAgainAt(RC) ?? Infinity;
const STRIP: Strip = { x: 12, w: 152, from: THUMBNAIL_SCENARIO.from, to: THUMBNAIL_SCENARIO.to };
const LENGTH = (THUMBNAIL_SCENARIO.to - THUMBNAIL_SCENARIO.from) * THUMBNAIL_SCENARIO.slow;
const BIN_MS = 500;
const CHART_Y = 66;
const CHART_H = 46;

/**
 * The card loop: the recorded backup case through the same model and stage helpers as the
 * chapter scenes. Writes since the last backup turn amber at the loss, then the downtime shows.
 */
export function RtoRpoThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + THUMBNAIL_SCENARIO.hold, LENGTH);
  const at = THUMBNAIL_SCENARIO.from + Math.min(time, LENGTH) / THUMBNAIL_SCENARIO.slow;
  const bins = binWrites(RC.requests, STRIP, at, BIN_MS);
  const unit = CHART_H / ((100 * BIN_MS) / 1000) / 1.1;
  const barW = (STRIP.w / (STRIP.to - STRIP.from)) * BIN_MS - 1;
  const x0 = stripX(STRIP, 0);
  const backup = RC.backups.findLast((item) => item[0] < 0);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <line
            x1={STRIP.x}
            x2={STRIP.x + STRIP.w}
            y1={CHART_Y}
            y2={CHART_Y}
            stroke={GRID}
            strokeWidth={0.8}
          />
          {bins.map((bin) => {
            const x = stripX(STRIP, bin.from) + 0.5;
            const keptH = bin.kept * unit;
            const lostH = bin.lost * unit;
            const failH = bin.failed * unit;
            return (
              <g key={bin.from}>
                <rect
                  x={x}
                  y={CHART_Y - keptH}
                  width={barW}
                  height={keptH}
                  fill={toneColor("on")}
                  opacity={0.35}
                />
                <rect
                  x={x}
                  y={CHART_Y - keptH - lostH}
                  width={barW}
                  height={lostH}
                  fill={toneColor("block")}
                />
                <rect
                  x={x}
                  y={CHART_Y - keptH - lostH - failH}
                  width={barW}
                  height={failH}
                  fill={toneColor("fail")}
                />
              </g>
            );
          })}
          {backup && at >= backup[0] ? (
            <rect
              x={stripX(STRIP, backup[0]) - 1}
              y={CHART_Y - CHART_H - 4}
              width={2}
              height={CHART_H + 8}
              fill={toneColor("probe")}
            />
          ) : null}
          {at >= 0 ? (
            <>
              <rect
                x={x0 - 1}
                y={CHART_Y - CHART_H - 4}
                width={2}
                height={CHART_H + 8}
                fill={toneColor("fail")}
              />
              <rect
                x={stripX(STRIP, -MEASURED.rpoMs)}
                y={82}
                width={x0 - stripX(STRIP, -MEASURED.rpoMs)}
                height={5}
                rx={2}
                fill={toneColor("block")}
              />
            </>
          ) : null}
          {at >= BACK ? (
            <rect
              x={x0}
              y={92}
              width={stripX(STRIP, BACK) - x0}
              height={5}
              rx={2}
              fill={toneColor("fail")}
            />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
