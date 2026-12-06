import { COPY } from "@/entities/pattern/catalog/horizontal-scaling/copy";
import { GROW_COLOR, THUMB_RPS } from "@/entities/pattern/catalog/horizontal-scaling/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { GRID, INK, ROLE_FILL, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 3_600;
const PERIOD_MS = PLAY_MS + 2_000;
const STILL_AT_MS = PLAY_MS + 100;

const BAR_X = 108;
const BAR_W = 22;
const BASE = 96;
const HEIGHT = 76;
const RPS_MAX = 600;

/**
 * The card loop: instance boxes appear one by one, and the throughput bar beside them steps up
 * by about the same amount each time.
 */
export function HorizontalScalingThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const step = Math.min(2, Math.floor(elapsed / (PLAY_MS / 3)));
  const within = Math.min(1, (elapsed - step * (PLAY_MS / 3)) / (PLAY_MS / 6));
  const from = step === 0 ? 0 : THUMB_RPS[step - 1]!;
  const rps = from + (THUMB_RPS[step]! - from) * within;
  const h = (value: number) => (value / RPS_MAX) * HEIGHT;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {[0, 1, 2].map((index) => (
            <rect
              key={index}
              x={22}
              y={22 + index * 26}
              width={56}
              height={20}
              rx={3}
              fill={index <= step ? ROLE_FILL.service : "none"}
              stroke={index <= step ? INK : GRID}
              strokeWidth={0.8}
              strokeDasharray={index <= step ? undefined : "2 2"}
            />
          ))}
          <line x1={96} x2={160} y1={BASE} y2={BASE} stroke={WIRE} strokeWidth={0.8} />
          {THUMB_RPS.map((value, index) => (
            <line
              key={index}
              x1={BAR_X - 4}
              x2={BAR_X + BAR_W + 4}
              y1={BASE - h(value)}
              y2={BASE - h(value)}
              stroke={GRID}
              strokeWidth={0.8}
            />
          ))}
          <rect x={BAR_X} y={BASE - h(rps)} width={BAR_W} height={h(rps)} fill={GROW_COLOR} />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
