import { COPY } from "@/entities/pattern/catalog/jitter/copy";
import { THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/jitter/simulation";
import {
  axisFor,
  peakBin,
  rejecting,
  retryBins,
  runState,
  thumbnailRuns,
} from "@/entities/pattern/catalog/jitter/stage";
import { ThumbStage } from "@/entities/pattern/ui/ThumbStage";
import { useLocale } from "@/shared/i18n/locale";
import { TimeBins } from "@/shared/sim/bins";
import { Diagram, Node } from "@/shared/sim/diagram";
import { FAINT, INK } from "@/shared/sim/palette";
import { timeX, type TimeScale } from "@/shared/sim/timeline";
import { useLoopTime } from "@/shared/sim/useLoopTime";

const ROWS = [
  { kind: "none", base: 50 },
  { kind: "full", base: 104 },
] as const;
const BAR_H = 40;
const MAX_BINS = 70;

/**
 * The card loop: the same model, stage helpers and copy as the detail simulation, replaying the
 * thumbnail scenario (100 clients at once, application.yml) without jitter on top and with full
 * jitter below. The top row fills with tall spikes far apart; the bottom row a low band that ends
 * early. A dashed line marks when every client got in.
 */
export function JitterThumbnail() {
  const copy = COPY[useLocale()];
  const time = useLoopTime(THUMBNAIL_SCENARIO.periodMs, THUMBNAIL_SCENARIO.stillAtMs);
  const runs = thumbnailRuns();
  const axis = axisFor([runs.none, runs.full], MAX_BINS);
  const peak = peakBin([runs.none, runs.full], axis.binMs, axis.maxMs);
  const scale: TimeScale = { x: 30, w: 140, maxMs: axis.maxMs };
  return (
    <ThumbStage>
      <div className="absolute inset-0">
        <Diagram width={176} height={112} title={copy.title}>
          {ROWS.map(({ kind, base }) => {
            const trace = runs[kind];
            const state = runState(trace, time);
            const doneX = trace.completedAt === null ? null : timeX(scale, trace.completedAt);
            return (
              <g key={kind}>
                <Node
                  x={14}
                  y={base - 12}
                  w={22}
                  h={20}
                  radius={5}
                  role="service"
                  glyph="service"
                  glyphScale={0.5}
                  tone={rejecting(trace, time) ? "fail" : undefined}
                />
                <TimeBins
                  scale={scale}
                  binMs={axis.binMs}
                  bins={retryBins(trace, time, axis.binMs, axis.maxMs)}
                  y={base}
                  h={BAR_H}
                  max={peak}
                  gap={0.1}
                />
                {state.done && doneX !== null ? (
                  <path
                    d={`M${doneX} ${base - BAR_H}V${base}`}
                    stroke={INK}
                    strokeWidth={1}
                    strokeDasharray="3 2"
                  />
                ) : null}
              </g>
            );
          })}
          {time < (runs.none.completedAt ?? 0) ? (
            <path
              d={`M${timeX(scale, time)} ${ROWS[0].base - BAR_H}V${ROWS[1].base}`}
              stroke={FAINT}
              strokeWidth={0.8}
            />
          ) : null}
        </Diagram>
      </div>
    </ThumbStage>
  );
}
