import { COPY } from "@/entities/pattern/catalog/decorator/copy";
import { RECORDED } from "@/entities/pattern/catalog/decorator/recordedRuns";
import { comboTypes, THUMBNAIL } from "@/entities/pattern/catalog/decorator/simulation";
import { litCount } from "@/entities/pattern/catalog/decorator/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/**
 * The card loop: on the left, one cell per combination type fills a grid, 7 for three
 * features and then 15 once the fourth arrives. On the right, one ring per feature closes
 * around a client, four in all.
 */
export function DecoratorThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.85));
  const { n3, n4 } = RECORDED.combo;
  const old = new Set(comboTypes(n3.features));
  const names = comboTypes(n4.features);
  const lit = litCount(names.length, share);
  // Cells light in generator order, but the 7 three-feature types come first.
  const order = [...names.filter((name) => old.has(name)), ...names.filter((n) => !old.has(n))];
  const rings = litCount(n4.features.length, share);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {order.map((name, index) => {
            const on = index < lit;
            const fresh = !old.has(name);
            return (
              <rect
                key={name}
                x={10 + (index % 4) * 21}
                y={14 + Math.floor(index / 4) * 22}
                width={17}
                height={17}
                rx={2}
                fill={on ? toneColor(fresh ? "fail" : "block") : "none"}
                fillOpacity={on ? 0.3 : 1}
                stroke={on ? toneColor(fresh ? "fail" : "block") : WIRE}
                strokeWidth={0.8}
              />
            );
          })}
          {n4.features.map((feature, index) => {
            const inset = (n4.features.length - 1 - index) * 8;
            const on = index < rings;
            return (
              <rect
                key={feature}
                x={104 + inset}
                y={14 + inset}
                width={62 - inset * 2}
                height={84 - inset * 2}
                rx={6}
                fill="none"
                stroke={on ? toneColor("probe") : WIRE}
                strokeWidth={on ? 1.6 : 0.8}
              />
            );
          })}
          <rect
            x={128}
            y={46}
            width={14}
            height={20}
            rx={2}
            fill={ROLE_FILL.store}
            stroke={INK}
            strokeWidth={0.8}
          />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
