import { COPY } from "@/entities/pattern/catalog/gustafsons-law/copy";
import {
  FIXED_COLOR,
  IDEAL_COLOR,
  SCALED_COLOR,
  THUMB,
} from "@/entities/pattern/catalog/gustafsons-law/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";
import { amdahlSpeedup, scaledSpeedup } from "@/snippets/gustafsons-law/speedup";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 3_600;
const PERIOD_MS = PLAY_MS + 2_200;
const STILL_AT_MS = PLAY_MS + 100;

const LEFT = 22;
const STEP = 19;
const BASE = 98;
const UNIT = 10.5;
const px = (n: number) => LEFT + (n - 1) * STEP;
const py = (speedup: number) => BASE - speedup * UNIT;

/**
 * The card loop: pairs of dots appear at 1, 2, 4, 6 and 8 workers; the fixed-size job flattens
 * along Amdahl's curve and the scaled job climbs along Gustafson's line.
 */
export function GustafsonsLawThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const progress = Math.min(1, elapsed / PLAY_MS);
  const shown = Math.ceil(progress * THUMB.workers.length);
  const reach = 1 + 7 * progress;
  const curve = (f: (n: number) => number) => {
    const points: string[] = [];
    for (let n = 1; n <= reach + 1e-9; n += 0.25)
      points.push(`${px(n).toFixed(1)},${py(f(n)).toFixed(1)}`);
    return points.join(" ");
  };
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <line x1={LEFT} x2={px(8) + 6} y1={BASE} y2={BASE} stroke={WIRE} strokeWidth={0.8} />
          <line
            x1={px(1)}
            x2={px(8)}
            y1={py(1)}
            y2={py(8)}
            stroke={IDEAL_COLOR}
            strokeWidth={0.8}
            strokeDasharray="2 2"
          />
          <polyline
            points={curve((n) => amdahlSpeedup(THUMB.serialFraction, n))}
            fill="none"
            stroke={FIXED_COLOR}
            strokeWidth={1.3}
            strokeDasharray="3 2"
          />
          <polyline
            points={curve((n) => scaledSpeedup(THUMB.serialFraction, n))}
            fill="none"
            stroke={SCALED_COLOR}
            strokeWidth={1.3}
          />
          {THUMB.workers.slice(0, shown).map((n, index) => (
            <g key={n}>
              <circle cx={px(n)} cy={py(THUMB.fixed[index]!)} r={2.6} fill={FIXED_COLOR} />
              <circle cx={px(n)} cy={py(THUMB.scaled[index]!)} r={2.6} fill={SCALED_COLOR} />
            </g>
          ))}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
