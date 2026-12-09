import { COPY } from "@/entities/pattern/catalog/retry-without-backoff/copy";
import {
  attemptColor,
  AXIS_MS,
  logHeight,
  OUTAGE_FILL,
  OUTAGE_MS,
  THUMB_ATTEMPTS,
  timeX,
} from "@/entities/pattern/catalog/retry-without-backoff/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the model. */
const PLAY_MS = 3_800;
const PERIOD_MS = PLAY_MS + 2_000;
const STILL_AT_MS = PLAY_MS + 100;

const X0 = 52;
const X1 = 170;
const STRIP_H = 34;
const CAPACITY = 1_000;
const STRIPS = [
  { key: "now", base: 52 },
  { key: "jitter", base: 98 },
] as const;

/**
 * The card loop: attempts per second through a one-second outage, retried right away (top, they
 * climb and stay up) and with backoff and jitter (bottom, back to the baseline).
 */
export function RetryWithoutBackoffThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const nowMs = Math.min(1, elapsed / PLAY_MS) * AXIS_MS;
  const barW = ((X1 - X0) / THUMB_ATTEMPTS.now.length) * 0.8;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <rect
            x={timeX(OUTAGE_MS[0], X0, X1)}
            y={12}
            width={timeX(OUTAGE_MS[1], X0, X1) - timeX(OUTAGE_MS[0], X0, X1)}
            height={88}
            fill={OUTAGE_FILL}
          />
          {STRIPS.map((strip) => (
            <g key={strip.key}>
              <Label
                x={6}
                y={strip.base - STRIP_H / 2}
                anchor="start"
                size={8.5}
                weight={700}
                tone="on"
              >
                {copy.thumb[strip.key]}
              </Label>
              <line
                x1={X0}
                x2={X1}
                y1={strip.base}
                y2={strip.base}
                stroke={GRID}
                strokeWidth={0.8}
              />
              {THUMB_ATTEMPTS[strip.key].map((perSec, i) => {
                const startMs = i * 100;
                if (startMs >= nowMs) return null;
                const h = logHeight(perSec, STRIP_H);
                return (
                  <rect
                    key={i}
                    x={timeX(startMs, X0, X1)}
                    y={strip.base - h}
                    width={barW}
                    height={h}
                    fill={attemptColor(perSec, CAPACITY)}
                  />
                );
              })}
            </g>
          ))}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
