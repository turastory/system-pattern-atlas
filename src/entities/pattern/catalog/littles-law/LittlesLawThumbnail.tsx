import { COPY } from "@/entities/pattern/catalog/littles-law/copy";
import { rateRuns, THUMBNAIL } from "@/entities/pattern/catalog/littles-law/simulation";
import { grown, linearX } from "@/entities/pattern/catalog/littles-law/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const X = 14;
const WIDTH = 146;
const MAX = 10.5;

/**
 * The card loop: the measured L of the 8-worker server at four loads grows as grey bars, and a
 * blue mark for λW lands on the end of each.
 */
export function LittlesLawThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.8));
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {rateRuns().map((run, index) => {
            const y = 14 + index * 22;
            const g = grown(share, index * 0.06);
            const mark = linearX(run.lambdaW, MAX, X, WIDTH);
            return (
              <g key={run.rate}>
                <rect
                  x={X}
                  y={y}
                  width={Math.max(1, (linearX(run.l, MAX, X, WIDTH) - X) * g)}
                  height={12}
                  rx={2}
                  fill="#9aa0a8"
                  fillOpacity={0.4}
                  stroke="#9aa0a8"
                  strokeWidth={0.8}
                />
                {g >= 1 && (
                  <line
                    x1={mark}
                    y1={y - 3}
                    x2={mark}
                    y2={y + 15}
                    stroke={toneColor("probe")}
                    strokeWidth={2.4}
                  />
                )}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
