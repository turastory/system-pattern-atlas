import { COPY } from "@/entities/pattern/catalog/universal-scalability-law/copy";
import { LINE_COLOR, THUMB } from "@/entities/pattern/catalog/universal-scalability-law/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { FAINT, INK, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";
import { capacity, peak } from "@/snippets/universal-scalability-law/usl";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 3_800;
const PERIOD_MS = PLAY_MS + 2_200;
const STILL_AT_MS = PLAY_MS + 100;

const LEFT = 20;
const STEP = 15;
const BASE = 96;
const UNIT = 24;
const px = (n: number) => LEFT + (n - 1) * STEP;
const py = (relative: number) => BASE - relative * UNIT;

/**
 * The card loop: measured dots appear from 1 to 10 workers, rise, flatten and fall; the USL
 * curve follows them and a dashed mark stands on its peak.
 */
export function UniversalScalabilityLawThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const progress = Math.min(1, elapsed / PLAY_MS);
  const shown = Math.ceil(progress * THUMB.relative.length);
  const reach = 1 + (THUMB.relative.length - 1) * progress;
  const points: string[] = [];
  for (let n = 1; n <= reach + 1e-9; n += 0.25)
    points.push(`${px(n).toFixed(1)},${py(capacity(n, THUMB)).toFixed(1)}`);
  const top = peak(THUMB);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <line x1={LEFT} x2={px(10) + 6} y1={BASE} y2={BASE} stroke={WIRE} strokeWidth={0.8} />
          <line
            x1={px(1)}
            x2={px(4)}
            y1={py(1)}
            y2={py(4)}
            stroke={FAINT}
            strokeWidth={0.8}
            strokeDasharray="2 2"
          />
          <polyline
            points={points.join(" ")}
            fill="none"
            stroke={LINE_COLOR.usl}
            strokeWidth={1.4}
          />
          {THUMB.relative.slice(0, shown).map((relative, index) => (
            <circle key={index} cx={px(index + 1)} cy={py(relative)} r={2.6} fill={INK} />
          ))}
          {progress >= 1 ? (
            <line
              x1={px(top)}
              x2={px(top)}
              y1={8}
              y2={BASE}
              stroke={LINE_COLOR.usl}
              strokeWidth={0.8}
              strokeDasharray="2 2"
            />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
