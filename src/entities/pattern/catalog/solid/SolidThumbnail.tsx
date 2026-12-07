import { COPY } from "@/entities/pattern/catalog/solid/copy";
import { THUMB_ROWS } from "@/entities/pattern/catalog/solid/simulation";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Diagram, Label } from "@/shared/sim/diagram";
import { GRID, STATE } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const BEAT_MS = 700;
const HOLD_MS = 1_800;
const LENGTH = THUMB_ROWS.length * BEAT_MS;
const BAR_X = 24;
const BAR_W = 100;

/**
 * The card loop: one row per principle, S, O, L, I, D. Each row fills in a "before" bar
 * (orange) and an "after" bar (blue) from the recorded runs, scaled to the larger of the two.
 */
export function SolidThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(LENGTH + HOLD_MS, LENGTH);
  const shown = Math.min(THUMB_ROWS.length, Math.floor(time / BEAT_MS) + 1);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {THUMB_ROWS.map((row, i) => {
            const y = 8 + i * 20;
            const max = Math.max(row.before, row.after, 1);
            const visible = i < shown;
            return (
              <g key={row.letter}>
                <Label x={12} y={y + 7} size={10} weight={700} tone={visible ? "on" : "idle"}>
                  {row.letter}
                </Label>
                <rect x={BAR_X} y={y} width={BAR_W} height={6} rx={1.5} fill={GRID} opacity={0.5} />
                <rect
                  x={BAR_X}
                  y={y + 8}
                  width={BAR_W}
                  height={6}
                  rx={1.5}
                  fill={GRID}
                  opacity={0.5}
                />
                {visible ? (
                  <>
                    <rect
                      x={BAR_X}
                      y={y}
                      width={(row.before / max) * BAR_W}
                      height={6}
                      rx={1.5}
                      fill={STATE.block.strong}
                    />
                    <rect
                      x={BAR_X}
                      y={y + 8}
                      width={(row.after / max) * BAR_W}
                      height={6}
                      rx={1.5}
                      fill={STATE.probe.strong}
                    />
                    <Label
                      x={BAR_X + BAR_W + 5}
                      y={y + 7}
                      anchor="start"
                      size={7}
                      mono
                      tone="block"
                    >
                      {String(row.before)}
                    </Label>
                    <Label
                      x={BAR_X + BAR_W + 27}
                      y={y + 7}
                      anchor="start"
                      size={7}
                      mono
                      tone="probe"
                    >
                      {String(row.after)}
                    </Label>
                  </>
                ) : null}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
