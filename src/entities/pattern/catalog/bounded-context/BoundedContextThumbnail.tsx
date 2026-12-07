import { COPY } from "@/entities/pattern/catalog/bounded-context/copy";
import { fileCells, THUMBNAIL } from "@/entities/pattern/catalog/bounded-context/simulation";
import { cellTone, litCount } from "@/entities/pattern/catalog/bounded-context/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const ROWS = [
  { variant: "shared", y: 12 },
  { variant: "contexts", y: 62 },
] as const;

/**
 * The card loop: the same shipping change lands on two rows of file cells. Top, one shared
 * model: billing's cells break too. Bottom, a model per context: only shipping's cells and its
 * translator break.
 */
export function BoundedContextThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.8));
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {ROWS.map((row) => {
            const cells = fileCells(THUMBNAIL.change, row.variant);
            const lit = litCount(cells.length, share);
            const domain = cells.filter((cell) => cell.part !== "boundary");
            return (
              <g key={row.variant}>
                {row.variant === "shared" ? (
                  <rect
                    x={58}
                    y={row.y}
                    width={60}
                    height={12}
                    rx={3}
                    fill={ROLE_FILL.store}
                    stroke={INK}
                    strokeWidth={0.8}
                  />
                ) : (
                  <g>
                    <rect
                      x={8}
                      y={row.y}
                      width={60}
                      height={12}
                      rx={3}
                      fill={ROLE_FILL.store}
                      stroke={INK}
                      strokeWidth={0.8}
                    />
                    <rect
                      x={108}
                      y={row.y}
                      width={60}
                      height={12}
                      rx={3}
                      fill={ROLE_FILL.store}
                      stroke={INK}
                      strokeWidth={0.8}
                    />
                  </g>
                )}
                {domain.map((cell, index) => {
                  const x = index < 3 ? 8 + index * 21 : 108 + (index - 3) * 21;
                  const tone = cellTone(cell, cells.indexOf(cell) < lit);
                  return (
                    <rect
                      key={cell.file}
                      x={x}
                      y={row.y + 18}
                      width={18}
                      height={22}
                      rx={2}
                      fill={tone ? toneColor(tone) : ROLE_FILL.worker}
                      fillOpacity={tone ? 0.25 : 1}
                      stroke={tone ? toneColor(tone) : INK}
                      strokeWidth={0.8}
                    />
                  );
                })}
                {cells
                  .filter((cell) => cell.part === "boundary")
                  .map((cell, index) => {
                    const tone = cellTone(cell, cells.indexOf(cell) < lit);
                    return (
                      <rect
                        key={cell.file}
                        x={76 + index * 12}
                        y={row.y + 24}
                        width={9}
                        height={10}
                        rx={1.5}
                        fill={tone ? toneColor(tone) : ROLE_FILL.queue}
                        fillOpacity={tone ? 0.25 : 1}
                        stroke={tone ? toneColor(tone) : INK}
                        strokeWidth={0.8}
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
