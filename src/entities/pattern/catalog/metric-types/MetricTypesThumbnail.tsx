import { COPY } from "@/entities/pattern/catalog/metric-types/copy";
import {
  axisX,
  INSTANCE_COLOR,
  THUMB,
  TRUE,
  WRONG,
} from "@/entities/pattern/catalog/metric-types/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 3_600;
const PERIOD_MS = PLAY_MS + 2_200;
const STILL_AT_MS = PLAY_MS + 100;

const X0 = 14;
const X1 = 162;
const BASE = 96;
const H = 74;
const INSTANCES = ["a", "b", "c"] as const;
const TOTALS = THUMB.a.map((_, k) => INSTANCES.reduce((s, i) => s + THUMB[i][k]!, 0));
const PEAK = Math.sqrt(Math.max(...TOTALS));
const MAX_S = THUMB.binS * TOTALS.length;

/**
 * The card loop: three instances' latencies stack up into one histogram bar by bar; then a line
 * marks the 99th percentile of the merged histogram and a dashed red line the average of the
 * instances' own p99s, far to its left.
 */
export function MetricTypesThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const progress = Math.min(1, elapsed / PLAY_MS);
  const shown = Math.floor(progress * TOTALS.length * 1.25);
  const x = (s: number) => axisX(s, 0, MAX_S, X0, X1);
  const w = x(THUMB.binS) - x(0) - 1;
  const isDone = progress >= 1;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {TOTALS.map((_, k) => {
            if (k >= shown) return null;
            let acc = 0;
            return (
              <g key={k}>
                {INSTANCES.map((i) => {
                  const n = THUMB[i][k]!;
                  if (n === 0) return null;
                  const y0 = BASE - (Math.sqrt(acc) / PEAK) * H;
                  acc += n;
                  const y1 = BASE - (Math.sqrt(acc) / PEAK) * H;
                  return (
                    <rect
                      key={i}
                      x={x(k * THUMB.binS)}
                      y={y1}
                      width={w}
                      height={y0 - y1}
                      fill={INSTANCE_COLOR[i]}
                    />
                  );
                })}
              </g>
            );
          })}
          <line x1={X0} x2={X1} y1={BASE} y2={BASE} stroke={WIRE} strokeWidth={0.8} />
          {isDone ? (
            <g>
              <line
                x1={x(THUMB.trueP99)}
                x2={x(THUMB.trueP99)}
                y1={16}
                y2={BASE + 6}
                stroke={TRUE}
                strokeWidth={1.4}
              />
              <line
                x1={x(THUMB.summaryAvgP99)}
                x2={x(THUMB.summaryAvgP99)}
                y1={16}
                y2={BASE + 6}
                stroke={WRONG}
                strokeWidth={1.4}
                strokeDasharray="3 2"
              />
            </g>
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
