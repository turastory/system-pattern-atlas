import { COPY } from "@/entities/pattern/catalog/monotonic-reads/copy";
import { RECORDED } from "@/entities/pattern/catalog/monotonic-reads/recordedRuns";
import {
  runOf,
  SLOW,
  stateAt,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/monotonic-reads/simulation";
import {
  plotX,
  plotY,
  readsDone,
  readSteps,
  writeSteps,
  type PlotRow,
} from "@/entities/pattern/catalog/monotonic-reads/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { Cells, Diagram, Label } from "@/shared/sim/diagram";
import { pathD } from "@/shared/sim/geometry";
import { FAINT, GRID, INK, toneColor, type Tone } from "@/shared/sim/palette";
import { useLoopTime } from "@/shared/sim/useLoopTime";

/** The scenario never changes, so the card reads both recorded cases once. */
const LANES = THUMBNAIL_SCENARIO.lanes.map((scene) => ({ scene, run: runOf(RECORDED, scene) }));
const LANE_H = 56;

/**
 * The card loop: the same writer and reader twice, through the same recorded rows and stage
 * helpers as the chapter scenes. Top, the reader alternates r1 and r2 and its line drops back
 * (red dots); bottom, it loses r1 (red cell) and waits on r2 for its floor, so the line never
 * drops. The two cells show which replica the reader last read from.
 */
export function MonotonicReadsThumbnail() {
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
            const row: PlotRow = { x: 56, w: 112, base: top + 48, step: 4.6, spanMs: run.endsAt };
            const cell = (replica: "r1" | "r2"): Tone =>
              replica === "r1" && state.r1Down
                ? "fail"
                : state.lastRead?.replica === replica
                  ? "on"
                  : "idle";
            return (
              <g key={scene}>
                <Label x={8} y={top + 14} anchor="start" size={8} weight={600} tone="on" mono>
                  {copy.lanes[scene]}
                </Label>
                <Cells
                  x={8}
                  y={top + 28}
                  w={38}
                  h={16}
                  slots={2}
                  tones={[cell("r1"), cell("r2")]}
                />
                <rect
                  x={row.x}
                  y={top + 6}
                  width={row.w}
                  height={46}
                  fill="none"
                  stroke={GRID}
                  strokeWidth={0.6}
                />
                <path
                  d={pathD(writeSteps(run, row, ms))}
                  fill="none"
                  stroke={FAINT}
                  strokeWidth={1.1}
                  strokeDasharray="3 2"
                />
                <path
                  d={pathD(readSteps(run, row, ms))}
                  fill="none"
                  stroke={INK}
                  strokeWidth={1.2}
                />
                {readsDone(run, ms)
                  .filter((read) => read.back)
                  .map((read) => (
                    <circle
                      key={read.n}
                      cx={plotX(row, read.doneAt)}
                      cy={plotY(row, read.value)}
                      r={2.6}
                      fill={toneColor("fail")}
                    />
                  ))}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
