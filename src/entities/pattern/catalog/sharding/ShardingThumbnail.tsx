import { COPY } from "@/entities/pattern/catalog/sharding/copy";
import { NEW_COLOR, THUMB_AFTER, THUMB_BEFORE } from "@/entities/pattern/catalog/sharding/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { FAINT, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 3_800;
const PERIOD_MS = PLAY_MS + 2_000;
const STILL_AT_MS = PLAY_MS + 100;

const BASE = 98;
const HEIGHT = 74;
const ROW_MAX = 52_000;

/**
 * The card loop: four shard columns fill with rows; a fifth shard (blue) joins and takes a slice
 * from the top of every old column.
 */
export function ShardingThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const fill = Math.min(1, elapsed / (PLAY_MS * 0.4));
  const move = Math.max(0, Math.min(1, (elapsed - PLAY_MS * 0.5) / (PLAY_MS * 0.45)));
  const h = (rows: number) => (rows / ROW_MAX) * HEIGHT;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <line x1={12} x2={164} y1={BASE} y2={BASE} stroke={WIRE} strokeWidth={0.8} />
          {THUMB_BEFORE.map((before, index) => {
            const rows = before * fill + (THUMB_AFTER[index]! - before) * move;
            return (
              <rect
                key={index}
                x={18 + index * 30}
                y={BASE - h(rows)}
                width={22}
                height={h(rows)}
                fill={FAINT}
              />
            );
          })}
          {move > 0 ? (
            <rect
              x={18 + 4 * 30}
              y={BASE - h(THUMB_AFTER[4] * move)}
              width={22}
              height={h(THUMB_AFTER[4] * move)}
              fill={NEW_COLOR}
            />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
