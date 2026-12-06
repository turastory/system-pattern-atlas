import { COPY } from "@/entities/pattern/catalog/use-method/copy";
import { BUSY, SATURATED, THUMB } from "@/entities/pattern/catalog/use-method/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { FAINT, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 3_600;
const PERIOD_MS = PLAY_MS + 2_200;
const STILL_AT_MS = PLAY_MS + 100;

const X0 = 14;
const X1 = 162;
const N = THUMB.steady.length;
const W = (X1 - X0) / N;
const H = 30;
const MAX = 1.5;
const ROWS = [
  { base: 46, values: THUMB.steady, throttled: null },
  { base: 94, values: THUMB.burst, throttled: THUMB.burstThrottled },
] as const;

/**
 * The card loop: two rows of 100 ms CPU bars fill in. Both average about 60% of one CPU; the
 * steady row stays level, the bursty row hits the quota and drops to zero, with orange ticks
 * where the quota ran out.
 */
export function UseMethodThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const shown = Math.ceil(Math.min(1, elapsed / PLAY_MS) * N);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {ROWS.map((row) => {
            const quotaY = row.base - H / MAX;
            return (
              <g key={row.base}>
                <line x1={X0} x2={X1} y1={row.base} y2={row.base} stroke={WIRE} strokeWidth={0.8} />
                <line
                  x1={X0}
                  x2={X1}
                  y1={quotaY}
                  y2={quotaY}
                  stroke={FAINT}
                  strokeWidth={0.6}
                  strokeDasharray="2 2"
                />
                {row.values.slice(0, shown).map((v, k) => {
                  const h = (Math.min(MAX, v) / MAX) * H;
                  return (
                    <g key={k}>
                      <rect
                        x={X0 + k * W + 0.6}
                        y={row.base - h}
                        width={W - 1.2}
                        height={h}
                        fill={BUSY}
                      />
                      {row.throttled?.[k] ? (
                        <rect
                          x={X0 + k * W + 0.6}
                          y={row.base + 2}
                          width={W - 1.2}
                          height={3}
                          fill={SATURATED}
                        />
                      ) : null}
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
