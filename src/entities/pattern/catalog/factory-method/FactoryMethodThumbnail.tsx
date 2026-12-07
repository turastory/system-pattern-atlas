import { COPY } from "@/entities/pattern/catalog/factory-method/copy";
import { serviceCells, THUMBNAIL } from "@/entities/pattern/catalog/factory-method/simulation";
import { cellTone, CHANGE_AT, litCount } from "@/entities/pattern/catalog/factory-method/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/**
 * The card loop: a required field lands on the product box at the top. Top row, service files
 * that build the product themselves: all five turn red. Bottom row, service files that ask the
 * factory method: they stay green and only the factory cell at the right turns red.
 */
export function FactoryMethodThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.8));
  const landed = share >= CHANGE_AT;
  const direct = serviceCells("direct", "field");
  const factory = serviceCells("factory", "field");
  const directLit = litCount(direct.length, share);
  const factoryLit = litCount(factory.length + 1, share);
  const cell = (key: string, x: number, y: number, tone: ReturnType<typeof cellTone>) => (
    <rect
      key={key}
      x={x}
      y={y}
      width={22}
      height={26}
      rx={2}
      fill={tone ? toneColor(tone) : ROLE_FILL.worker}
      fillOpacity={tone ? 0.25 : 1}
      stroke={tone ? toneColor(tone) : INK}
      strokeWidth={0.8}
    />
  );
  const factoryHit = factoryLit > factory.length;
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
            fill={landed ? toneColor("block") : ROLE_FILL.store}
            fillOpacity={landed ? 0.3 : 1}
            stroke={landed ? toneColor("block") : INK}
            strokeWidth={0.8}
          />
          {direct.map((item, index) =>
            cell(item.file, 10 + index * 28, 30, cellTone(item, index < directLit)),
          )}
          {factory.map((item, index) =>
            cell(`f-${item.file}`, 10 + index * 28, 70, cellTone(item, index < factoryLit)),
          )}
          <rect
            x={150}
            y={70}
            width={20}
            height={26}
            rx={2}
            fill={factoryHit ? toneColor("fail") : ROLE_FILL.gate}
            fillOpacity={factoryHit ? 0.3 : 1}
            stroke={factoryHit ? toneColor("fail") : INK}
            strokeWidth={0.8}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
