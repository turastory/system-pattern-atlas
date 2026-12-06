import { COPY } from "@/entities/pattern/catalog/n-plus-one/copy";
import {
  queryColor,
  THUMB_END_MS,
  THUMB_QUERIES,
  timeX,
} from "@/entities/pattern/catalog/n-plus-one/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { FAINT, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 3_600;
const PERIOD_MS = PLAY_MS + 2_000;
const STILL_AT_MS = PLAY_MS + 100;

const X0 = 14;
const X1 = 162;
const LANES = [
  { y: 34, items: THUMB_QUERIES.lazy, isPerItem: true },
  { y: 68, items: THUMB_QUERIES.join, isPerItem: false },
] as const;

/**
 * The card loop: the first 60 ms of loading 100 posts with a query per post (top, amber, still
 * going) and with one JOIN (bottom, blue, done after one query).
 */
export function NPlusOneThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const now = Math.min(1, elapsed / PLAY_MS) * THUMB_END_MS;
  const x = (at: number) => timeX(THUMB_END_MS, at, X0, X1);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {LANES.map((lane) => (
            <g key={lane.y}>
              <line
                x1={X0}
                x2={X1}
                y1={lane.y + 6}
                y2={lane.y + 6}
                stroke={WIRE}
                strokeWidth={0.8}
              />
              {lane.items.map(([start, to], index) => {
                if (start > now) return null;
                const end = Math.min(to, now, THUMB_END_MS);
                return (
                  <rect
                    key={index}
                    x={x(start)}
                    y={lane.y}
                    width={Math.max(0.8, x(end) - x(start) - 0.8)}
                    height={12}
                    fill={to <= now ? queryColor(lane.isPerItem) : FAINT}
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
