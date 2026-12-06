import { COPY } from "@/entities/pattern/catalog/cardinality/copy";
import { BAD, logX, OK, THUMB } from "@/entities/pattern/catalog/cardinality/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 3_600;
const PERIOD_MS = PLAY_MS + 2_000;
const STILL_AT_MS = PLAY_MS + 100;

const BASE = 100;
const TOP = 12;
const BAR_W = 26;
const GAP = 12;
const LEFT = (176 - THUMB.users.length * BAR_W - (THUMB.users.length - 1) * GAP) / 2;

/**
 * The card loop: four bars for 10, 1,000, 10,000 and 100,000 user ids rise one after another to
 * the series Prometheus held (log scale); the last turns red.
 */
export function CardinalityThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const progress = Math.min(1, elapsed / PLAY_MS);
  const per = 1 / THUMB.users.length;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <line
            x1={LEFT - 4}
            x2={176 - LEFT + 4}
            y1={BASE}
            y2={BASE}
            stroke={WIRE}
            strokeWidth={0.8}
          />
          {THUMB.headSeries.map((series, i) => {
            const grow = Math.min(1, Math.max(0, (progress - i * per) / per));
            if (grow <= 0) return null;
            const fullTop = BASE - logX(series, 100, 200_000, 0, 1) * (BASE - TOP);
            const top = BASE - (BASE - fullTop) * grow;
            const isLast = i === THUMB.headSeries.length - 1;
            return (
              <rect
                key={series}
                x={LEFT + i * (BAR_W + GAP)}
                y={top}
                width={BAR_W}
                height={BASE - top}
                rx={2}
                fill={isLast ? BAD : OK}
                opacity={isLast ? 1 : 0.75 + i * 0.08}
              />
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
