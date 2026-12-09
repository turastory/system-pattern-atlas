import { COPY } from "@/entities/pattern/catalog/extraneous-fetching/copy";
import {
  EMPTY_COLOR,
  EXTRA_COLOR,
  GRID,
  grouped,
  USED_COLOR,
} from "@/entities/pattern/catalog/extraneous-fetching/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_TIMING in simulation.ts, kept here so cards skip the scene code. */
const FILL_MS = 3_000;
const DROP_MS = 900;
const PERIOD_MS = FILL_MS + DROP_MS + 2_100;
const STILL_AT_MS = FILL_MS + DROP_MS + 100;

const COLS = 20;
const CELL = 7;
const X = 18;
const CELLS = GRID.fetchedRows / GRID.rowsPerCell;
/** The cell standing for the one category the page shows. */
const KEPT_CELL = 42;

/**
 * The card loop: SELECT * fills a grid with 10,000 rows (100 per cell), then every cell but one
 * fades because the page shows one category; SELECT id, name with WHERE fetches only that cell.
 */
export function ExtraneousFetchingThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const filled = Math.floor(Math.min(1, elapsed / FILL_MS) * CELLS);
  const fade = Math.max(0, Math.min(1, (elapsed - FILL_MS) / DROP_MS));
  const isNeededDone = elapsed >= FILL_MS / CELLS;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Label x={X} y={13} anchor="start" size={8} mono tone="on">
            {copy.thumb.all}
          </Label>
          <Label x={158} y={13} anchor="end" size={8} mono weight={700} tone="block">
            {copy.thumb.rows(grouped(filled * GRID.rowsPerCell))}
          </Label>
          {Array.from({ length: CELLS }, (_, i) => {
            const isKept = i === KEPT_CELL;
            const isFilled = i < filled;
            return (
              <rect
                key={i}
                x={X + (i % COLS) * CELL}
                y={19 + Math.floor(i / COLS) * CELL}
                width={CELL - 1.5}
                height={CELL - 1.5}
                fill={isFilled ? (isKept && fade > 0 ? USED_COLOR : EXTRA_COLOR) : "none"}
                stroke={isFilled ? "none" : EMPTY_COLOR}
                strokeWidth={0.6}
                opacity={isFilled && !isKept ? 1 - 0.8 * fade : 1}
              />
            );
          })}
          <Label x={X} y={77} anchor="start" size={8} mono tone="on">
            {copy.thumb.needed}
          </Label>
          <Label x={158} y={77} anchor="end" size={8} mono weight={700} tone="on">
            {copy.thumb.rows(isNeededDone ? grouped(GRID.keptRows) : "0")}
          </Label>
          <rect
            x={X}
            y={83}
            width={CELL - 1.5}
            height={CELL - 1.5}
            fill={isNeededDone ? USED_COLOR : "none"}
            stroke={isNeededDone ? "none" : EMPTY_COLOR}
            strokeWidth={0.6}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
