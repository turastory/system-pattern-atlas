import { COPY } from "@/entities/pattern/catalog/postels-law/copy";
import { LENIENT_COLOR, STRICT_COLOR, THUMB } from "@/entities/pattern/catalog/postels-law/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { GRID, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 3_600;
const PERIOD_MS = PLAY_MS + 2_200;
const STILL_AT_MS = PLAY_MS + 100;

const LEFT = 16;
const RIGHT = 160;
const BASE = 96;
const TOP = 16;
const Y_MAX = 80;
const gx = (i: number) => LEFT + (i / (THUMB.lenient.length - 1)) * (RIGHT - LEFT);
const gy = (n: number) => BASE - (n / Y_MAX) * (BASE - TOP);

/**
 * The card loop: over 30 generations the senders that shipped with a mistake climb to 75 of 320
 * where every starting receiver is lenient, and stay at 0 where every one is strict.
 */
export function PostelsLawThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const shown = Math.max(1, Math.ceil(Math.min(1, elapsed / PLAY_MS) * THUMB.lenient.length));
  const line = (values: readonly number[]) =>
    values
      .slice(0, shown)
      .map((n, i) => `${gx(i).toFixed(1)},${gy(n).toFixed(1)}`)
      .join(" ");
  const last = shown - 1;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {[40, 80].map((tick) => (
            <line
              key={tick}
              x1={LEFT}
              x2={RIGHT}
              y1={gy(tick)}
              y2={gy(tick)}
              stroke={GRID}
              strokeWidth={0.6}
            />
          ))}
          <line x1={LEFT} x2={RIGHT} y1={BASE} y2={BASE} stroke={WIRE} strokeWidth={0.8} />
          <polyline
            points={line(THUMB.lenient)}
            fill="none"
            stroke={LENIENT_COLOR}
            strokeWidth={1.6}
          />
          <polyline
            points={line(THUMB.strict)}
            fill="none"
            stroke={STRICT_COLOR}
            strokeWidth={1.6}
          />
          <circle cx={gx(last)} cy={gy(THUMB.lenient[last]!)} r={2.6} fill={LENIENT_COLOR} />
          <circle cx={gx(last)} cy={gy(THUMB.strict[last]!)} r={2.6} fill={STRICT_COLOR} />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
