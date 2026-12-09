import { COPY } from "@/entities/pattern/catalog/snowflake-server/copy";
import {
  eventAt,
  replay,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/snowflake-server/simulation";
import { cellColor, colX, rowY } from "@/entities/pattern/catalog/snowflake-server/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { useLoopTime } from "@/shared/sim/useLoopTime";
import { KEYS } from "@/snippets/snowflake-server/fleet";

const STRIPS = [
  { key: "hand", top: 12 },
  { key: "immutable", top: 64 },
] as const;
const X0 = 54;
const COL_W = 11;
const COL_GAP = 3.5;
const CELL_H = 2.6;
const GAP = 0.5;
const SPLIT = 2;

/**
 * The card loop: the same 48 changes reach eight servers typed in by hand (top, drift piles up
 * until every server differs) and as immutable replacements (bottom, every cell stays grey).
 */
export function SnowflakeServerThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const t = eventAt(elapsed, THUMBNAIL_SCENARIO.playMs);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {STRIPS.map((strip) => {
            const frame = replay(strip.key).frames[t]!;
            return (
              <g key={strip.key}>
                <Label x={6} y={strip.top + 10} anchor="start" size={8.5} weight={700} tone="on">
                  {copy.thumb[strip.key]}
                </Label>
                <Label
                  x={6}
                  y={strip.top + 24}
                  anchor="start"
                  size={8}
                  mono
                  tone={frame.distinct > 1 ? "block" : "on"}
                >
                  {copy.thumbDistinct(frame.distinct)}
                </Label>
                {frame.masks.map((mask, s) => (
                  <g key={s}>
                    {KEYS.map((_, k) => (
                      <rect
                        key={k}
                        x={colX(s, X0, COL_W, COL_GAP)}
                        y={rowY(k, strip.top, CELL_H, GAP, SPLIT)}
                        width={COL_W}
                        height={CELL_H}
                        fill={cellColor(mask, k)}
                      />
                    ))}
                  </g>
                ))}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
