import { COPY } from "@/entities/pattern/catalog/improper-instantiation/copy";
import {
  CELL_FILL,
  cellXY,
  filledCells,
  grouped,
} from "@/entities/pattern/catalog/improper-instantiation/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, PAPER } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 3_600;
const PERIOD_MS = PLAY_MS + 2_000;
const STILL_AT_MS = PLAY_MS + 100;

const CELLS = 100;
const COLUMNS = 10;
const SIZE = 6;
const GAP = 1.2;
/** New connections in the recorded runs (1,000 requests): per request, and shared. */
const GRIDS = [
  { key: "perRequest", x: 12, accepted: 1000 },
  { key: "shared", x: 96, accepted: 1 },
] as const;

/**
 * The card loop: 1,000 requests as 100 cells. Left, a new client per request: every cell a new
 * connection. Right, one shared client: one new connection, then reuse.
 */
export function ImproperInstantiationThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const filled = filledCells(CELLS, elapsed / PLAY_MS);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {GRIDS.map((grid) => {
            const newCells = Math.ceil(grid.accepted / 10);
            const shown =
              filled >= CELLS
                ? grid.accepted
                : Math.min(grid.accepted, Math.ceil((filled / CELLS) * grid.accepted));
            return (
              <g key={grid.key}>
                <Label x={grid.x} y={13} anchor="start" size={8.5} weight={700} tone="on">
                  {copy.thumb[grid.key]}
                </Label>
                {Array.from({ length: CELLS }, (_, i) => {
                  const { x, y } = cellXY(i, COLUMNS, SIZE, GAP);
                  const state = i >= filled ? "pending" : i < newCells ? "new" : "reused";
                  return (
                    <rect
                      key={i}
                      x={grid.x + x}
                      y={22 + y}
                      width={SIZE}
                      height={SIZE}
                      rx={1}
                      fill={state === "pending" ? PAPER : CELL_FILL[state]}
                      stroke={state === "pending" ? GRID : "none"}
                      strokeWidth={0.6}
                    />
                  );
                })}
                <Label x={grid.x} y={103} anchor="start" size={8.5} mono weight={700} tone="on">
                  {copy.thumb.conns(grouped(filled === 0 ? 0 : shown))}
                </Label>
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
