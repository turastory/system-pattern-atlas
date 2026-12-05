import { binRequests, stripX, type Strip } from "@/entities/pattern/catalog/multi-az/stage";
import { COPY } from "@/entities/pattern/catalog/static-stability/copy";
import { RECORDED } from "@/entities/pattern/catalog/static-stability/recordedRuns";
import { caseOf, THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/static-stability/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { GRID, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const ROWS = THUMBNAIL_SCENARIO.cases.map((id, index) => ({
  rc: caseOf(RECORDED, id),
  y: 48 + index * 50,
}));
const STRIP: Strip = { x: 40, w: 126, from: THUMBNAIL_SCENARIO.from, to: THUMBNAIL_SCENARIO.to };
const LENGTH = (THUMBNAIL_SCENARIO.to - THUMBNAIL_SCENARIO.from) * THUMBNAIL_SCENARIO.slow;
const BIN_MS = 1_000;
const CHART_H = 34;

/**
 * The card loop: requests per second of the recorded reactive case (6 pods, top) and preprov case
 * (9 pods, bottom) through the same stage helpers as the chapter scenes. After zone-a drops off,
 * the top row gets 503s until replacements are ready; the bottom row does not.
 */
export function StaticStabilityThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + THUMBNAIL_SCENARIO.hold, LENGTH);
  const at = THUMBNAIL_SCENARIO.from + Math.min(time, LENGTH) / THUMBNAIL_SCENARIO.slow;
  const barW = (STRIP.w / (STRIP.to - STRIP.from)) * BIN_MS - 0.8;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {ROWS.map(({ rc, y }) => {
            const unit = CHART_H / rc.load;
            const pods = rc.replicas;
            return (
              <g key={rc.case}>
                {Array.from({ length: pods }, (_, index) => {
                  const zone = index % 3;
                  const row = Math.floor(index / 3);
                  const lost = zone === 0 && at >= 0;
                  return (
                    <rect
                      key={index}
                      x={8 + zone * 9}
                      y={y - 26 + row * 9}
                      width={7}
                      height={7}
                      rx={1.5}
                      fill={toneColor(lost ? "fail" : "on")}
                      opacity={lost ? 0.5 : 1}
                    />
                  );
                })}
                <line
                  x1={STRIP.x}
                  x2={STRIP.x + STRIP.w}
                  y1={y}
                  y2={y}
                  stroke={GRID}
                  strokeWidth={0.8}
                />
                {binRequests(rc.requests, STRIP, at, BIN_MS).map((bin) => {
                  const rejectedHere = rc.requests.filter(
                    (request) =>
                      request[0] >= bin.from &&
                      request[0] < Math.min(bin.from + BIN_MS, at) &&
                      request[2] === 503,
                  ).length;
                  const okH = bin.ok * unit;
                  const rejH = rejectedHere * unit;
                  const failH = (bin.failed - rejectedHere) * unit;
                  const x = stripX(STRIP, bin.from) + 0.4;
                  return (
                    <g key={bin.from}>
                      <rect
                        x={x}
                        y={y - okH}
                        width={barW}
                        height={okH}
                        fill={toneColor("on")}
                        opacity={0.55}
                      />
                      <rect
                        x={x}
                        y={y - okH - rejH}
                        width={barW}
                        height={rejH}
                        fill={toneColor("block")}
                      />
                      <rect
                        x={x}
                        y={y - okH - rejH - failH}
                        width={barW}
                        height={failH}
                        fill={toneColor("fail")}
                      />
                    </g>
                  );
                })}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
