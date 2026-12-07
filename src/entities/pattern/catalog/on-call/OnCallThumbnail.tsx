import { COPY } from "@/entities/pattern/catalog/on-call/copy";
import {
  MONTH,
  pagesUntil,
  runOf,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/on-call/simulation";
import { cellOf, NIGHT_ROWS, toneOf } from "@/entities/pattern/catalog/on-call/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { STATE, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const X0 = 10;
const DAY_W = 5.2;
const HOUR_H = 1.8;
const PANELS = [8, 62] as const;

/**
 * The card loop: the same month twice, filling day by day. Top, noisy alerts on a single-site
 * rotation: red marks fill the night band. Bottom, grouped alerts with `for: 5m` following the
 * sun: a few ink and blue marks and none at night.
 */
export function OnCallThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const day = (time / 1000) * THUMBNAIL_SCENARIO.daysPerSecond;
  return (
    <ThumbStage>
      <Diagram width={176} height={112} title={copy.thumbTitle}>
        {THUMBNAIL_SCENARIO.runs.map((name, panel) => {
          const top = PANELS[panel] ?? 0;
          return (
            <g key={name}>
              {NIGHT_ROWS.map(([from, to]) => (
                <rect
                  key={from}
                  x={X0}
                  y={top + from * HOUR_H}
                  width={MONTH.days * DAY_W}
                  height={(to - from) * HOUR_H}
                  fill={STATE.fail.soft}
                  opacity={0.45}
                />
              ))}
              <rect
                x={X0}
                y={top}
                width={MONTH.days * DAY_W}
                height={24 * HOUR_H}
                fill="none"
                stroke={WIRE}
                strokeWidth={0.5}
              />
              {pagesUntil(runOf(name), day).map((page, index) => {
                const cell = cellOf(page);
                if (cell.day >= MONTH.days) return null;
                return (
                  <rect
                    key={index}
                    x={X0 + cell.day * DAY_W + 0.5}
                    y={top + cell.hour * HOUR_H}
                    width={DAY_W - 1}
                    height={HOUR_H}
                    fill={toneColor(toneOf(page))}
                  />
                );
              })}
            </g>
          );
        })}
      </Diagram>
    </ThumbStage>
  );
}
