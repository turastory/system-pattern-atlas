import { COPY } from "@/entities/pattern/catalog/adapter/copy";
import { swapCells, THUMBNAIL } from "@/entities/pattern/catalog/adapter/simulation";
import { cellTone, litCount, SWAP_AT } from "@/entities/pattern/catalog/adapter/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/**
 * The card loop: the SDK box at the top is swapped. Top row, checkout files that call the SDK
 * directly: all five turn red. Bottom row, checkout files behind a Gateway: they stay green and
 * only the narrow adapter cell at the right turns red.
 */
export function AdapterThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.8));
  const swapped = share >= SWAP_AT;
  const direct = swapCells("direct");
  const adapted = swapCells("adapted").filter((cell) => cell.part === "checkout");
  const directLit = litCount(direct.length, share);
  const adaptedLit = litCount(adapted.length + 1, share);
  const cell = (
    key: string,
    x: number,
    y: number,
    w: number,
    tone: ReturnType<typeof cellTone>,
  ) => (
    <rect
      key={key}
      x={x}
      y={y}
      width={w}
      height={26}
      rx={2}
      fill={tone ? toneColor(tone) : ROLE_FILL.worker}
      fillOpacity={tone ? 0.25 : 1}
      stroke={tone ? toneColor(tone) : INK}
      strokeWidth={0.8}
    />
  );
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <rect
            x={58}
            y={6}
            width={60}
            height={14}
            rx={3}
            fill={swapped ? toneColor("block") : ROLE_FILL.store}
            fillOpacity={swapped ? 0.3 : 1}
            stroke={swapped ? toneColor("block") : INK}
            strokeWidth={0.8}
          />
          {direct.map((item, index) =>
            cell(item.file, 14 + index * 30, 30, 22, cellTone(item, index < directLit)),
          )}
          {adapted.map((item, index) =>
            cell(item.file, 14 + index * 30, 70, 22, cellTone(item, index < adaptedLit)),
          )}
          <rect
            x={140}
            y={70}
            width={22}
            height={26}
            rx={2}
            fill={adaptedLit > adapted.length ? toneColor("fail") : ROLE_FILL.gate}
            fillOpacity={adaptedLit > adapted.length ? 0.3 : 1}
            stroke={adaptedLit > adapted.length ? toneColor("fail") : INK}
            strokeWidth={0.8}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
