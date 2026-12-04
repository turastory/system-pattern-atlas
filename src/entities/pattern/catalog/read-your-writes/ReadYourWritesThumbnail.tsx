import { COPY } from "@/entities/pattern/catalog/read-your-writes/copy";
import { RECORDED } from "@/entities/pattern/catalog/read-your-writes/recordedRuns";
import {
  runOf,
  SLOW,
  stateAt,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/read-your-writes/simulation";
import {
  checkSpan,
  readsStarted,
  readTone,
  stripX,
  type Strip,
} from "@/entities/pattern/catalog/read-your-writes/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label } from "@/shared/sim/diagram";
import { FAINT, GRID, INK, toneColor } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card reads both recorded cases once. */
const LANES = THUMBNAIL_SCENARIO.lanes.map((scene) => ({ scene, run: runOf(RECORDED, scene) }));
const LANE_H = 56;

/**
 * The card loop: the same write and read-back twice, through the same recorded rows and stage
 * helpers as the chapter scenes. Top, the user reads r2 at once and gets v0 (red) until r2
 * replays the write; bottom, the user waits for r2's replay position (blue bar), then reads v1.
 * The two cells show the primary and r2: filled once they hold v1.
 */
export function ReadYourWritesThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {LANES.map(({ scene, run }, index) => {
            const top = index * LANE_H;
            const ms = Math.min(time, run.endsAt * SLOW) / SLOW;
            const state = stateAt(run, ms);
            const strip: Strip = { x: 52, w: 116, spanMs: run.endsAt };
            const y = top + 36;
            const check = checkSpan(run, ms);
            return (
              <g key={scene}>
                <Label x={8} y={top + 14} anchor="start" size={8} weight={600} tone="on" mono>
                  {copy.lanes[scene]}
                </Label>
                <Cells
                  x={8}
                  y={top + 28}
                  w={34}
                  h={16}
                  slots={2}
                  tones={[
                    state.values.primary === "v1" ? "on" : "idle",
                    state.values.r2 === "v1" ? "on" : "idle",
                  ]}
                />
                <line x1={strip.x} x2={strip.x + strip.w} y1={y} y2={y} stroke={GRID} />
                {ms >= run.ackAt ? (
                  <rect
                    x={stripX(strip, run.ackAt) - 3}
                    y={y - 3}
                    width={6}
                    height={6}
                    fill={INK}
                  />
                ) : null}
                {ms >= run.applyAt.r2 ? (
                  <line
                    x1={stripX(strip, run.applyAt.r2)}
                    x2={stripX(strip, run.applyAt.r2)}
                    y1={y - 10}
                    y2={y + 10}
                    stroke={INK}
                    strokeWidth={1.2}
                  />
                ) : null}
                {check ? (
                  <rect
                    x={stripX(strip, check.from)}
                    y={y - 3.5}
                    width={Math.max(1, stripX(strip, check.to) - stripX(strip, check.from))}
                    height={7}
                    rx={2}
                    fill={toneColor("probe")}
                    opacity={0.7}
                  />
                ) : null}
                {readsStarted(run, ms).map((read) => (
                  <circle
                    key={read.step}
                    cx={stripX(strip, read.at)}
                    cy={y}
                    r={3.2}
                    fill={toneColor(readTone(read))}
                  />
                ))}
                <line
                  x1={stripX(strip, ms)}
                  x2={stripX(strip, ms)}
                  y1={y - 13}
                  y2={y + 13}
                  stroke={FAINT}
                  strokeWidth={0.7}
                />
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
