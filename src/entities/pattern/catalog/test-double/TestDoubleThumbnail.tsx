import { COPY } from "@/entities/pattern/catalog/test-double/copy";
import { cellsOf, THUMBNAIL } from "@/entities/pattern/catalog/test-double/simulation";
import { cellTone, litCount } from "@/entities/pattern/catalog/test-double/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const ROWS = ["mock", "real", "fake"] as const;
const CELL = 16;
const GAP = 5;
const X = 56;

/**
 * The card loop: after the store changes what an unknown account means (v2-drift), the mock
 * suite lights up all ink while the real-store and fake suites show red cells.
 */
export function TestDoubleThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / THUMBNAIL.periodMs);
  const rows = ROWS.map((suite) => ({ suite, cells: cellsOf("v2-drift", suite) }));
  const total = rows.reduce((sum, row) => sum + row.cells.length, 0);
  const lit = litCount(total, share);
  const starts = rows.map((_, row) =>
    rows.slice(0, row).reduce((sum, earlier) => sum + earlier.cells.length, 0),
  );
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {rows.map(({ suite, cells }, row) => {
            const y = 16 + row * 30;
            const start = starts[row] ?? 0;
            return (
              <g key={suite}>
                <Label x={10} y={y + CELL / 2} anchor="start" size={9} weight={700} tone="on">
                  {copy.thumb[suite]}
                </Label>
                {cells.map((cell, i) => {
                  const tone = cellTone(cell.failed, start + i < lit);
                  return (
                    <rect
                      key={cell.name}
                      x={X + i * (CELL + GAP)}
                      y={y}
                      width={CELL}
                      height={CELL}
                      rx={3}
                      fill={tone ? toneColor(tone) : ROLE_FILL.worker}
                      fillOpacity={tone ? 0.4 : 1}
                      stroke={tone ? toneColor(tone) : INK}
                      strokeWidth={tone ? 1.2 : 0.7}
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
