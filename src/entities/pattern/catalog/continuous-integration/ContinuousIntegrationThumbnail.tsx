import { COPY } from "@/entities/pattern/catalog/continuous-integration/copy";
import {
  conflictLines,
  DAYS,
  DEVS,
  mergeOf,
  THUMBNAIL,
  type Mode,
} from "@/entities/pattern/catalog/continuous-integration/simulation";
import { dayAt, dayX, markHeight } from "@/entities/pattern/catalog/continuous-integration/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const X0 = 12;
const X1 = 164;

function Row({
  mode,
  baseY,
  day,
}: {
  readonly mode: Mode;
  readonly baseY: number;
  readonly day: number;
}) {
  return (
    <g>
      <line x1={X0} y1={baseY} x2={X1} y2={baseY} stroke={INK} strokeWidth={0.8} />
      {DAYS.map((d) =>
        DEVS.map((dev, index) => {
          const merge = mergeOf(mode, d, dev);
          if (!merge || d >= day) return null;
          const x = dayX(d, X0, X1) + (index - 1.5) * 6;
          const h = markHeight(conflictLines(merge), 2);
          return (
            <g key={`${d}-${dev}`}>
              <circle cx={x} cy={baseY} r={2.2} fill={toneColor("probe")} />
              {h > 0 ? (
                <rect
                  x={x - 2}
                  y={baseY - 4 - h}
                  width={4}
                  height={h}
                  rx={1}
                  fill={toneColor("fail")}
                  fillOpacity={0.8}
                />
              ) : null}
            </g>
          );
        }),
      )}
    </g>
  );
}

/**
 * The card loop: over days 1 to 5, the daily row lands four merges a day with a few small red
 * conflict marks; the weekly row lands nothing until day 5, then four merges with taller marks.
 */
export function ContinuousIntegrationThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const day = dayAt(time / (THUMBNAIL.periodMs * 0.8));
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <Row mode="daily" baseY={44} day={day} />
          <Row mode="weekly" baseY={100} day={day} />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
