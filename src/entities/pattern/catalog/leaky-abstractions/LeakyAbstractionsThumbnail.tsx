import { COPY } from "@/entities/pattern/catalog/leaky-abstractions/copy";
import {
  EMPTY_COLOR,
  FAST_COLOR,
  filledCells,
  GRID,
  SLOW_COLOR,
} from "@/entities/pattern/catalog/leaky-abstractions/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the stream model. */
const PLAY_MS = 4_200;
const PERIOD_MS = PLAY_MS + 1_800;
const STILL_AT_MS = PLAY_MS + 100;
const CELL = 11;

function Grid({
  x,
  share,
  order,
  color,
}: {
  x: number;
  share: number;
  order: "rows" | "columns";
  color: string;
}) {
  return (
    <g>
      {filledCells(GRID.cells, share, order).flatMap((row, r) =>
        row.map((isFilled, c) => (
          <rect
            key={`${r}-${c}`}
            x={x + c * CELL}
            y={23 + r * CELL}
            width={CELL - 2}
            height={CELL - 2}
            fill={isFilled ? color : "none"}
            stroke={isFilled ? color : EMPTY_COLOR}
            strokeWidth={0.8}
          />
        )),
      )}
    </g>
  );
}

/**
 * The card loop: the same matrix read row by row (left) and column by column (right), each grid
 * filling at the speed the recorded run measured for a 4096 by 4096 matrix.
 */
export function LeakyAbstractionsThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const play = Math.min(1, elapsed / PLAY_MS);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Grid
            x={18}
            share={play / (GRID.rowsUs / GRID.columnsUs)}
            order="rows"
            color={FAST_COLOR}
          />
          <Grid x={96} share={play} order="columns" color={SLOW_COLOR} />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
