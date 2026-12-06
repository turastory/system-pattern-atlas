import { COPY } from "@/entities/pattern/catalog/feature-flag/copy";
import { GRID, THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/feature-flag/simulation";
import { markColor } from "@/entities/pattern/catalog/feature-flag/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { GRID as GRID_LINE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const PANELS = [
  { grid: GRID.random, x0: 10 },
  { grid: GRID.sticky, x0: 94 },
] as const;
const PANEL_W = 72;
const TOP = 22;
const ROW_H = 14;

/**
 * The card loop: the first 40 users' five answers with a coin flip per request (left) and with
 * the user hash (right). Rows fill in one request at a time; only the right side forms columns.
 */
export function FeatureFlagThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const rows = Math.min(5, Math.floor((elapsed / THUMBNAIL_SCENARIO.playMs) * 5) + 1);
  const cell = PANEL_W / THUMBNAIL_SCENARIO.users;

  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {PANELS.map(({ grid, x0 }) =>
            grid
              .slice(0, THUMBNAIL_SCENARIO.users)
              .map((answers, user) =>
                Array.from({ length: rows }, (_, round) => (
                  <rect
                    key={`${x0}-${user}-${round}`}
                    x={x0 + user * cell}
                    y={TOP + round * ROW_H}
                    width={cell}
                    height={ROW_H - 2.5}
                    fill={answers[round] === "N" ? markColor("new") : GRID_LINE}
                  />
                )),
              ),
          )}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
