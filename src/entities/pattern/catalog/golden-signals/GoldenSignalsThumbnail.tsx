import { COPY } from "@/entities/pattern/catalog/golden-signals/copy";
import { axisX, GUIDE, OVER, THUMB, UNDER } from "@/entities/pattern/catalog/golden-signals/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded run. */
const PLAY_MS = 4_200;
const PERIOD_MS = PLAY_MS + 2_000;
const STILL_AT_MS = PLAY_MS + 100;

const ROWS = ["latency", "traffic", "errors", "saturation"] as const;
const P0 = 40;
const P1 = 170;
const N = THUMB.latency.length;

/**
 * The card loop: four rows, one per golden signal, draw the recorded run left to right; each
 * incident turns a different row red where it crosses its threshold, and in the last one the
 * saturation row turns red before the latency row.
 */
export function GoldenSignalsThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const shown = Math.floor(Math.min(1, elapsed / PLAY_MS) * N);
  const x = (k: number) => axisX(k, 0, N - 1, P0, P1);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {ROWS.map((signal, i) => {
            const top = 10 + i * 25;
            const h = 17;
            const values = THUMB[signal];
            const threshold = THUMB.threshold[signal];
            const max = Math.max(threshold * 1.8, ...values) * 1.05;
            const y = (v: number) => top + h - Math.min(1, v / max) * h;
            return (
              <g key={signal}>
                <Label x={4} y={top + 11} anchor="start" size={8} mono tone="on">
                  {copy.signalShort[signal]}
                </Label>
                <line
                  x1={P0}
                  x2={P1}
                  y1={y(threshold)}
                  y2={y(threshold)}
                  stroke={GUIDE}
                  strokeWidth={0.6}
                  strokeDasharray="2 2"
                />
                {values.slice(1, shown).map((v, k) => (
                  <line
                    key={k}
                    x1={x(k)}
                    x2={x(k + 1)}
                    y1={y(values[k]!)}
                    y2={y(v)}
                    stroke={v > threshold ? OVER : UNDER}
                    strokeWidth={1.3}
                  />
                ))}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
