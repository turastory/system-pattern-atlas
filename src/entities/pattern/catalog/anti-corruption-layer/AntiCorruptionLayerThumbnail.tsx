import { COPY } from "@/entities/pattern/catalog/anti-corruption-layer/copy";
import {
  changeCells,
  THUMBNAIL,
} from "@/entities/pattern/catalog/anti-corruption-layer/simulation";
import {
  CHANGE_AT,
  cellTone,
  litCount,
} from "@/entities/pattern/catalog/anti-corruption-layer/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const ROWS = [
  { variant: "direct", y: 30 },
  { variant: "acl", y: 70 },
] as const;

/**
 * The card loop: the legacy API at the top renames a field. Top row, service files that read it
 * directly: four turn red. Bottom row, the same files behind a translation layer (the narrow
 * cell): only the layer turns red.
 */
export function AntiCorruptionLayerThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.8));
  const changed = share >= CHANGE_AT;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <rect
            x={48}
            y={6}
            width={80}
            height={14}
            rx={3}
            fill={changed ? toneColor("block") : ROLE_FILL.store}
            fillOpacity={changed ? 0.3 : 1}
            stroke={changed ? toneColor("block") : INK}
            strokeWidth={0.8}
          />
          {ROWS.map((row) => {
            const cells = changeCells(THUMBNAIL.change, row.variant);
            const lit = litCount(cells.length, share);
            const layer = cells.filter((cell) => cell.part === "layer");
            const domain = cells.filter((cell) => cell.part === "domain");
            const left = row.variant === "acl" ? 36 : 14;
            return (
              <g key={row.variant}>
                {layer.length > 0 ? (
                  <rect
                    x={10}
                    y={row.y}
                    width={18}
                    height={26}
                    rx={2}
                    fill={lit > 0 ? toneColor("fail") : ROLE_FILL.gate}
                    fillOpacity={lit > 0 ? 0.3 : 1}
                    stroke={lit > 0 ? toneColor("fail") : INK}
                    strokeWidth={0.8}
                  />
                ) : null}
                {domain.map((cell, index) => {
                  const tone = cellTone(cell, cells.indexOf(cell) < lit);
                  return (
                    <rect
                      key={cell.file}
                      x={left + index * (row.variant === "acl" ? 27 : 30)}
                      y={row.y}
                      width={22}
                      height={26}
                      rx={2}
                      fill={tone ? toneColor(tone) : ROLE_FILL.worker}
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
