import { COPY } from "@/entities/pattern/catalog/singleton/copy";
import { seedResults, THUMBNAIL } from "@/entities/pattern/catalog/singleton/simulation";
import { litCount } from "@/entities/pattern/catalog/singleton/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/**
 * The card loop: the tests run with -shuffle seeds 1 to 20. Top row, tests sharing a singleton
 * flag store: 12 seeds turn red. Bottom row, tests that each pass in their own store: all green.
 */
export function SingletonThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.8));
  const rows = [
    { y: 22, seeds: seedResults("global") },
    { y: 64, seeds: seedResults("injected") },
  ];
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {rows.map((row) => {
            const lit = litCount(row.seeds.length, share);
            return row.seeds.map((seed, index) => {
              const on = index < lit;
              const tone = seed.pass ? "probe" : "fail";
              return (
                <rect
                  key={`${row.y}-${seed.seed}`}
                  x={12 + (index % 10) * 15.4}
                  y={row.y + Math.floor(index / 10) * 14}
                  width={12}
                  height={11}
                  rx={2}
                  fill={on ? toneColor(tone) : ROLE_FILL.worker}
                  fillOpacity={on ? 0.35 : 1}
                  stroke={on ? toneColor(tone) : INK}
                  strokeWidth={0.8}
                />
              );
            });
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
