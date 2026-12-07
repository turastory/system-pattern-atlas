import { COPY } from "@/entities/pattern/catalog/builder/copy";
import { CALL_SITES } from "@/entities/pattern/catalog/builder/recordedRuns";
import { breaksOnAdd, THUMBNAIL } from "@/entities/pattern/catalog/builder/simulation";
import { EVENT_AT, litCount } from "@/entities/pattern/catalog/builder/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/**
 * The card loop: a setting is added to the library box at the top. Top row, call sites that pass
 * constructor arguments: all twelve turn red. Bottom row, call sites that use a builder: they
 * stay green.
 */
export function BuilderThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const share = Math.min(1, time / (THUMBNAIL.periodMs * 0.8));
  const added = share >= EVENT_AT;
  const lit = litCount(CALL_SITES.length, share);
  const rows: { readonly y: number; readonly tone: Tone }[] = [
    { y: 34, tone: breaksOnAdd("positional") ? "fail" : "probe" },
    { y: 72, tone: breaksOnAdd("builder") ? "fail" : "probe" },
  ];
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          <rect
            x={48}
            y={8}
            width={80}
            height={14}
            rx={3}
            fill={added ? toneColor("block") : ROLE_FILL.store}
            fillOpacity={added ? 0.3 : 1}
            stroke={added ? toneColor("block") : INK}
            strokeWidth={0.8}
          />
          {rows.map((row) =>
            CALL_SITES.map((site, index) => {
              const on = index < lit;
              return (
                <rect
                  key={`${row.y}-${site.service}`}
                  x={12 + index * 13}
                  y={row.y}
                  width={10}
                  height={24}
                  rx={2}
                  fill={on ? toneColor(row.tone) : ROLE_FILL.worker}
                  fillOpacity={on ? 0.3 : 1}
                  stroke={on ? toneColor(row.tone) : INK}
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
