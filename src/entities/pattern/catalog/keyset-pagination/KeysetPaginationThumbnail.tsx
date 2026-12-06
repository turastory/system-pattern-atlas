import { COPY } from "@/entities/pattern/catalog/keyset-pagination/copy";
import {
  logBar,
  pageColor,
  THUMB_DEPTHS,
} from "@/entities/pattern/catalog/keyset-pagination/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { WIRE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** Same as THUMBNAIL_SCENARIO in simulation.ts, kept here so cards skip the recorded runs. */
const PLAY_MS = 3_600;
const PERIOD_MS = PLAY_MS + 2_000;
const STILL_AT_MS = PLAY_MS + 100;

const BASE = 92;
const HEIGHT = 66;
const X0 = 22;
const STEP = 24;

/**
 * The card loop: page depths appear left to right; the OFFSET bar (amber) grows with each depth
 * while the keyset bar (blue) stays at 20 rows.
 */
export function KeysetPaginationThumbnail() {
  const copy = COPY[useLocale()];
  const elapsed = useLoopTime(PERIOD_MS, STILL_AT_MS);
  const shown = Math.min(
    THUMB_DEPTHS.length,
    Math.floor((elapsed / PLAY_MS) * THUMB_DEPTHS.length * 1.05),
  );
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          <Label x={X0 - 6} y={14} anchor="start" size={8.5} weight={650} tone="block">
            {copy.thumb.offset}
          </Label>
          <Label x={168} y={14} anchor="end" size={8.5} weight={650} tone="probe">
            {copy.thumb.keyset}
          </Label>
          <line x1={X0 - 6} x2={168} y1={BASE} y2={BASE} stroke={WIRE} strokeWidth={0.8} />
          {THUMB_DEPTHS.slice(0, shown).map(([offset, keyset], index) => {
            const x = X0 + index * STEP;
            const offsetH = logBar(offset, 1e6, HEIGHT);
            const keysetH = logBar(keyset, 1e6, HEIGHT);
            return (
              <g key={index}>
                <rect x={x} y={BASE - offsetH} width={8} height={offsetH} fill={pageColor(true)} />
                <rect
                  x={x + 9}
                  y={BASE - keysetH}
                  width={8}
                  height={keysetH}
                  fill={pageColor(false)}
                />
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
