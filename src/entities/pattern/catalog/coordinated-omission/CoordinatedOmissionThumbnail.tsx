import { COPY } from "@/entities/pattern/catalog/coordinated-omission/copy";
import {
  MODEL,
  row,
  rowsEndMs,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/coordinated-omission/simulation";
import {
  barHeight,
  barTone,
  HOLD_MS,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/coordinated-omission/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { GRID, STATE, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const ROWS = THUMBNAIL_SCENARIO.rows.map((kind) => row(kind));
const END = rowsEndMs(ROWS);
const STRIPS: Strip[] = [46, 100].map((base) => ({
  x: 8,
  w: 160,
  base,
  h: 36,
  maxMs: 320,
  durationMs: MODEL.durationMs,
}));

/**
 * The card loop: the same model, stage helpers and copy as the story. Top: a closed loop; bottom:
 * an open loop, both offered the same load. When the service pauses (red band) the closed loop
 * records two tall bars and goes quiet, while the open loop records a slope of slow requests.
 */
export function CoordinatedOmissionThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(END + HOLD_MS, THUMBNAIL_SCENARIO.stillAtMs);
  const stall = MODEL.stalls[0];
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {ROWS.map((item, index) => {
            const strip = STRIPS[index]!;
            return (
              <g key={item.kind}>
                {stall && time >= stall.fromMs ? (
                  <rect
                    x={stripX(strip, stall.fromMs)}
                    y={strip.base - strip.h}
                    width={stripX(strip, stall.toMs) - stripX(strip, stall.fromMs)}
                    height={strip.h}
                    fill={STATE.fail.soft}
                  />
                ) : null}
                <path d={`M${strip.x} ${strip.base + 0.5}H${strip.x + strip.w}`} stroke={GRID} />
                {item.bars
                  .filter((bar) => bar.doneMs <= time)
                  .map((bar, barIndex) => {
                    const h = barHeight(strip, bar.latencyMs, 0.8);
                    return (
                      <rect
                        key={barIndex}
                        x={stripX(strip, bar.atMs)}
                        y={strip.base - h}
                        width={0.5}
                        height={h}
                        fill={toneColor(barTone(bar))}
                      />
                    );
                  })}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
