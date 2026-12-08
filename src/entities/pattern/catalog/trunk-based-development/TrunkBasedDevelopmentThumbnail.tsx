import { COPY } from "@/entities/pattern/catalog/trunk-based-development/copy";
import {
  commitDays,
  DEVS,
  merges,
  THUMBNAIL,
  type Dev,
  type Mode,
} from "@/entities/pattern/catalog/trunk-based-development/simulation";
import { dayAt, dayX, markHeight } from "@/entities/pattern/catalog/trunk-based-development/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const X0 = 12;
const X1 = 164;

/** One history: a lane per developer above a main line; merges drop to main. */
function Row({
  mode,
  mainY,
  day,
}: {
  readonly mode: Mode;
  readonly mainY: number;
  readonly day: number;
}) {
  const laneY = (dev: Dev) => mainY - 34 + DEVS.indexOf(dev) * 9;
  return (
    <g>
      <line x1={X0} y1={mainY} x2={X1} y2={mainY} stroke={INK} strokeWidth={1} />
      {merges(mode).map((merge) => {
        const y = laneY(merge.dev);
        const days = commitDays(merge).filter((d) => d < day);
        if (days.length === 0) return null;
        const merged = merge.day < day;
        const mergeX = dayX(merge.day, X0, X1) + 5;
        const start = dayX(days[0]!, X0, X1) - 5;
        const end = merged ? mergeX : dayX(days.at(-1)!, X0, X1) - 5;
        const long = merge.commits > 1;
        const h = markHeight(merge.conflictLines, 1.4);
        return (
          <g key={merge.branch}>
            <line
              x1={start}
              y1={y}
              x2={end}
              y2={y}
              stroke={toneColor(long ? "block" : "probe")}
              strokeWidth={long ? 2 : 1}
            />
            {merged ? (
              <line
                x1={mergeX}
                y1={y}
                x2={mergeX}
                y2={mainY}
                stroke={toneColor(merge.conflictLines > 0 ? "fail" : "probe")}
                strokeWidth={merge.conflictLines > 0 ? 1.6 : 0.8}
              />
            ) : null}
            {merged && h > 0 ? (
              <rect
                x={mergeX + 2}
                y={mainY - 2 - h}
                width={3.5}
                height={h}
                rx={1}
                fill={toneColor("fail")}
              />
            ) : null}
          </g>
        );
      })}
    </g>
  );
}

/**
 * The card loop: over days 1 to 5, the feature row grows two long branches that merge late, the
 * last with a red conflict mark; the trunk row drops every change into main the same day.
 */
export function TrunkBasedDevelopmentThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const day = dayAt(time / (THUMBNAIL.periodMs * 0.8));
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <Row mode="feature" mainY={50} day={day} />
          <Row mode="trunk" mainY={102} day={day} />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
