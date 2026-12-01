import { COPY } from "@/entities/pattern/catalog/thundering-herd/copy";
import { HostGrid } from "@/entities/pattern/catalog/thundering-herd/HostGrid";
import {
  ELAPSE_MS,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/thundering-herd/simulation";
import {
  arrivalBins,
  BIN_MS,
  gridShape,
  hostTone,
  replay,
  stepTones,
} from "@/entities/pattern/catalog/thundering-herd/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { TimeBins } from "@/shared/sim/bins";
import { Diagram, Lane, Node } from "@/shared/sim/diagram";
import { FAINT, INK } from "@/shared/sim/palette";
import { timeX, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const ROW_TOPS = [2, 58] as const;
const GRID = { x: 4, dy: 5, w: 52, h: 42 } as const;
const SERVICE_X = 90;
const BAR_H = 36;
/** Both runs end before 14 s after the calendar time. */
const AXIS_MS = 14_000;
const SCALE: TimeScale = { x: 108, w: 64, maxMs: AXIS_MS };

/**
 * The card loop: the same model, stage helpers and copy as the detail simulation, replaying the
 * thumbnail scenario. Top: 60 hosts fire at hh:00:00 with no spread, one tall bar and most cells
 * red. Bottom: RandomizedDelaySec=12 spreads the same 60 calls into low bars and every cell turns
 * grey. The dashed line is the service's 10 calls a second.
 */
export function ThunderingHerdThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const capacity = THUMBNAIL_SCENARIO.runs[0].capacityPerSecond;
  const max = THUMBNAIL_SCENARIO.runs[0].hosts;
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {THUMBNAIL_SCENARIO.runs.map((params, row) => {
            const sim = replay(params, time);
            const top = ROW_TOPS[row] ?? 0;
            const mid = top + GRID.dy + GRID.h / 2;
            const base = top + GRID.dy + GRID.h - 2;
            const steps = stepTones(sim);
            const capacityY = base - (capacity / max) * BAR_H;
            return (
              <g key={row}>
                <Lane
                  points={[
                    [GRID.x + GRID.w + 3, mid],
                    [SERVICE_X - 13, mid],
                  ]}
                  tone={steps[1]}
                  weight={1.2}
                />
                <HostGrid
                  x={GRID.x}
                  y={top + GRID.dy}
                  w={GRID.w}
                  h={GRID.h}
                  {...gridShape(params.hosts, GRID.w / GRID.h)}
                  gap={0.9}
                  tones={sim.hosts.map(hostTone)}
                />
                <Node
                  x={SERVICE_X}
                  y={mid}
                  w={22}
                  h={20}
                  radius={5}
                  role="service"
                  glyph="service"
                  glyphScale={0.5}
                  tone={steps[3] === "fail" ? "fail" : undefined}
                />
                <TimeBins
                  scale={SCALE}
                  binMs={BIN_MS}
                  bins={arrivalBins(sim, AXIS_MS)}
                  y={base}
                  h={BAR_H}
                  max={max}
                  gap={0.2}
                />
                <path
                  d={`M${SCALE.x} ${capacityY}H${SCALE.x + SCALE.w}`}
                  stroke={INK}
                  strokeWidth={0.8}
                  strokeDasharray="2 1.5"
                />
                {sim.elapsed && !sim.finished() ? (
                  <path
                    d={`M${timeX(SCALE, sim.now - ELAPSE_MS)} ${base - BAR_H}V${base}`}
                    stroke={FAINT}
                    strokeWidth={0.8}
                  />
                ) : null}
              </g>
            );
          })}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
