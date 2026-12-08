import { COPY } from "@/entities/pattern/catalog/test-driven-development/copy";
import {
  behavior,
  KATA,
  THUMBNAIL,
} from "@/entities/pattern/catalog/test-driven-development/simulation";
import {
  cellWidth,
  cellX,
  PHASE_TONE,
} from "@/entities/pattern/catalog/test-driven-development/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram } from "@/shared/sim/diagram";
import { INK, ROLE_FILL, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const X0 = 10;
const X1 = 166;
const GAP = 2;

/**
 * The card loop: one cell per kata commit lights up in order (red, blue for green, amber for a
 * refactor) while a bar under each lit commit shows how many tests pass.
 */
export function TestDrivenDevelopmentThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL.periodMs, THUMBNAIL.stillAtMs);
  const lit = Math.min(KATA.length, Math.floor(time / THUMBNAIL.slotMs) + 1);
  const w = cellWidth(KATA.length, X0, X1, GAP);
  const max = Math.max(...KATA.map((s) => behavior(s).passed.length));
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.thumbTitle}>
          {KATA.map((s, index) => {
            const x = cellX(index, KATA.length, X0, X1, GAP);
            const on = index < lit;
            const tone = PHASE_TONE[s.phase];
            const h = (52 * behavior(s).passed.length) / max;
            const state = tone === "fail" || tone === "probe" || tone === "block";
            return (
              <g key={s.id}>
                <rect
                  x={x}
                  y={18}
                  width={w}
                  height={18}
                  rx={2}
                  fill={on ? (state ? toneColor(tone) : INK) : ROLE_FILL.worker}
                  fillOpacity={on ? (state ? 0.45 : 0.2) : 1}
                  stroke={on && state ? toneColor(tone) : INK}
                  strokeWidth={0.6}
                />
                {on ? (
                  <rect
                    x={x}
                    y={96 - h}
                    width={w}
                    height={h}
                    rx={1}
                    fill={toneColor("probe")}
                    fillOpacity={0.35}
                  />
                ) : null}
              </g>
            );
          })}
          <line x1={X0} y1={96} x2={X1} y2={96} stroke={INK} strokeWidth={0.5} />
        </Diagram>
      </div>
    </ThumbStage>
  );
}
