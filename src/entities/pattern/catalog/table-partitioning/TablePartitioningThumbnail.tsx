import { COPY } from "@/entities/pattern/catalog/table-partitioning/copy";
import {
  DEAD_COLOR,
  MARCH,
  READ_COLOR,
  THUMB_ROWS,
} from "@/entities/pattern/catalog/table-partitioning/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { FAINT, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 4_000;
const PERIOD_MS = PLAY_MS + 1_800;
const STILL_AT_MS = PLAY_MS + 100;

const BASE = 92;
const HEIGHT = 62;
const ROW_MAX = 260_000;
const STEP = 12;
const X = 14;

const clamp = (value: number) => Math.max(0, Math.min(1, value));

/**
 * The card loop: twelve month partitions; a query lights March only, then January drops away
 * whole and the next month appears on the right.
 */
export function TablePartitioningThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const lit = elapsed > PLAY_MS * 0.1 && elapsed < PLAY_MS * 0.5;
  const drop = clamp((elapsed - PLAY_MS * 0.55) / (PLAY_MS * 0.25));
  const fresh = clamp((elapsed - PLAY_MS * 0.8) / (PLAY_MS * 0.2));
  const h = (rows: number) => (rows / ROW_MAX) * HEIGHT;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <line x1={8} x2={168} y1={BASE} y2={BASE} stroke={WIRE} strokeWidth={0.8} />
          {THUMB_ROWS.map((rows, index) => {
            const isJan = index === 0;
            return (
              <rect
                key={index}
                x={X + index * STEP}
                y={BASE - h(rows) + (isJan ? drop * 16 : 0)}
                width={9}
                height={h(rows)}
                opacity={isJan ? 1 - drop : 1}
                fill={isJan && drop > 0 ? DEAD_COLOR : lit && index === MARCH ? READ_COLOR : FAINT}
              />
            );
          })}
          {fresh > 0 ? (
            <rect
              x={X + 12 * STEP}
              y={BASE - h(THUMB_ROWS[0]) * fresh}
              width={9}
              height={h(THUMB_ROWS[0]) * fresh}
              fill={FAINT}
            />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
