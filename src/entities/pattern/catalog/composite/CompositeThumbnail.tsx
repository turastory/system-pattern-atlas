import { COPY } from "@/entities/pattern/catalog/composite/copy";
import { OPERATIONS } from "@/entities/pattern/catalog/composite/recordedRuns";
import { resultsAfterKind, THUMBNAIL } from "@/entities/pattern/catalog/composite/simulation";
import { EVENT_AT, litCount, treeRows } from "@/entities/pattern/catalog/composite/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/**
 * The card loop: a gift card joins the cart tree at the top. Top row, the four type-switch
 * operations: three turn red, weight stays green. Bottom row, the composite's four operations:
 * all stay green.
 */
export function CompositeThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.8));
  const added = share >= EVENT_AT;
  const lit = litCount(OPERATIONS.length, share);
  const results = resultsAfterKind();
  const rows = treeRows(true);
  const rowTone = (row: "switch" | "comp", index: number): Tone =>
    row === "switch" && results[index]?.wrong ? "fail" : "probe";
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {rows.map((row, index) => {
            const isNew = row.kind === "giftCard";
            if (isNew && !added) return null;
            return (
              <rect
                key={row.name}
                x={14 + index * 25}
                y={8 + row.depth * 6}
                width={20}
                height={14}
                rx={2}
                fill={
                  isNew
                    ? toneColor("probe")
                    : ROLE_FILL[row.kind === "bundle" ? "store" : "service"]
                }
                fillOpacity={isNew ? 0.3 : 1}
                stroke={isNew ? toneColor("probe") : INK}
                strokeWidth={0.8}
              />
            );
          })}
          {(["switch", "comp"] as const).map((row, r) =>
            OPERATIONS.map((operation, index) => {
              const on = index < lit;
              const tone = rowTone(row, index);
              return (
                <rect
                  key={`${row}-${operation}`}
                  x={11 + index * 40}
                  y={42 + r * 34}
                  width={34}
                  height={26}
                  rx={2}
                  fill={on ? toneColor(tone) : ROLE_FILL.worker}
                  fillOpacity={on ? 0.3 : 1}
                  stroke={on ? toneColor(tone) : INK}
                  strokeWidth={0.8}
                />
              );
            }),
          )}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
