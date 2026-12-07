import { COPY } from "@/entities/pattern/catalog/game-day/copy";
import { experimentOf, frameAt, THUMB } from "@/entities/pattern/catalog/game-day/simulation";
import { alertSpan, columnsAt } from "@/entities/pattern/catalog/game-day/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { toneColor } from "@/shared/sim/palette";
import { TimeRow, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const PANELS = [8, 62] as const;
const BARS_H = 24;

/**
 * The card loop: the same bad config twice. Top, before the fix: half the requests fail (red)
 * for two minutes and the alert row stays amber (pending). Bottom, after the fix: the alert row
 * turns red about 73 s after the fault.
 */
export function GameDayThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMB.periodMs, THUMB.stillAtMs);
  const t = (time / 1000) * THUMB.secondsPerSecond;
  return (
    <ThumbStage>
      <Diagram width={176} height={112} title={copy.thumbTitle}>
        {THUMB.runs.map((id, panel) => {
          const run = experimentOf(id);
          const top = PANELS[panel] ?? 0;
          const scale: TimeScale = { x: 8, w: 160, maxMs: run.seconds };
          const step = scale.w / run.seconds;
          return (
            <g key={id}>
              {columnsAt(run, t).map((column) => (
                <rect
                  key={column.second}
                  x={scale.x + column.second * step}
                  y={top}
                  width={step + 0.05}
                  height={column.failed * BARS_H}
                  fill={toneColor("fail")}
                />
              ))}
              {columnsAt(run, t).map((column) => (
                <rect
                  key={`ok-${column.second}`}
                  x={scale.x + column.second * step}
                  y={top + column.failed * BARS_H}
                  width={step + 0.05}
                  height={column.ok * BARS_H}
                  fill="#c9ccd1"
                />
              ))}
              <TimeRow
                scale={scale}
                y={top + BARS_H + 12}
                h={8}
                spans={frameAt(run, t).spans.map(alertSpan)}
              />
            </g>
          );
        })}
      </Diagram>
    </ThumbStage>
  );
}
